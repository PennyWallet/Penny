# Penny: one wallet for the paid web

> **Status: scaffold.** Nothing runs yet. Progress is tracked in [`ROADMAP.md`](ROADMAP.md).
> **Testnet only. The smart-account kits are unaudited.**

Penny pays **HTTP 402** requests (**x402** and **MPP**) on **Stellar** in **USDC**, from a web app and a browser extension, with a passkey instead of a seed phrase and daily spending limits enforced on-chain.

## Who it's for
<!-- R9.01: readers, occasional AI users, agent operators. See PRD.md §4. -->

## Demo
<!-- R9.01: screenshots / GIF in docs/screenshots, optional video (R8.06). -->

## How to run
<!-- R9.01: must work on an empty testnet. Target: -->
The code is split across five repos (below), joined here as git submodules, so **clone recursively**:
```bash
git clone --recurse-submodules https://github.com/PennyWallet/Penny.git
cd Penny
pnpm install
pnpm run setup
pnpm demo
```

Already cloned without submodules? Run `git submodule update --init --recursive`.

## Repositories
| Repo | Mounted at | Holds |
|---|---|---|
| [PennyWallet/Penny](https://github.com/PennyWallet/Penny) (hub) | `/` | Docs, `ROADMAP.md`, workspace config and lockfile, `scripts/`, `contracts/`, `apps/cli` (P1), CI |
| [PennyWallet/Penny-core](https://github.com/PennyWallet/Penny-core) | `packages/` | `@penny/core` and `@penny/ui` |
| [PennyWallet/Penny-web](https://github.com/PennyWallet/Penny-web) | `apps/web/` | The PWA |
| [PennyWallet/Penny-extension](https://github.com/PennyWallet/Penny-extension) | `apps/extension/` | The MV3 extension |
| [PennyWallet/Penny-merchants](https://github.com/PennyWallet/Penny-merchants) | `apps/merchants/` | Demo merchants, faucet, fee sponsor (`/relay`), health |

## What's real and what's mocked
<!-- R9.01: AI answers (canned?), which limits are on-chain vs client-side, fallbacks chosen at gate G1. -->

## On-chain evidence
<!-- R9.01: contract IDs and tx hashes (x402, MPP, over-cap failure, revoked failure, site budget if L8). -->

## Privacy note
Payments on Stellar are public: anyone can see the amount, payee and time of every payment from a wallet.

## Contributing (humans and AI agents)
- Read [`AGENTS.md`](AGENTS.md) first, then [`Constraints.md`](Constraints.md).
- **Every contribution must update [`ROADMAP.md`](ROADMAP.md) in the same change** (task status, evidence, new tasks, progress counts, one update-log line). CI rejects changes that don't.

## Docs
[`PRD.md`](PRD.md) · [`ARCHITECTURE.md`](ARCHITECTURE.md) · [`ARCHITECTURE_ESSENTIALS.md`](ARCHITECTURE_ESSENTIALS.md) · [`ROADMAP.md`](ROADMAP.md) · [`project_structure.md`](project_structure.md) · [`Constraints.md`](Constraints.md) · [`Decision.md`](Decision.md) · [`FLOW.md`](FLOW.md)
