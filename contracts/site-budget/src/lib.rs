//! [P1] Per-site budget policy for Penny device rules.
//!
//! Keyed by (smart_account, context_rule_id, payee) → { limit, period, spent, window_start }.
//! Rejects a USDC `transfer` that would push one payee over its budget in the period.
//!
//! Roadmap: R8.01 · Req: L8 · Design: ARCHITECTURE.md §5.4, Decision.md D18
//! Status: scaffold stub. Start only if gate G2 passes.
#![no_std]
