# Changelog

All notable changes to Penny are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Penny has no tagged release yet; the first will be `v0.1.0-hackathon`. Task-by-task detail is in [`ROADMAP.md`](ROADMAP.md) §15.

## [Unreleased]

### Added

- Passkey smart account on Stellar testnet with one device key per surface, each with a daily spending cap enforced on-chain.
- `@penny/core`: x402 payment pipeline, the `decide()` money gate (auto-pay, ask, deny), sign-once retry, receipts and pairing.
- Web app (PWA): onboarding, home, pay links (`/pay?url=`), device pairing and revoke, history, settings. Installs on iOS.
- MV3 extension: pays page-load x402 requests in one tap within its device key's cap.
- Demo merchants: paid article and files, testnet USDC faucet, fee sponsor (`/relay`), our own x402 facilitator, health check, and QR codes to pay from a phone.
- Live demo on Vercel: <https://penny-wallet-app.vercel.app> and <https://penny-shops.vercel.app>.
- "Night ledger" design with bundled Space Grotesk and JetBrains Mono fonts.
- MIT licence, Code of Conduct and contributing guide.

### Fixed

- Hosted shops print `https://` URLs behind Vercel's proxy.
