//! Per-seller budgets for a Penny device, enforced on-chain.
//!
//! A policy for OpenZeppelin smart accounts (`stellar-accounts` v0.8.0). It sits on a device's context rule
//! and decides who the device can pay and how much each seller can take per period. It has no total: Penny uses
//! it alone and shares the daily limit among the sellers (D48). Next to a spending-limit policy, both must pass.
//!
//! - A seller on the list has its own budget. Zero blocks it.
//! - A seller not on the list gets `default_limit`. Zero means the device pays approved sellers only.
//! - Only the account can change the list. A device's rule covers the token contract and nothing else, so its
//!   key can't: that takes the owner's passkey.
//! - `enforce` emits no event. x402 facilitators refuse payments that emit more than the transfer.
//!
//! Roadmap: R8.01 · Req: L8 · Design: ARCHITECTURE.md §5.4, Decision.md D18, D46, D48 · FOR-AUDITORS.md
#![no_std]

mod account;
mod window;

#[cfg(test)]
mod test;

pub use account::{ContextRule, ContextRuleType, Signer};
pub use window::Slot;

use soroban_sdk::{
    auth::{Context, ContractContext},
    contract, contracterror, contractevent, contractimpl, contracttype, panic_with_error,
    symbol_short, Address, Env, Map, MuxedAddress, TryFromVal, Vec,
};

const DAY: u32 = 17_280;
/// Longest period. Spending is kept in temporary storage, which must outlive the period.
pub const MAX_PERIOD: u32 = 30 * DAY;
/// Keeps the configuration, read on every payment, small.
pub const MAX_SELLERS: u32 = 50;
const EXTEND_TO: u32 = 30 * DAY;
const EXTEND_BELOW: u32 = EXTEND_TO - DAY;

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct SiteBudgetParams {
    /// Budget per period for a seller that isn't listed, in base units. Zero refuses them.
    pub default_limit: i128,
    pub period_ledgers: u32,
    /// Seller → budget per period, in base units. Zero blocks that seller.
    pub sellers: Map<Address, i128>,
}

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct SellerUsage {
    pub limit: i128,
    pub spent: i128,
}

#[contracttype]
pub enum Key {
    /// (account, rule) → `SiteBudgetParams`
    Config(Address, u32),
    /// (account, rule, seller) → `Vec<Slot>`
    Spent(Address, u32, Address),
}

#[contracterror]
#[derive(Copy, Clone, Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum SiteBudgetError {
    NotInstalled = 4300,
    AlreadyInstalled = 4301,
    /// Negative budget, or a period of zero or more than `MAX_PERIOD`.
    InvalidParams = 4302,
    TooManySellers = 4303,
    /// The rule must be `CallContract(token)`, so every amount is in one token.
    OnlyCallContractAllowed = 4304,
    /// Not a plain `transfer` of the rule's token, or no signer.
    NotAllowed = 4305,
    /// The seller's budget is zero: not approved, or blocked.
    SellerNotApproved = 4306,
    BudgetExceeded = 4307,
}

#[contractevent]
#[derive(Clone, Debug, PartialEq)]
pub struct SiteBudgetInstalled {
    #[topic]
    pub smart_account: Address,
    pub context_rule_id: u32,
    pub params: SiteBudgetParams,
}

#[contractevent]
#[derive(Clone, Debug, PartialEq)]
pub struct SiteBudgetUninstalled {
    #[topic]
    pub smart_account: Address,
    pub context_rule_id: u32,
}

/// `limit` is `None` when the seller was taken off the list.
#[contractevent]
#[derive(Clone, Debug, PartialEq)]
pub struct SellerChanged {
    #[topic]
    pub smart_account: Address,
    pub context_rule_id: u32,
    pub seller: Address,
    pub limit: Option<i128>,
}

#[contractevent]
#[derive(Clone, Debug, PartialEq)]
pub struct DefaultLimitChanged {
    #[topic]
    pub smart_account: Address,
    pub context_rule_id: u32,
    pub default_limit: i128,
}

#[contract]
pub struct SiteBudget;

/// Called by the smart account. Names and arguments are OpenZeppelin's `Policy` interface.
#[contractimpl]
impl SiteBudget {
    pub fn install(
        e: &Env,
        install_params: SiteBudgetParams,
        context_rule: ContextRule,
        smart_account: Address,
    ) {
        smart_account.require_auth();
        if !matches!(context_rule.context_type, ContextRuleType::CallContract(_)) {
            panic_with_error!(e, SiteBudgetError::OnlyCallContractAllowed)
        }
        let key = Key::Config(smart_account.clone(), context_rule.id);
        if e.storage().persistent().has(&key) {
            panic_with_error!(e, SiteBudgetError::AlreadyInstalled)
        }
        if install_params.period_ledgers == 0
            || install_params.period_ledgers > MAX_PERIOD
            || install_params.default_limit < 0
            || install_params.sellers.values().iter().any(|l| l < 0)
        {
            panic_with_error!(e, SiteBudgetError::InvalidParams)
        }
        if install_params.sellers.len() > MAX_SELLERS {
            panic_with_error!(e, SiteBudgetError::TooManySellers)
        }
        save(e, &key, &install_params);
        SiteBudgetInstalled {
            smart_account,
            context_rule_id: context_rule.id,
            params: install_params,
        }
        .publish(e);
    }

    /// Records one payment, or panics to refuse it. Runs inside the account's `__check_auth`.
    pub fn enforce(
        e: &Env,
        context: Context,
        authenticated_signers: Vec<Signer>,
        context_rule: ContextRule,
        smart_account: Address,
    ) {
        smart_account.require_auth();
        if authenticated_signers.is_empty() {
            panic_with_error!(e, SiteBudgetError::NotAllowed)
        }
        let Some((seller, amount)) = transfer_of(e, &context, &context_rule) else {
            panic_with_error!(e, SiteBudgetError::NotAllowed)
        };

        let config = load(e, &smart_account, context_rule.id);
        let limit = config.sellers.get(seller.clone());
        let limit = limit.unwrap_or(config.default_limit);
        if limit == 0 {
            panic_with_error!(e, SiteBudgetError::SellerNotApproved)
        }

        let key = Key::Spent(smart_account, context_rule.id, seller);
        let now = e.ledger().sequence();
        let mut slots = spent(e, &key, config.period_ledgers);
        let after = window::total(&slots).and_then(|t| t.checked_add(amount));
        if after.is_none_or(|t| t > limit) {
            panic_with_error!(e, SiteBudgetError::BudgetExceeded)
        }
        // Moves nothing, so there is nothing to record.
        if amount == 0 {
            return;
        }
        window::add(&mut slots, config.period_ledgers, now, amount);

        // Must outlive the slot this payment landed in: losing the entry early would hand the budget back.
        let keep = config.period_ledgers + window::slot_len(config.period_ledgers);
        e.storage().temporary().set(&key, &slots);
        e.storage().temporary().extend_ttl(&key, keep, keep);
    }

    /// Spending already counted stays until its period ends, so removing and adding the policy on the same
    /// rule doesn't give a seller a fresh budget.
    pub fn uninstall(e: &Env, context_rule: ContextRule, smart_account: Address) {
        smart_account.require_auth();
        load(e, &smart_account, context_rule.id);
        let key = Key::Config(smart_account.clone(), context_rule.id);
        e.storage().persistent().remove(&key);
        SiteBudgetUninstalled {
            smart_account,
            context_rule_id: context_rule.id,
        }
        .publish(e);
    }
}

/// Called by the owner through the account, and read by anyone.
#[contractimpl]
impl SiteBudget {
    /// Approves a seller or changes its budget. What it was already paid this period still counts.
    pub fn set_seller(
        e: &Env,
        smart_account: Address,
        context_rule_id: u32,
        seller: Address,
        limit: i128,
    ) {
        smart_account.require_auth();
        if limit < 0 {
            panic_with_error!(e, SiteBudgetError::InvalidParams)
        }
        let mut config = load(e, &smart_account, context_rule_id);
        config.sellers.set(seller.clone(), limit);
        if config.sellers.len() > MAX_SELLERS {
            panic_with_error!(e, SiteBudgetError::TooManySellers)
        }
        save(
            e,
            &Key::Config(smart_account.clone(), context_rule_id),
            &config,
        );
        SellerChanged {
            smart_account,
            context_rule_id,
            seller,
            limit: Some(limit),
        }
        .publish(e);
    }

    /// Takes a seller off the list: it goes back to the default budget.
    pub fn remove_seller(e: &Env, smart_account: Address, context_rule_id: u32, seller: Address) {
        smart_account.require_auth();
        let mut config = load(e, &smart_account, context_rule_id);
        if config.sellers.remove(seller.clone()).is_none() {
            return;
        }
        save(
            e,
            &Key::Config(smart_account.clone(), context_rule_id),
            &config,
        );
        SellerChanged {
            smart_account,
            context_rule_id,
            seller,
            limit: None,
        }
        .publish(e);
    }

    pub fn set_default_limit(
        e: &Env,
        smart_account: Address,
        context_rule_id: u32,
        default_limit: i128,
    ) {
        smart_account.require_auth();
        if default_limit < 0 {
            panic_with_error!(e, SiteBudgetError::InvalidParams)
        }
        let mut config = load(e, &smart_account, context_rule_id);
        config.default_limit = default_limit;
        save(
            e,
            &Key::Config(smart_account.clone(), context_rule_id),
            &config,
        );
        DefaultLimitChanged {
            smart_account,
            context_rule_id,
            default_limit,
        }
        .publish(e);
    }

    pub fn get_config(e: &Env, smart_account: Address, context_rule_id: u32) -> SiteBudgetParams {
        load(e, &smart_account, context_rule_id)
    }

    /// A seller's budget and what still counts against it now.
    pub fn get_usage(
        e: &Env,
        smart_account: Address,
        context_rule_id: u32,
        seller: Address,
    ) -> SellerUsage {
        let config = load(e, &smart_account, context_rule_id);
        let limit = config.sellers.get(seller.clone());
        let slots = spent(
            e,
            &Key::Spent(smart_account, context_rule_id, seller),
            config.period_ledgers,
        );
        SellerUsage {
            limit: limit.unwrap_or(config.default_limit),
            spent: window::total(&slots).unwrap_or(i128::MAX),
        }
    }
}

/// The payee and amount, if `context` is a well-formed `transfer` of the rule's token.
///
/// A muxed payee counts as its underlying account, or a seller could mint itself new budgets by numbering
/// its own address.
fn transfer_of(e: &Env, context: &Context, rule: &ContextRule) -> Option<(Address, i128)> {
    let Context::Contract(ContractContext {
        contract,
        fn_name,
        args,
    }) = context
    else {
        return None;
    };
    if rule.context_type != ContextRuleType::CallContract(contract.clone())
        || *fn_name != symbol_short!("transfer")
        || args.len() != 3
    {
        return None;
    }
    let to = MuxedAddress::try_from_val(e, &args.get(1)?).ok()?;
    let amount = i128::try_from_val(e, &args.get(2)?).ok()?;
    (amount >= 0).then(|| (to.address(), amount))
}

fn load(e: &Env, account: &Address, rule_id: u32) -> SiteBudgetParams {
    let key = Key::Config(account.clone(), rule_id);
    let Some(config) = e.storage().persistent().get(&key) else {
        panic_with_error!(e, SiteBudgetError::NotInstalled)
    };
    e.storage()
        .persistent()
        .extend_ttl(&key, EXTEND_BELOW, EXTEND_TO);
    config
}

/// Keeps the settings alive, never the contract itself: thirty days of rent for its code costs over 2 XLM, and
/// on a payment it would land on the shop's facilitator. Whoever deploys the contract pays that, as with
/// OpenZeppelin's policies.
fn save(e: &Env, key: &Key, config: &SiteBudgetParams) {
    e.storage().persistent().set(key, config);
    e.storage()
        .persistent()
        .extend_ttl(key, EXTEND_BELOW, EXTEND_TO);
}

fn spent(e: &Env, key: &Key, period: u32) -> Vec<Slot> {
    let mut slots = e
        .storage()
        .temporary()
        .get(key)
        .unwrap_or_else(|| Vec::new(e));
    window::prune(&mut slots, period, e.ledger().sequence());
    slots
}
