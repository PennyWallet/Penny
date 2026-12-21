# Spike notes (day 1, gate G1)

> Evidence from testnet. **Append only**: never rewrite earlier results (Constraints.md §1.2).
> Each answer needs a tx hash or a code link. Then update ARCHITECTURE.md, ARCHITECTURE_ESSENTIALS.md, Decision.md and ROADMAP.md.

## Shared contract IDs (R2.01)
- WebAuthn verifier:
- Ed25519 verifier:
- Spending-limit policy:
- Account WASM hash:

## V1. Do the x402 facilitator and MPP server accept a smart-account (C-address) payer? Are fees simulated correctly? (R2.05, R2.06)
- x402:
- MPP:

## V2. Spending-limit policy: period unit, readable usage, counts third-party-submitted transfers? (R2.03, R2.07)

## V3. Can the kit sign with a non-extractable WebCrypto Ed25519 key? (R2.04)

## V4. Exact x402 v2 and MPP header names (R2.08)

## V5. Does a single-use DNR header rule + reload pay a 402 page? (R2.09)

## V6. Stellar CLI `stellar-<name>` plugin resolution (P1)

## Testnet reset date and USDC source (R2.10)

## Gate G1 verdict (R2.11)
- Path chosen: main / delegated-G fallback / pocket-float fallback
- L8 (site-budget contract) allowed: yes / no
- Confirmed by the user on:
