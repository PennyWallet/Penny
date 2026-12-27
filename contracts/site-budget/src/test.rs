extern crate std;

use super::*;
use soroban_sdk::{
    testutils::{
        storage::{Instance as _, Temporary as _},
        Address as _, Events as _, Ledger as _, MuxedAddress as _,
    },
    vec, IntoVal, String, Symbol, Val,
};
use std::vec::Vec as StdVec;

const USDC: i128 = 10_000_000;

struct Setup {
    e: Env,
    client: SiteBudgetClient<'static>,
    account: Address,
    token: Address,
    rule: ContextRule,
}

fn rule(e: &Env, id: u32, context_type: ContextRuleType) -> ContextRule {
    ContextRule {
        id,
        context_type,
        name: String::from_str(e, "dev:test"),
        signers: Vec::new(e),
        signer_ids: Vec::new(e),
        policies: Vec::new(e),
        policy_ids: Vec::new(e),
        valid_until: None,
    }
}

fn setup() -> Setup {
    let e = Env::default();
    e.mock_all_auths();
    e.ledger().with_mut(|l| {
        l.sequence_number = 1_000_000;
        l.max_entry_ttl = 3_110_400;
    });
    let client = SiteBudgetClient::new(&e, &e.register(SiteBudget, ()));
    let (account, token) = (Address::generate(&e), Address::generate(&e));
    let rule = rule(&e, 1, ContextRuleType::CallContract(token.clone()));
    Setup {
        e,
        client,
        account,
        token,
        rule,
    }
}

impl Setup {
    fn params(&self, default_limit: i128, sellers: &[(&Address, i128)]) -> SiteBudgetParams {
        let mut map = Map::new(&self.e);
        for (seller, limit) in sellers {
            map.set((*seller).clone(), *limit);
        }
        SiteBudgetParams {
            default_limit,
            period_ledgers: DAY,
            sellers: map,
        }
    }
    fn install(&self, default_limit: i128, sellers: &[(&Address, i128)]) {
        let params = self.params(default_limit, sellers);
        self.client.install(&params, &self.rule, &self.account);
    }
    fn signers(&self) -> Vec<Signer> {
        vec![&self.e, Signer::Delegated(self.account.clone())]
    }
    fn call(&self, name: &str, args: Vec<Val>) -> Context {
        Context::Contract(ContractContext {
            contract: self.token.clone(),
            fn_name: Symbol::new(&self.e, name),
            args,
        })
    }
    fn transfer(&self, to: Val, amount: i128) -> Context {
        let args = vec![
            &self.e,
            self.account.into_val(&self.e),
            to,
            amount.into_val(&self.e),
        ];
        self.call("transfer", args)
    }
    fn enforce(&self, context: &Context) -> Result<(), SiteBudgetError> {
        match self
            .client
            .try_enforce(context, &self.signers(), &self.rule, &self.account)
        {
            Ok(_) => Ok(()),
            Err(err) => Err(err.unwrap().try_into().unwrap()),
        }
    }
    fn pay(&self, to: &Address, amount: i128) -> Result<(), SiteBudgetError> {
        self.enforce(&self.transfer(to.into_val(&self.e), amount))
    }
    fn spent(&self, seller: &Address) -> i128 {
        self.client.get_usage(&self.account, &1, seller).spent
    }
    fn advance(&self, ledgers: u32) {
        self.e.ledger().with_mut(|l| l.sequence_number += ledgers);
    }
}

fn code<T: core::fmt::Debug, E: core::fmt::Debug>(
    r: Result<Result<T, E>, Result<soroban_sdk::Error, soroban_sdk::InvokeError>>,
) -> SiteBudgetError {
    r.unwrap_err().unwrap().try_into().unwrap()
}

#[test]
fn approved_sellers_only() {
    let s = setup();
    let (shop, stranger) = (Address::generate(&s.e), Address::generate(&s.e));
    s.install(0, &[(&shop, USDC)]);
    assert_eq!(s.pay(&shop, USDC / 2), Ok(()));
    assert_eq!(s.pay(&stranger, 1), Err(SiteBudgetError::SellerNotApproved));
    assert_eq!(s.pay(&stranger, 0), Err(SiteBudgetError::SellerNotApproved));
}

#[test]
fn a_zero_budget_blocks_one_seller() {
    let s = setup();
    let (blocked, other) = (Address::generate(&s.e), Address::generate(&s.e));
    s.install(USDC, &[(&blocked, 0)]);
    assert_eq!(s.pay(&blocked, 1), Err(SiteBudgetError::SellerNotApproved));
    assert_eq!(s.pay(&other, 1), Ok(()));
}

#[test]
fn budget_boundary() {
    let s = setup();
    let shop = Address::generate(&s.e);
    s.install(USDC, &[]);
    assert_eq!(s.pay(&shop, USDC + 1), Err(SiteBudgetError::BudgetExceeded));
    assert_eq!(s.pay(&shop, USDC - 1), Ok(()));
    assert_eq!(s.pay(&shop, 1), Ok(())); // exactly the budget
    assert_eq!(s.pay(&shop, 1), Err(SiteBudgetError::BudgetExceeded));
    assert_eq!(s.spent(&shop), USDC);
}

#[test]
fn a_refused_payment_is_not_counted() {
    let s = setup();
    let shop = Address::generate(&s.e);
    s.install(USDC, &[]);
    assert!(s.pay(&shop, 2 * USDC).is_err());
    assert_eq!(s.spent(&shop), 0);
    assert_eq!(s.pay(&shop, USDC), Ok(()));
}

#[test]
fn sellers_accounts_and_rules_do_not_share_a_budget() {
    let mut s = setup();
    let (a, b) = (Address::generate(&s.e), Address::generate(&s.e));
    s.install(USDC, &[]);
    assert_eq!(s.pay(&a, USDC), Ok(()));
    assert_eq!(s.pay(&b, USDC), Ok(()));

    s.rule.id = 2;
    s.install(USDC, &[]);
    assert_eq!(s.pay(&a, USDC), Ok(()));

    s.account = Address::generate(&s.e);
    s.install(USDC, &[]);
    assert_eq!(s.pay(&a, USDC), Ok(()));
}

#[test]
fn spending_leaves_the_window_never_early() {
    let s = setup();
    let shop = Address::generate(&s.e);
    s.install(USDC, &[]);
    assert_eq!(s.pay(&shop, USDC), Ok(()));
    s.advance(DAY - 1);
    assert_eq!(s.pay(&shop, 1), Err(SiteBudgetError::BudgetExceeded));
    s.advance(1 + window::slot_len(DAY)); // at most one slot (an hour) late
    assert_eq!(s.spent(&shop), 0);
    assert_eq!(s.pay(&shop, USDC), Ok(()));
}

#[test]
fn stored_spending_outlives_the_window() {
    let s = setup();
    let shop = Address::generate(&s.e);
    for period in [1, 23, DAY, MAX_PERIOD] {
        let mut rule = s.rule.clone();
        rule.id = period;
        let mut params = s.params(USDC, &[]);
        params.period_ledgers = period;
        s.client.install(&params, &rule, &s.account);
        let context = s.transfer(shop.into_val(&s.e), 1);
        s.client.enforce(&context, &s.signers(), &rule, &s.account);
        let ttl = s.e.as_contract(&s.client.address, || {
            let key = Key::Spent(s.account.clone(), period, shop.clone());
            s.e.storage().temporary().get_ttl(&key)
        });
        assert!(ttl >= period + window::slot_len(period), "period {period}");
    }
}

#[test]
fn a_muxed_payee_shares_its_accounts_budget() {
    let s = setup();
    let muxed = MuxedAddress::generate(&s.e);
    let shop = muxed.address();
    s.install(0, &[(&shop, USDC)]);
    assert_eq!(s.pay(&shop, USDC), Ok(()));
    let again = s.transfer(muxed.into_val(&s.e), 1);
    assert_eq!(s.enforce(&again), Err(SiteBudgetError::BudgetExceeded));
}

#[test]
fn only_plain_transfers_of_the_rules_token() {
    let mut s = setup();
    let shop = Address::generate(&s.e);
    s.install(USDC, &[]);
    let args = |n: usize| {
        let all: [Val; 4] = [
            s.account.into_val(&s.e),
            shop.into_val(&s.e),
            1i128.into_val(&s.e),
            1u32.into_val(&s.e),
        ];
        let mut v = Vec::new(&s.e);
        all.iter().take(n).for_each(|a| v.push_back(*a));
        v
    };
    for (name, n) in [
        ("approve", 4),
        ("burn", 2),
        ("transfer", 2),
        ("transfer", 4),
    ] {
        assert_eq!(
            s.enforce(&s.call(name, args(n))),
            Err(SiteBudgetError::NotAllowed),
            "{name}/{n}"
        );
    }
    let wrong_type = s.transfer(5u32.into_val(&s.e), 1);
    assert_eq!(s.enforce(&wrong_type), Err(SiteBudgetError::NotAllowed));
    assert_eq!(s.pay(&shop, -1), Err(SiteBudgetError::NotAllowed));

    s.token = Address::generate(&s.e); // the context names another token than the rule
    assert_eq!(s.pay(&shop, 1), Err(SiteBudgetError::NotAllowed));
}

#[test]
fn needs_a_signer() {
    let s = setup();
    let shop = Address::generate(&s.e);
    s.install(USDC, &[]);
    let context = s.transfer(shop.into_val(&s.e), 1);
    let r = s
        .client
        .try_enforce(&context, &Vec::new(&s.e), &s.rule, &s.account);
    assert_eq!(code(r), SiteBudgetError::NotAllowed);
}

#[test]
fn a_huge_amount_cannot_wrap_around() {
    let s = setup();
    let shop = Address::generate(&s.e);
    s.install(i128::MAX, &[]);
    assert_eq!(s.pay(&shop, i128::MAX), Ok(()));
    assert_eq!(s.pay(&shop, 1), Err(SiteBudgetError::BudgetExceeded));
}

#[test]
fn changing_a_budget_keeps_what_was_spent() {
    let s = setup();
    let shop = Address::generate(&s.e);
    s.install(0, &[(&shop, USDC)]);
    assert_eq!(s.pay(&shop, USDC), Ok(()));
    s.client.set_seller(&s.account, &1, &shop, &(2 * USDC));
    assert_eq!(s.pay(&shop, USDC + 1), Err(SiteBudgetError::BudgetExceeded));
    assert_eq!(s.pay(&shop, USDC), Ok(()));
    s.client.set_seller(&s.account, &1, &shop, &USDC);
    assert_eq!(s.pay(&shop, 1), Err(SiteBudgetError::BudgetExceeded));
    s.client.remove_seller(&s.account, &1, &shop);
    assert_eq!(s.pay(&shop, 1), Err(SiteBudgetError::SellerNotApproved));
    s.client.set_default_limit(&s.account, &1, &(3 * USDC));
    assert_eq!(s.pay(&shop, USDC), Ok(()));
}

#[test]
fn reinstalling_does_not_refill_a_budget() {
    let s = setup();
    let shop = Address::generate(&s.e);
    s.install(USDC, &[]);
    assert_eq!(s.pay(&shop, USDC), Ok(()));
    s.client.uninstall(&s.rule, &s.account);
    assert_eq!(s.pay(&shop, 1), Err(SiteBudgetError::NotInstalled));
    s.install(USDC, &[]);
    assert_eq!(s.pay(&shop, 1), Err(SiteBudgetError::BudgetExceeded));
}

#[test]
fn install_refuses_bad_settings() {
    let s = setup();
    let shop = Address::generate(&s.e);
    let try_install =
        |p: &SiteBudgetParams, r: &ContextRule| code(s.client.try_install(p, r, &s.account));
    let ok = s.params(0, &[]);
    for context_type in [
        ContextRuleType::Default,
        ContextRuleType::CreateContract(soroban_sdk::BytesN::from_array(&s.e, &[0; 32])),
    ] {
        assert_eq!(
            try_install(&ok, &rule(&s.e, 1, context_type)),
            SiteBudgetError::OnlyCallContractAllowed
        );
    }
    let mut zero = ok.clone();
    zero.period_ledgers = 0;
    let mut long = ok.clone();
    long.period_ledgers = MAX_PERIOD + 1;
    for bad in [zero, long, s.params(-1, &[]), s.params(0, &[(&shop, -1)])] {
        assert_eq!(try_install(&bad, &s.rule), SiteBudgetError::InvalidParams);
    }
    s.install(0, &[]);
    assert_eq!(try_install(&ok, &s.rule), SiteBudgetError::AlreadyInstalled);
}

#[test]
fn the_list_has_a_maximum() {
    let s = setup();
    let mut params = s.params(0, &[]);
    for _ in 0..MAX_SELLERS {
        params.sellers.set(Address::generate(&s.e), 1);
    }
    s.client.install(&params, &s.rule, &s.account);
    let one_more = Address::generate(&s.e);
    assert_eq!(
        code(s.client.try_set_seller(&s.account, &1, &one_more, &1)),
        SiteBudgetError::TooManySellers
    );
    let listed = params.sellers.keys().get(0).unwrap();
    s.client.set_seller(&s.account, &1, &listed, &2); // changing one still works

    params.sellers.set(one_more, 1);
    let r = s.client.try_install(
        &params,
        &rule(&s.e, 9, s.rule.context_type.clone()),
        &s.account,
    );
    assert_eq!(code(r), SiteBudgetError::TooManySellers);
}

#[test]
fn everything_that_writes_needs_the_account() {
    let s = setup();
    let shop = Address::generate(&s.e);
    s.install(USDC, &[(&shop, USDC)]);
    let context = s.transfer(shop.into_val(&s.e), 1);
    s.e.set_auths(&[]);
    let (c, a) = (&s.client, &s.account);
    let new_rule = rule(&s.e, 7, s.rule.context_type.clone());
    assert!(c.try_install(&s.params(0, &[]), &new_rule, a).is_err());
    assert!(c.try_enforce(&context, &s.signers(), &s.rule, a).is_err());
    assert!(c.try_set_seller(a, &1, &shop, &(9 * USDC)).is_err());
    assert!(c.try_remove_seller(a, &1, &shop).is_err());
    assert!(c.try_set_default_limit(a, &1, &(9 * USDC)).is_err());
    assert!(c.try_uninstall(&s.rule, a).is_err());
    assert_eq!(c.get_config(a, &1).default_limit, USDC); // reading is open, and nothing changed
}

#[test]
fn nobody_who_uses_it_pays_the_contracts_rent() {
    let s = setup();
    let shop = Address::generate(&s.e);
    let ttl = || {
        s.e.as_contract(&s.client.address, || s.e.storage().instance().get_ttl())
    };
    let before = ttl();
    s.install(USDC, &[]);
    assert_eq!(s.pay(&shop, 1), Ok(()));
    s.client.set_default_limit(&s.account, &1, &USDC);
    assert_eq!(ttl(), before);
}

#[test]
fn a_payment_emits_no_event() {
    let s = setup();
    let shop = Address::generate(&s.e);
    s.install(USDC, &[]);
    assert_eq!(s.e.events().all().events().len(), 1); // installed
    assert_eq!(s.pay(&shop, 1), Ok(()));
    assert_eq!(s.e.events().all().events().len(), 0);
}

/// Random payments and gaps against a plain list of every payment made: whatever is accepted, no window of
/// `period` ledgers holds more than the budget, and nothing is refused that a window one slot longer allows.
#[test]
fn random_payments_match_a_simple_model() {
    let mut seed = 0x9E37_79B9_7F4A_7C15u64;
    let mut next = |n: u64| {
        seed ^= seed << 13;
        seed ^= seed >> 7;
        seed ^= seed << 17;
        seed % n
    };
    let (mut accepted, mut refused) = (0, 0);
    for period in [1u32, 2, 23, 24, 25, 100, 1_000, DAY] {
        let s = setup();
        let shop = Address::generate(&s.e);
        let mut params = s.params(1_000, &[]);
        params.period_ledgers = period;
        s.client.install(&params, &s.rule, &s.account);
        let mut paid: StdVec<(u32, i128)> = StdVec::new();
        for _ in 0..250 {
            s.advance(next(u64::from(period) / 4 + 2) as u32);
            let now = s.e.ledger().sequence();
            let amount = next(400) as i128 + 1;
            let within = |ledgers: u32| -> i128 {
                let recent = paid.iter().filter(|(at, _)| now - at < ledgers);
                recent.map(|(_, a)| a).sum()
            };
            let (exact, longest) = (within(period), within(period + window::slot_len(period)));
            let ok = s.pay(&shop, amount).is_ok();
            if ok {
                assert!(exact + amount <= 1_000, "over budget: period {period}");
                paid.push((now, amount));
                accepted += 1;
            } else {
                assert!(
                    longest + amount > 1_000,
                    "refused too much: period {period}"
                );
                refused += 1;
            }
        }
    }
    assert!(accepted > 300 && refused > 300, "{accepted}/{refused}");
}
