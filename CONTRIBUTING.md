# Contributing to Penny

Thanks for helping. Penny is a wallet that pays HTTP 402 requests (x402 and MPP) on **Stellar testnet** in USDC, with a passkey smart account and a daily cap per device enforced on-chain. Contributions of any size are welcome: bug fixes, tests, docs, accessibility, translations.

## Where the code lives

Penny is five repos joined as git submodules into one pnpm workspace:

| Repo                                                              | Mounted at        | Holds                                                |
| ----------------------------------------------------------------- | ----------------- | ---------------------------------------------------- |
| [Penny](https://github.com/PennyWallet/Penny) (this hub)          | `/`               | Docs, `ROADMAP.md`, workspace config, `scripts/`, CI |
| [Penny-core](https://github.com/PennyWallet/Penny-core)           | `packages/`       | `@penny/core` and `@penny/ui`                        |
| [Penny-web](https://github.com/PennyWallet/Penny-web)             | `apps/web/`       | The web app (PWA)                                    |
| [Penny-extension](https://github.com/PennyWallet/Penny-extension) | `apps/extension/` | The MV3 extension                                    |
| [Penny-merchants](https://github.com/PennyWallet/Penny-merchants) | `apps/merchants/` | Demo shops, faucet, fee sponsor, x402 facilitator    |

Open your pull request in the repo that owns the folder you changed.

## Set up

You need Node 22.13+ and pnpm 11 (`corepack enable`).

```bash
git clone --recurse-submodules https://github.com/PennyWallet/Penny.git
cd Penny
pnpm install
pnpm typecheck && pnpm lint && pnpm test
```

Unit tests never touch the network. To run the demo against testnet, see **How to run** in [README.md](README.md) (`pnpm run setup`, then `pnpm demo`).

## Make a change

1. Pick an issue and ask to be assigned. Each issue names a roadmap task ID (like `R5.10`).
2. Fork the repo that owns the folder, add your fork as a remote **inside that submodule**, and create a branch there.
3. Make the change. Add or update tests next to the code (`*.test.ts`).
4. From the hub root, run `pnpm typecheck && pnpm lint && pnpm test`. All three must pass.
5. Commit with the task ID in the message, e.g. `Fix the history empty state (R5.10)`. The commit hook rejects messages without one.
6. Push to your fork and open a pull request. Link the issue and say how you tested it.

**Changes in a component repo:** you don't need to touch the hub. After merging, a maintainer bumps the submodule and updates `ROADMAP.md`.

**Changes in the hub itself:** CI requires a `ROADMAP.md` update in the same pull request (task status and one line at the top of the update log, §15). If you're unsure what to write, open the PR anyway and a maintainer will help.

## Ground rules

These keep a wallet safe. The full list is [`Constraints.md`](Constraints.md); read it before you start.

- **Testnet only.** Never point anything at mainnet.
- **Never commit secrets.** `.env` is git-ignored; use `.env.example` as the template.
- **Money is `bigint`** in base units, and a decimal string at every boundary. No floats, no `Number(amount)`.
- **Don't change without a maintainer's OK:** signing and retry logic, `decide()`, default limits, amount parsing, asset matching, pairing, extension permissions, CI workflows, and lint or TypeScript strictness.
- **Ask before adding a dependency.** Only the allowlist in `Constraints.md` §2.1 may be installed.
- No `any`, no `@ts-ignore`, no skipped tests to get green.
- Comments explain _why_, not _what_.

Using an AI assistant is fine, but you are responsible for the result: test it, understand it, and be ready to explain it in review. Untested or unexplained generated code will be closed.

Background reading, by need: [`ARCHITECTURE_ESSENTIALS.md`](ARCHITECTURE_ESSENTIALS.md) (short outline), [`ARCHITECTURE.md`](ARCHITECTURE.md), [`project_structure.md`](project_structure.md) (where files go), [`Decision.md`](Decision.md) (why each choice was made).

## Report a bug or suggest an idea

Open an issue in the repo that seems closest. Include what you did, what you expected, what happened, and your browser and OS. Never paste secret keys, seed phrases or `.env` contents.

## Security

Don't open a public issue for a vulnerability. [Report it privately](https://github.com/PennyWallet/Penny/security/advisories/new) (any repo's **Security** tab → **Report a vulnerability**), with the details and a way to reproduce it. Only the maintainers can see it. Penny is unaudited and testnet only; test USDC has no value.

## Licence and conduct

By contributing, you agree that your work is released under the [MIT licence](LICENSE), and you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
