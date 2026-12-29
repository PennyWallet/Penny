# AGENTS.md

Working instructions for coding agents in this repo. Humans are welcome too.
Judges looking for run steps: see **"How to run"** in `README.md`.

## The project in one paragraph
**Penny** is a wallet for paying **HTTP 402** requests (**x402** and **MPP charge**) on **Stellar testnet** in **USDC**. A PWA holds the user's passkey and a smart account. It is built first for developers whose scripts and agents pay (D37). Each surface (PWA, browser extension, the `stellar-pay` CLI) gets its own device key with a daily cap **enforced on-chain**. It's being built for Stellar Hacks: Full Orbit. **The deadline is 2027-01-01 18:00 UTC+1** (the organizers extended it from 2026-12-29 21:00). Working software beats ambitious claims.

## ⚠️ Update ROADMAP.md on every contribution
`ROADMAP.md` is the single task list for the repo. **Every contribution (every commit, pull request or agent turn that changes any file, including docs-only changes) must update `ROADMAP.md` in the same change:**
1. Set the status of each task you touched (`[ ]` → `[~]` → `[x]`, or `[!]` blocked / `[-]` cut).
2. Add `· Evidence:` (commit, PR, test name or testnet tx hash) to anything you mark `[x]`. No evidence, no `[x]`.
3. Add any new work you found as a new task with the next free ID. Never do unlisted work silently.
4. Never delete a task; cut it with `[-]`, the reason, and who approved it.
5. Recount the progress table in `ROADMAP.md` §2.
6. Add one line at the top of the update log (`ROADMAP.md` §15).

CI enforces this (`scripts/check-roadmap.ts`, roadmap task R1.08). A change without a roadmap update is not done.

## Read before you write code
1. **`ROADMAP.md`**: always. Pick the next task (respect `Needs:` and the gates), and see what's in progress.
2. **`ARCHITECTURE_ESSENTIALS.md`**: always. Short outline: rules, stack, on-chain model, pipeline, traps.
3. **`Constraints.md`**: always. Files, dependencies and logic you must never touch.
4. **`PRD.md` §7**: find the requirement ID (W1, L2, PAY6, S2, …) for what you're building, and its priority.
5. **`project_structure.md`**: where the file you're about to create or edit belongs, and what it may import.
6. **`ARCHITECTURE.md`**: only the section you need (§5 on-chain, §6 core, §7 data models, §8 surfaces).
7. **`FLOW.md`**: before touching anything that moves user data, keys, auth or payment state.
8. **`Decision.md`**: why each library and pattern was chosen. Read the entry before proposing to change one. `ARCHITECTURE.md` §16 has the pre-mortem behind them.
9. **`docs/spike-notes.md`**: what the day 1 testnet spike actually found. **It overrides assumptions marked [VERIFY].**

If the docs disagree: `Constraints.md` > `docs/spike-notes.md` > `ARCHITECTURE.md` > `Decision.md` > `FLOW.md` / `project_structure.md` > `ARCHITECTURE_ESSENTIALS.md` > `PRD.md`. Then fix the stale doc.

## Rules you must not break
The full blacklist is **`Constraints.md`**; the design rules are in `ARCHITECTURE_ESSENTIALS.md` → "Non-negotiable rules". The ones that cost money or security if broken:
- **Testnet only.** Never point anything at mainnet. Never fund the Smart Account Kit's shared default deployer.
- **Never commit or print secrets.** `.env` is git-ignored. The relayer API key lives only in `apps/merchants` (`/relay`).
- **No floats for money.** `bigint` in core, `AmountStr` (decimal string of base units) at every boundary.
- **Sign only after approval, once per request. Never re-sign on retry.**
- **The passkey is only used in `apps/web`.** Other surfaces pair.
- **Match assets by SAC contract ID**, never by code.
- **Protocol, decision and signing logic goes in `packages/core`**, not in the apps.
- **Don't hand-roll** x402/MPP encoding or auth digests. Use `@x402/stellar`, `@stellar/mpp`/`mppx` and `smart-account-kit`.

## Scope discipline
- Build **P0** first. Build P1 only when every P0 item in the same area works end to end. **Never build P2** (SDK, `window.stellarPay`, MPP sessions, mainnet, fiat ramps) unless the user asks.
- No new features that aren't in `PRD.md` §7. If something seems missing, ask; don't add it.
- The P1 Rust contract (`contracts/site-budget`, requirement L8) starts **only** if `docs/spike-notes.md` says the spike passed by Dec 22.

## Order of work
**`ROADMAP.md` is the source of truth for order and status** (phases, task IDs, dependencies, gates). `PRD.md` §12 is the summary. In short:
1. **Spike** (`scripts/spike/`): smart-account payment through a device key for x402 and MPP; spending-limit behavior; key signing callback. Write the results to `docs/spike-notes.md`, including transaction hashes.
2. `packages/core` with unit tests.
3. `scripts/setup.ts`, `apps/merchants`.
4. `apps/web`.
5. `apps/extension`.
6. Revoke flow and `scripts/integration.ts`; then L8 or the CLI.
7. README, transaction hashes, a fresh-clone test.

## Commands
Use **pnpm** only (no npm or yarn). Node 22.13+ (pnpm 11 needs it).

| Task | Command |
|---|---|
| Install | `pnpm install` |
| Set up testnet accounts and `.env` (works on an empty testnet) | `pnpm run setup` |
| Run everything (health check, merchants :8787, PWA :5173, extension build) | `pnpm demo` |
| Unit tests (all) | `pnpm test` |
| Unit tests (one package) | `pnpm --filter @penny/core test` |
| Testnet integration run (needs `.env`) | `pnpm test:integration` |
| Production builds (web app, extension, shops) | `pnpm build` |
| Type check | `pnpm typecheck` |
| Lint and format | `pnpm lint` · `pnpm format` |
| Pay from the terminal (after `login`; add `--local` for `pnpm demo`) | `node apps/cli/bin/stellar-pay.mjs pay <url> --yes` |
| Check external services | `curl localhost:8787/health` |
| Contract build and test (P1) | `cd contracts/site-budget && stellar contract build && cargo test` |

Before you say a task is done, run `pnpm typecheck && pnpm lint && pnpm test`, and all three must pass.

## Code conventions
- TypeScript **strict**. No `any` (use `unknown` and narrow). No non-null `!` on data from the network.
- **Validate everything from outside** (402 responses, messages, storage, env) with **zod** at the boundary.
- Errors: throw `PennyError` with a `PennyErrorCode`. Never throw strings or untyped errors across a package boundary.
- `decide()` stays a **pure function**: no I/O, no clock reads (pass `now` in context).
- Named exports only. One concept per file. File names in `kebab-case.ts`; React components in `PascalCase.tsx`.
- Tests live next to the code as `*.test.ts`. Recorded 402 fixtures go in `packages/core/test/fixtures/`.
- No `console.log` in `packages/core`; use the injected logger. Never log keys, signatures or full auth entries.
- Comments explain *why*, not *what*.
- Dependencies: only the allowlist in `Constraints.md` §2.1. Ask before adding anything else, and add a `Decision.md` entry when you do. Keep a single copy of `@stellar/stellar-sdk` (check with `pnpm why @stellar/stellar-sdk`).
- New files go where `project_structure.md` says. If a file isn't listed there, add it to that document in the same change.

## Testing expectations
- Every change to `decide()` gets a test for each affected row, including the boundaries (`==` and `+1`).
- Adapters are tested against recorded fixtures, not live servers.
- Unit tests never call testnet. Anything on testnet goes in `scripts/integration.ts`.
- Money code (`parseAmount`, `serializeAmount`, reservations) needs tests for zero, negative, too many decimals, and very large values.
- If you fix a bug, add a test that fails without the fix.

## Working with Stellar libraries
- These libraries are **new and change often**. Don't rely on memory for APIs. Check the installed package's types in `node_modules`, the Stellar docs (`https://developers.stellar.org/llms.txt`), or the Stellar docs MCP / Stellar Skills if they're available to you.
- Pinned versions: Stellar CLI 30.0.1, `soroban-sdk` 30.0.0, `@stellar/stellar-sdk` 17.4.x, `smart-account-kit` 0.11.x, account WASM stellar-accounts v0.8.0.
- When something marked **[VERIFY]** gets answered, record the answer and evidence (a transaction hash or a code link) in `docs/spike-notes.md`, then update `ARCHITECTURE.md` and `ARCHITECTURE_ESSENTIALS.md`.
- If a testnet call fails, check `localhost:8787/health` first. Shared testnet services go down.

## Keeping the docs true
- Design change → update `ARCHITECTURE.md` first, add or supersede an entry in `Decision.md` (and the one-line list in `ARCHITECTURE.md` §15), then `ARCHITECTURE_ESSENTIALS.md`, all in the same change.
- Change to how data, keys, auth or payment state moves → update `FLOW.md`.
- New, moved or renamed files → update `project_structure.md`.
- Any choice of library or pattern, even a small one → a `Decision.md` entry explaining **why**, not just what.
- Scope or requirement change → update `PRD.md` §7 and §12, and add or cut tasks in `ROADMAP.md`.
- **Every change, without exception → update `ROADMAP.md`** (status, evidence, new tasks, counts, log line).
- `README.md` must always say honestly what's mocked, which limits are on-chain versus client-side, and that it's testnet only. Judges count anything they can't confirm as not done.

## Repositories (multi-repo, decisions D20, D21)
All repos live in the **[PennyWallet](https://github.com/PennyWallet)** GitHub organization (Teescom is an admin and the commit identity). This hub joins four component repos as git submodules; together they form one pnpm workspace. The org profile is in `PennyWallet/.github`.

| Repo | Mounted at | Holds |
|---|---|---|
| [PennyWallet/Penny](https://github.com/PennyWallet/Penny) (hub) | `/` | Docs, `ROADMAP.md`, workspace config and lockfile, `scripts/`, `contracts/`, `apps/cli` (P1), CI |
| [PennyWallet/Penny-core](https://github.com/PennyWallet/Penny-core) | `packages/` | `@penny/core` and `@penny/ui` |
| [PennyWallet/Penny-web](https://github.com/PennyWallet/Penny-web) | `apps/web/` | The PWA |
| [PennyWallet/Penny-extension](https://github.com/PennyWallet/Penny-extension) | `apps/extension/` | The MV3 extension |
| [PennyWallet/Penny-merchants](https://github.com/PennyWallet/Penny-merchants) | `apps/merchants/` | Demo merchants, faucet, relayer proxy, health |

- Clone with `git clone --recurse-submodules`. `pnpm install` runs `prepare`, which enables the hooks in the hub and in every submodule.
- **A change inside a component:** commit in the submodule (message must name a task ID, enforced by its `commit-msg` hook), push it, then commit the submodule bump in the hub **together with the `ROADMAP.md` update** (the hub's `pre-commit` hook enforces that). Never leave the hub pointing at an unpushed submodule commit.
- Each submodule needs the same repo-local Teescom git config as the hub (see "Git" below).
- New files go in the repo that owns their folder; `project_structure.md` still describes the combined tree.

## Git
- **Identity:** the hub and every submodule commit and push as the **Teescom** GitHub account (repo-local git config: `user.name Teescom`, the Teescom noreply email, `credential.https://github.com.username Teescom`, and a repo-local credential helper that asks `gh auth token --user Teescom` at push time, so no token is stored and the active `gh` account stays as it is). Don't change it, and don't change the global git config or the active `gh` account.
- Commits are signed with the existing SSH signing key (user's choice). They show as "Unverified" on GitHub until that key is added to the Teescom account as a signing key.
- The pre-commit hook (`.githooks/pre-commit`) runs the roadmap check. Never bypass it.
- Work on a branch, never directly on `main` (the initial scaffold commit is the only exception). Small, focused commits.
- GitHub enforces this in all five repos: `main` only takes pull requests whose check has passed, for admins too, with no force-push or deletion. No review is required. Don't turn it off without the user's OK. The required check is `check` in the hub and `check / check` in the components; renaming a CI job means updating that setting.
- Commit messages: imperative mood, with the roadmap task ID and requirement ID when there is one, e.g. `core: add site budget check to decide() (R3.08, L7)`.
- Every commit includes its `ROADMAP.md` update. Don't make a separate "update roadmap" commit later.
- **Don't add AI attribution** (no co-author lines, no "generated with" footers) to commits or PR descriptions.
- Never commit `.env`, keys, `node_modules` or build output.

## Stop and ask the user before you
- Change the on-chain model (rules, signers, policies) or the signing flow.
- Do anything `Constraints.md` forbids or marks "only with the user's OK."
- Add a dependency outside the allowlist, or change a pinned version.
- Move a requirement between P0, P1 and P2, build something not in the PRD, or cut a `ROADMAP.md` task.
- Pass a roadmap gate (G1–G4); gates need the user's confirmation.
- Fall back from smart-account payments to delegated signers or pocket floats (spike outcome).
- Delete files, rewrite git history, or touch `.env` or secrets.
- Leave a task with failing tests you can't fix.
- Do anything on mainnet, or with real funds.

## Definition of done
- **`ROADMAP.md` updated**: task marked `[x]` with evidence, counts recounted, update-log line added.
- Meets the requirement in `PRD.md` §7 and the task's "Done when" in `ROADMAP.md`, including edge cases.
- `pnpm typecheck && pnpm lint && pnpm test` pass.
- New logic has tests; testnet behavior has been run at least once, and you say what you ran.
- Docs updated if behavior or design changed (`ARCHITECTURE.md`, `Decision.md`, `FLOW.md`, `project_structure.md` as relevant).
- Nothing in `Constraints.md` was violated.
- You report what's done, what isn't, and anything mocked.
