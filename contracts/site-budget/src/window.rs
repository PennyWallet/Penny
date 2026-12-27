//! Spending over a rolling window, in at most `SLOTS + 1` entries however many payments are made.
//!
//! The window is cut into slots. A slot counts in full until its last ledger has left the window, so spending
//! can be forgotten up to one slot late but never early: no window of `period` ledgers can exceed the budget.
use soroban_sdk::{contracttype, Vec};

pub const SLOTS: u32 = 24;

#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Slot {
    pub index: u32,
    pub amount: i128,
}

/// Ledgers per slot: one hour for a one-day period.
pub fn slot_len(period: u32) -> u32 {
    period.div_ceil(SLOTS).max(1)
}

/// Drops the slots that have left the window completely.
pub fn prune(slots: &mut Vec<Slot>, period: u32, now: u32) {
    let oldest = now.saturating_sub(period.saturating_sub(1)) / slot_len(period);
    while slots.first().is_some_and(|s| s.index < oldest) {
        slots.pop_front();
    }
}

/// What the window holds, or `None` if it doesn't fit an `i128`.
pub fn total(slots: &Vec<Slot>) -> Option<i128> {
    slots
        .iter()
        .try_fold(0i128, |sum, s| sum.checked_add(s.amount))
}

/// Adds a payment made at `now`. The caller has already checked that the total fits.
pub fn add(slots: &mut Vec<Slot>, period: u32, now: u32, amount: i128) {
    let index = now / slot_len(period);
    match slots.last() {
        Some(last) if last.index == index => {
            slots.pop_back();
            slots.push_back(Slot {
                index,
                amount: last.amount + amount,
            });
        }
        _ => slots.push_back(Slot { index, amount }),
    }
}
