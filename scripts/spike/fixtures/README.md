# Recorded 402 responses (spike, 2026-12-21, Stellar testnet)

Real responses from the official servers, saved by `03-x402.ts` and `05-mpp.ts` (R2.08).
R3.04 copies them into `packages/core/test/fixtures/` as recordings; never edit them by hand.

| File | What |
|---|---|
| `x402-v2-402.json` | `@x402/hono` 2.34 402: `PAYMENT-REQUIRED` header (base64 JSON, `x402Version: 2`) |
| `x402-v2-paid-402.json` | Retry with `PAYMENT-SIGNATURE` rejected by the stock facilitator (`event_not_transfer`) |
| `x402-v2-paid-200.json` | Retry settled (spike facilitator subclass); carries the `PAYMENT-RESPONSE` header |
| `mpp-charge-402.json` | `@stellar/mpp` 0.7.1 charge 402: `WWW-Authenticate: Payment … method="stellar", intent="charge"` |
| `mpp-charge-paid-C-402.json` | Smart-account credential (`Authorization: Payment …`) rejected: server crashed on SDK 17 |
