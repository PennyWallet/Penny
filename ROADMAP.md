# ROADMAP: Penny, from docs to 100% readiness

> The single, living task list for this repo: every piece of remaining work, its order, what "done" means, and where it stands.
> **Deadline: 2026-12-29 21:00 UTC+1** (Stellar Hacks: Full Orbit submission).
> Requirement IDs (W1, L2, PAY6, …) refer to `PRD.md` §7. Design: `ARCHITECTURE.md`. Rules: `Constraints.md`.

---

## ⚠️ The roadmap rule: update this file on every contribution

**Every contribution to this repo (every commit, pull request or agent turn that changes a file) must update this file in the same change.** No exceptions for "small" changes, docs-only changes, or fixes.

On each contribution:
1. **Status.** Change the status of every task you worked on (`[ ]` → `[~]` → `[x]`, or `[!]` / `[-]`).
2. **Evidence.** When you mark a task `[x]`, add `· Evidence:` with a commit hash, PR link, test name or testnet transaction hash. No evidence, no `[x]`.
3. **New work.** If you find work that isn't listed, add it as a new task in the right phase, with the next free ID. Never do unlisted work silently.
4. **Never delete a task.** If it's no longer needed, mark it `[-]` with the reason and who approved the cut.
5. **Blocked.** Mark `[!]` with what blocks it and what you need.
6. **Progress table.** Update the counts and readiness % in §2.
7. **Update log.** Add one line at the top of §15 (date, who, tasks touched, one-line summary). The log is append-only.

CI enforces the first part: `scripts/check-roadmap.ts` (task R1.08) fails any change set that modifies files but not `ROADMAP.md`.

---

## 1. What "100% readiness" means

The repo is **100% ready** when all of these are true:
- Every **P0** task in phases 1–7 and 9 is `[x]` with evidence, or `[-]` with the user's written approval.
- Gates **G1**, **G3** and **G4** are passed (G2 only matters if L8 is attempted).
- A fresh clone on a clean machine runs `pnpm install && pnpm run setup && pnpm demo` on an empty testnet and completes flows F1–F7 using only the README.
- Every `[VERIFY]` item in the docs is answered in `docs/spike-notes.md`.
- The submission is filed on DoraHacks before the deadline.

**P1 tasks** make the project stronger but don't count toward readiness. **P2** (phase 10) is post-hackathon.

### Status legend
| Mark | Meaning |
|---|---|
| `[ ]` | Not started |
| `[~]` | In progress |
| `[x]` | Done, with evidence |
| `[!]` | Blocked (reason given) |
| `[-]` | Cut (reason and approver given) |

### Task line format
`- [ ] **R<phase>.<nn>** \`P0\` Task · Req: … · Needs: … · Done when: … · Evidence: …`

---

## 2. Progress

**Readiness: 60% (54 of 90 P0 tasks done, 9 in progress, 0 blocked).** Planning (phase 0) is excluded from the count.

| Phase | Dates | P0 done / total | P1 done / total | Status |
|---|---|---|---|---|
| 0. Planning docs | Dec 21 | n/a (8 of 10 tasks done) | n/a | 🟡 Almost done |
| 1. Repo bootstrap | Dec 21–22 | 10 / 14 (4 in progress) | 0 / 0 | 🟡 In progress |
| 2. Testnet spike + gate G1 | Dec 21–22 | 11 / 12 (1 cut) | 0 / 0 | 🟡 G1 passed; R2.09, R2.12 left |
| 3. `packages/core` | Dec 23 | 17 / 17 | 0 / 1 | ✅ Built, unit-tested, and paid on testnet through `createPenny().fetch` (R3.18) |
| 4. Setup + demo merchants | Dec 24 | 9 / 11 | 0 / 2 | 🟡 All but R4.09 (QR, phone) and R4.13 (user OK) done; /relay is our own sponsor (D24) |
| 5. PWA | Dec 24–25 | 6 / 15 | 0 / 0 | 🟡 Shell, device rule, home, devices, history, settings done (R5.01, R5.04, R5.05, R5.08–R5.10); design pass running (R5.15); `/pay` works on desktop (R5.06, phone left); onboarding needs a real-passkey check (R5.03) |
| 6. Extension | Dec 26 | 0 / 8 | 0 / 2 | ⚪ Stubs only |
| 7. Proof + hardening | Dec 27 | 1 / 5 | 0 / 0 | 🟡 Integration script green twice on testnet (R7.02) |
| 8. P1 extras | Dec 27 | n/a | 0 / 7 | ⚪ Stubs only |
| 9. Submission | Dec 28–29 | 0 / 8 | 0 / 1 | ⚪ Not started |
| **Total** | | **54 / 90** | **0 / 13** | |

> Keep this table honest. Recount from the task lists whenever you change a status (`grep -c` the `P0` lines per phase).

---

## 3. Gates (hard stops that need the user)

| Gate | When | Question | Decides | Status |
|---|---|---|---|---|
| **G1** | End of Dec 22 | Can a smart-account device key pay x402 and MPP on testnet under the spending-limit policy? | Main path vs fallback ladder (`ARCHITECTURE.md` §5.1); whether L8 may start. **User confirms.** | ✅ Passed 2026-12-21 (user): main path for x402; MPP to P1 (D22); facilitator choice is R2.13 |
| **G2** | Before R8.01 | Did G1 pass by Dec 22, and is all P0 in phases 3–6 on track? | Build the Rust site-budget contract (L8) or the CLI | ⚪ |
| **G3** | Dec 28 18:00 UTC+1 | Code freeze: only fixes and docs after this | Stops new features | ⚪ |
| **G4** | Dec 29 before 21:00 UTC+1 | Submitted on DoraHacks? | Done | ⚪ |

---

## 4. Phase 0: Planning docs (Dec 21)

- [x] **R0.01** `P0` Write `PRD.md` · Evidence: in repo
- [x] **R0.02** `P0` Write `ARCHITECTURE.md` and `ARCHITECTURE_ESSENTIALS.md` · Evidence: in repo
- [x] **R0.03** `P0` Pre-mortem (`ARCHITECTURE.md` §16) and apply all 11 changes · Evidence: CH1–CH11 marked applied
- [x] **R0.04** `P0` Write `AGENTS.md` and `CLAUDE.md` · Evidence: in repo
- [x] **R0.05** `P0` Write `project_structure.md`, `Constraints.md`, `Decision.md`, `FLOW.md` · Evidence: in repo
- [x] **R0.06** `P0` Write `ROADMAP.md` and add the roadmap rule to every doc · Evidence: this file; D19 in `Decision.md`
- [x] **R0.07** `P0` Cross-check all docs agree · Evidence: consistency pass on 2026-12-21
- [ ] **R0.08** `P0` Render-check the 9 Mermaid diagrams in `FLOW.md` · Done when: all render on GitHub (or in a Mermaid previewer) without errors
- [ ] **R0.09** `P0` **(User)** Register for the hackathon on DoraHacks · Done when: registered
- [x] **R0.10** `P0` **(User decides)** Create the GitHub repository (public by submission time) and push the docs · Done when: remote exists and docs are on `main` · Evidence: user chose public repos on Teescom, split into 5 (D20); hub https://github.com/Teescom/Penny `main` pushed 2026-12-21 (see R1.12)

---

## 5. Phase 1: Repo bootstrap (Dec 21–22, alongside the spike)

- [x] **R1.01** `P0` `git init`, `.gitignore` (`.env*` except `.env.example`, `node_modules`, `dist`, `.output`, `.wxt`, `target`), first commit of the docs · Done when: clean `git status`; `.env` ignored · Evidence: repo initialized on `main` 2026-12-21 with local identity **Teescom** (`317993064+Teescom@users.noreply.github.com`), `core.hooksPath .githooks`; first commit `10a2271` (signed, author Teescom). Remote not created yet (R0.10)
- [x] **R1.02** `P0` Root `package.json` (scripts: `setup`, `demo`, `test`, `test:integration`, `typecheck`, `lint`, `format`), `pnpm-workspace.yaml`, `.nvmrc` (22.13, raised from 22.12 for pnpm 11.17, T18), `.npmrc` · Done when: `pnpm install` succeeds on the `.nvmrc` Node · Evidence: `pnpm install` OK with pnpm 11.17 on Node 26.9 (engines `>=22.13`, `packageManager pnpm@11.17.0`); `pnpm-workspace.yaml` has `overrides`, `allowBuilds`, `minimumReleaseAgeExclude` (Decision.md T18). Node 22.13 verified by the CI run (see update log)
- [x] **R1.03** `P0` `tsconfig.base.json` with `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` · Done when: an empty package type-checks · Evidence: `pnpm -r typecheck` passes in all 6 packages (TypeScript 6.0.3); core uses `lib: [ES2023, WebWorker]`, `types: []`
- [x] **R1.04** `P0` ESLint + Prettier with the `Constraints.md` bans · Done when: a test file using each banned pattern fails lint · Evidence: temp file in `packages/core/src/money/` with `parseFloat`, `Number()`, `Math.round`, `console.log`, `eval` → 5 lint errors; `pnpm lint` clean on the repo. Unused `_`-params allowed (T18)
- [~] **R1.05** `P0` Package skeletons per `project_structure.md` · Needs: R1.02 · Done when: `pnpm -r build` and `pnpm typecheck` pass on empty packages · Progress: all packages exist; `pnpm -r typecheck` passes; `pnpm test` passes (core: 9 files, 62 `it.todo`). `pnpm -r build` not run yet (WXT needs real entrypoints, R6.01)
- [x] **R1.06** `P0` `.env.example` with every variable from `ARCHITECTURE.md` §12, each with a comment, no real values · Done when: matches the zod config schema keys (checked again in R3.03) · Progress: written (R1.10); zod schema pending (R3.03) · Evidence: zod schema done in R3.03; `schema.test.ts` asserts the keys match `.env.example` (Penny-core `f5a274c`)
- [~] **R1.07** `P0` CI (`.github/workflows/ci.yml`): typecheck, lint, unit tests, gitleaks, the `Constraints.md` grep checks (mainnet strings, `navigator.credentials` outside `apps/web`), single `@stellar/stellar-sdk` copy · Needs: R1.04, R1.05 · Done when: CI green on `main`; a branch adding a mainnet string fails · Progress: **CI green on `main`**: run 50794261605 on `34fa3a7` (Node 22.13, submodules checked out, typecheck, lint, tests, constraint greps, single SDK, gitleaks). Still to do: show a branch with a mainnet string fails
- [~] **R1.08** `P0` **Roadmap guard** `scripts/check-roadmap.ts`: fails if a commit range changes any file but not `ROADMAP.md`; run in CI and as a pre-commit hook · Needs: R1.07 · Done when: a test commit without a roadmap change fails CI and the hook · Progress: **pre-commit half verified**: commit `10a2271` passed the hook; a test commit changing only `README.md` was rejected with the roadmap message (then reverted). CI half still unproven: on a push to `main` the range is empty, so it needs a PR without a roadmap change to show it fails
- [~] **R1.09** `P0` Install pinned core deps · Needs: R1.05 · Done when: `pnpm why @stellar/stellar-sdk` shows one version · Progress: installed `@stellar/stellar-sdk` 17.4.0 (single copy, verified in `node_modules/.pnpm`), `smart-account-kit` 0.11.1, `@x402/stellar`/`core`/`fetch`/`hono` 2.34.0, `zod` 4.6, `dexie` 4.4, React 19.3, Vite 8.4, WXT 0.21, Hono 4.13, Tailwind 4.3, TanStack Query 5. **MPP packages blocked → R1.11**. CLI deps deferred to R8.02
- [x] **R1.10** `P0` Scaffold the full repo per `project_structure.md`: every folder (empty ones with `.gitkeep`), root configs, package manifests, stub files with header comments naming their roadmap task, and the real data models (`packages/core/src/types.ts`, `errors.ts`, `money/amount.ts`) · Done when: the tree matches `project_structure.md` and every stub names its task · Evidence: 118 files created on 2026-12-21; money helpers sanity-checked with Node type stripping (parse/serialize/format, ceilings, 7-decimal limit)
- [x] **R1.11** `P0` **Resolve the MPP SDK conflict (user decision).** `@stellar/mpp` 0.7.1 (latest) declares peers `@stellar/stellar-sdk ^15.1.0` (we pin 17.4 for the kit and x402) and `mppx ^0.6.29`; `mppx` requires `viem` (blacklisted in `Constraints.md` §2.2). Options: (a) install with an exception: accept the SDK peer mismatch under our 17.4 override + allow `viem` only where `mppx` needs it, and prove it works in the spike (R2.06); (b) drop MPP to P1 and ship x402 only; (c) wait for an `@stellar/mpp` release on SDK 17. · Req: PAY1, M2 · Blocks: R2.06, R3.06, R4.04 · Done when: the user picks an option and it is recorded in `Decision.md` · Evidence: user chose (a) "Test MPP in spike" 2026-12-21; Decision.md **X2**; installed `@stellar/mpp` 0.7.1 + `mppx` 0.6.31 in core and merchants (single SDK 17.4.0 kept); all MPP entry points load and the client types compile offline. Testnet proof moves to R2.06
- [x] **R1.12** `P0` **Split into five repos (user request, D20):** hub `Teescom/Penny` + submodules `penny-core` (`packages/`), `penny-web`, `penny-extension`, `penny-merchants` (`apps/*`), history kept via `git subtree split`; each component has README, AGENTS/CLAUDE pointer, `.gitignore`, `commit-msg` hook requiring a task ID, repo-local Teescom identity and credential helper; hub CI checks out submodules (X1); `prepare` enables hooks everywhere · Done when: a fresh `git clone --recurse-submodules` installs and passes typecheck, lint and test · Evidence: repos created public on Teescom 2026-12-21; component commits `dcc831c` (core), `5b26395` (web), `fac5abd` (extension), `f18f28b` (merchants); fresh-clone check recorded in the update log
- [x] **R1.13** `P0` **Move the repos into the PennyWallet org (user request, D21):** transfer and rename to `PennyWallet/Penny`, `Penny-core`, `Penny-web`, `Penny-extension`, `Penny-merchants`; add `PennyWallet/.github` org profile; update `.gitmodules`, READMEs and docs; repoint clones · Done when: a fresh `git clone --recurse-submodules https://github.com/PennyWallet/Penny.git` installs and passes checks, and CI is green · Evidence: transfers done 2026-12-21 (all public); org profile commit `233328c`; fresh `git clone --recurse-submodules` of PennyWallet/Penny (`2475b21`) installs and passes typecheck, lint, test. **CI red (run 50799305725):** only the gitleaks step fails, because `gitleaks-action` needs a license key for organization repos; every other step passes. User chose the gitleaks CLI; workflow now runs gitleaks v8.30.1 (checksum-verified) over the hub and all four submodules (X1 change 2). **CI green: run 50799974050** on `4994ed2`; gitleaks checksum OK, 23 commits across 5 repos scanned, no leaks
- [x] **R1.14** `P0` **Clear the gitleaks false positives on PR #1 (user-approved, X3):** CI failed with "leaks found: 3"; all three are public on-chain IDs (WebAuthn verifier contract ID, a testnet tx hash) in commit `b651f5b`. Ignore them by exact fingerprint in `.gitleaksignore` · Done when: gitleaks passes on the hub and all submodules · Evidence: local gitleaks 8.30.1 (checksum OK): no leaks in all 5 repos; Decision.md X3

---

## 6. Phase 2: Testnet spike and gate G1 (Dec 21–22)

Throwaway code in `scripts/spike/`. Every result goes in `docs/spike-notes.md` with transaction hashes.

- [x] **R2.01** `P0` Fund testnet accounts with friendbot; record the kit's current testnet IDs (WebAuthn verifier, Ed25519 verifier, spending-limit policy, account WASM `c514d35e…`) and check they exist on-chain · Needs: R1.09 · Done when: IDs and checks in spike notes · Evidence: `scripts/spike/01-accounts.ts`; all three instances + WASM hashes match the kit defaults, account WASM uploaded; trustline txs `ea0c52a4…`, `450ae953…`, `ae729cf6…` (spike notes §Shared IDs)
- [x] **R2.02** `P0` Create a passkey smart account from a minimal page through the relayer · Needs: R2.01 · Done when: contract ID + deploy tx hash recorded · Evidence: `CD6V3XRO…6DOP`, deploy tx `0dc63ef1…5bde` (`02-wallet.ts`). **Caveats:** software WebAuthn authenticator, not a browser page (browser passkey → R5); SDF relayer proxy and Horizon were down, so deployed by a dedicated funded deployer through RPC → relayer path re-check is R2.12
- [x] **R2.03** `P0` Add a `dev:<id>` rule (`CallContract(USDC SAC)`, Ed25519 signer, spending-limit policy) · Needs: R2.02 · Done when: tx hash; **V2 answered**: period unit, usage readable, counts third-party-submitted transfers · Evidence: `dev:web` ruleId 1, tx `7f90e0e4…6bf2`; V2: period in ledgers (17280, rolling), usage readable via `get_spending_limit_data`, facilitator-submitted x402 transfers counted (spike notes V2)
- [x] **R2.04** `P0` Sign with a non-extractable WebCrypto Ed25519 key through the kit (callback) · Needs: R2.03 · Done when: **V3 answered** (works, or fallback chosen per `ARCHITECTURE.md` §6.6) · Evidence: V3 = **works** via the kit's `AuthDigestSigner` callback; rule `dev:webcrypto` `5e155dc3…7169`, 0.01 USDC paid `bde45fb6…d72e` (`06-webcrypto.ts`). Found: kit reconnect needs persisted kit storage (`WalletProvenanceError` otherwise) → PWA must keep it in IndexedDB
- [x] **R2.05** `P0` Pay an x402 endpoint from the smart account via the OZ testnet facilitator, signed by the device key · Needs: R2.03 · Done when: settled tx hash; **V1 (x402) answered**, including fee simulation (B2) · Evidence: settled `e0684e8f…d93a`, `b8ded6dd…25a7`, `d7de36f7…f9ed` (0.05 USDC each, device key only, policy counted). **V1 x402 = yes, with two facilitator changes:** stock `@x402/stellar` 2.34 facilitator rejects (1) fees above 50,000 stroops (measured 3.79M first payment, 349k later) and (2) the policy's `spending_limit_enforced` event; spike used a local official facilitator with a raised ceiling + a spike-only event filter. Hosted OZ facilitator not tested (Horizon/relayer down, `/supported` needs a key) → R2.13
- [-] **R2.06** `P0` Pay an MPP charge (pull, sponsored) from the smart account · Needs: R2.03 · Done when: settled tx hash; **V1 (MPP) answered** · **Also (X2):** this is the go/no-go for running `@stellar/mpp` on SDK 17.4. If the charge fails because of the 15→17 mismatch, record it in spike notes and ask the user about falling back to x402 only · **Blocked (G1 decision):** `@stellar/mpp` 0.7.1 fails on SDK 17.4 on both sides (client `envelope.v1 is not a function` even for a G payer; server `txEnvelope.switch is not a function` on our C-address credential); no funds moved. The 0.7.1 server also rejects C-address payers by design (stellar/stellar-mpp-sdk#90). Options in spike notes §G1 · **Cut from P0 2026-12-21, approved by the user at G1 ("MPP to P1, x402 only", D22):** the test was run and answered no; MPP work continues as P1 (R8.07)
- [x] **R2.07** `P0` Over-cap payment fails on-chain · Needs: R2.05 or R2.06 · Done when: failing tx hash and decoded error recorded · Evidence: 5 USDC with 4.89 left → enforcing simulation `Error(Auth, InvalidAction)`; forced submit **FAILED on-chain `7d248cd7…0ec4`**, policy total unchanged; control (same method, 0.01) **SUCCESS `9f06e648…19ea`** (`04-overcap.ts`). Note: the host reports the policy panic as `Error(Auth, InvalidAction)`, not #3221; the UI must map that
- [x] **R2.08** `P0` Record real 402 responses (x402 v2, v1 if available, MPP) and the exact header names · Needs: R2.05, R2.06 · Done when: **V4 answered**; raw responses saved for fixtures (R3.04) · Evidence: `scripts/spike/fixtures/` (5 recordings + README); x402 v2 `PAYMENT-REQUIRED` / `PAYMENT-SIGNATURE` / `PAYMENT-RESPONSE`; MPP `WWW-Authenticate: Payment …` / `Authorization: Payment …`. No v1 server available; MPP `Payment-Receipt` not observed (no MPP payment succeeded)
- [ ] **R2.09** `P0` Throwaway MV3 extension: single-use DNR header rule + reload pays a 402 page · Done when: **V5 answered** (works, or viewer fallback chosen) · Note: needs the user to load an unpacked extension in Chrome; not run in the 2026-12-21 spike session
- [x] **R2.10** `P0` Find the next testnet reset date and a testnet USDC source for the faucet account · Done when: both in spike notes (PRD open questions 4–5) · Evidence: Stellar docs (checked 2026-12-21): no more testnet resets scheduled in 2026; USDC bought on the testnet DEX with friendbot XLM, `c07ad82e…9377` (spike notes §R2.10)
- [x] **R2.11** `P0` **Gate G1:** write the verdict in spike notes, update `[VERIFY]` items and `Pending spike` entries in `ARCHITECTURE.md`, `ARCHITECTURE_ESSENTIALS.md` and `Decision.md`; **get the user's confirmation** of the path (main or fallback) · Needs: R2.01–R2.10 · Done when: user confirmed; G1 row in §3 updated · Evidence: user confirmed 2026-12-21: main path (smart account + device key + on-chain cap) for x402; MPP to P1 (D22); spike notes §G1 decision; `[VERIFY]` items answered in `ARCHITECTURE.md` §5 and `ARCHITECTURE_ESSENTIALS.md`. Facilitator choice stays open as R2.13
- [x] **R2.12** `P0` Re-check the SDF relayer proxy deploy path (and Horizon) when the services are up; record a relayer-deployed wallet or switch `pnpm run setup`/PWA onboarding to a dedicated deployer · Needs: R2.02 · Done when: relayer deploy tx hash, or a recorded decision · Evidence: recorded decision D24 (own sponsor at `/relay`; SDF proxy timed out, OZ Channels hosted endpoint undocumented, spike notes R4.07) and a wallet deployed through it, `eb2046f1…907a`
- [x] **R2.13** `P0` **x402 facilitator for policy-guarded smart accounts:** settle needs a fee ceiling above the stock 50,000 stroops and must accept the spending-limit policy's `spending_limit_enforced` event. Pick (user, at G1): run the official facilitator scheme in `apps/merchants` with both settings, and/or file both changes upstream and test the OZ hosted facilitator · Needs: R2.05, G1, R4.12 · Done when: an x402 payment settles through the chosen facilitator with no spike-only patch, tx hash recorded · Progress: **user chose our own facilitator in `apps/merchants`** 2026-12-21 (Decision D23); built in R4.12 · Evidence: settled through our own facilitator (D23) with no spike-only patch: `c9f3df5dc9bae89dda0e27bfb96d533e1c006a64b40869f3c1e9467fe80fe868` (spike notes, R4.12)

---

## 7. Phase 3: `packages/core` (Dec 23)

- [x] **R3.01** `P0` `types.ts`, `errors.ts` (`PennyError`, codes, `toUserMessage` → 5 messages) · Req: §10 of ARCHITECTURE · Needs: R1.05 · Done when: types compile; message mapping tested · Progress: `types.ts` (all §7.1 models + `DecisionContext` + `DEFAULTS`) and `errors.ts` (`PennyError`, `toUserMessage`, scaffold-only `notImplemented`) written in R1.10; not compiled with tsc yet, no tests · Evidence: Penny-core `58023ea` (PennyWallet/Penny-core#1): `errors.test.ts` maps all 22 codes to the 5 messages; `pnpm typecheck` passes
- [x] **R3.02** `P0` `money/amount.ts`: `parseAmount`, `serializeAmount`, `formatUsdc` · Req: D8 · Done when: tests for zero, negative, > 7 decimals, huge, non-numeric · Progress: implemented in R1.10 (`parseAmount`, `serializeAmount`, `parseUsdc`, `formatUsdc`); ad-hoc sanity run passed; Vitest file `amount.test.ts` still empty · Evidence: Penny-core `58023ea` (PennyWallet/Penny-core#1): `amount.test.ts` covers zero, negatives, signs, > 7 decimals, ceiling ==/+1, 40-digit and 2^64 values, non-numeric, round-trips
- [x] **R3.03** `P0` `config/schema.ts` (zod) and `config/networks.ts` (testnet constants) · Needs: R2.01 · Done when: schema keys match `.env.example`; invalid env fails with a clear message · Evidence: Penny-core `f5a274c` (PennyWallet/Penny-core#3): `schema.test.ts`: keys equal `.env.example` minus `SERVER_ONLY_KEYS`; non-testnet, bad contract IDs and URLs fail naming the key without echoing values; secrets never parsed. `networks.ts` unchanged
- [x] **R3.04** `P0` Fixtures from R2.08 in `packages/core/test/fixtures/` (plus bad-input cases) · Needs: R2.08 · Done when: at least x402 v2, MPP, wrong network, bad amount, multiple options · Evidence: Penny-core `002cb46` (PennyWallet/Penny-core#2): 4 recordings in `core/test/fixtures/` + README; wrong network, bad amount, several options and lookalike asset built in `x402.test.ts` from the recording with `encodePaymentRequiredHeader`
- [x] **R3.05** `P0` x402 adapter (wrapping `@x402/stellar`) · Req: PAY1 · Needs: R3.04 · Done when: detect/parse/buildRetry/parseReceipt tests pass on fixtures · Evidence: Penny-core `002cb46` (PennyWallet/Penny-core#2): `x402.test.ts` (detect, parse, v1 fallback, option selection, NO_COMPATIBLE_OPTION, buildRetry, parseReceipt settled/failed/unknown, detectProtocol). Adds `SignedPayment.retryHeaders` (ARCHITECTURE.md §7.1)
- [ ] **R3.06** `P1` MPP adapter (wrapping `@stellar/mpp` + `mppx`) · Req: PAY1 · Needs: R3.04, R8.07 · Done when: same as R3.05 for MPP · Moved P0→P1 at G1 (D22, user)
- [x] **R3.07** `P0` `validate.ts`: amount, payee, self-payment, asset by SAC ID, final URL origin, `displayDomain` with punycode, no-compatible-option message · Req: PAY2 · Done when: tests for E5, E6, E7, E9, E13 · Evidence: Penny-core `002cb46` (PennyWallet/Penny-core#2): `validate.test.ts` covers E5 (incl. ceiling ==/+1), E6, payee format, network, D9, E9, E13 punycode, E18. E7 (no compatible option) lives in the adapter
- [x] **R3.08** `P0` `decide.ts` (pure) with all 12 rules in order · Req: PAY3, PAY5, PAY11, L6, L7 · Needs: R3.01, R3.02 · Done when: one test per row plus `==`/`+1` boundaries · Evidence: Penny-core `58023ea` (PennyWallet/Penny-core#1): `decide.test.ts`, one test per rule, ==/+1 boundaries for balance, cap, site budget, auto-pay, rate limit, expiry, mute, trust; precedence and purity; order and conditions exactly as ARCHITECTURE.md §6.3
- [x] **R3.09** `P0` `decide/context.ts`: balance and cap reads (15 s cache), reservations, site spent today, trust/mute state · Needs: R3.08, R3.15 · Done when: tested with a fake chain reader · Evidence: Penny-core `074a61b` (PennyWallet/Penny-core#5): `context.test.ts` with fake chain reader, queue and store; site spend counts queued receipts, fed into `decide()` → `site_budget_exceeded`
- [x] **R3.10** `P0` `payment-queue.ts`: one in flight per device, reservations · Req: PAY7 · Done when: concurrency test (3 simultaneous requests) passes · Evidence: Penny-core `f5a274c` (PennyWallet/Penny-core#3): `payment-queue.test.ts`: FIFO per device, devices independent, reserve/release on settle and failure, failure doesn't block, 3 simultaneous requests vs cap → 2 run + 1 `OVER_CAP`, refused admission reserves nothing
- [x] **R3.11** `P0` `signer.ts` + `expiry.ts`: device-key signing via the kit, sign-once guard, expiry `min(timeout, 120 s)` from ledger close times · Req: PAY6, D10 · Needs: R2.04 · Done when: signing a request twice throws; expiry unit-tested · Evidence: Penny-core `9c09c9a` (PennyWallet/Penny-core#4): `signer.test.ts` (real WebCrypto key + real kit on a smart-account auth entry; rule binding; stricter expiry wins; signing a request twice throws) and `expiry.test.ts` (120 s cap, shorter timeout, faster ledgers, slowest-interval rule, ==/+1 boundaries)
- [x] **R3.12** `P0` `receipts.ts`: state machine (`FLOW.md` §4.2), persist before signing, reconcile on startup · Req: H2 · Done when: every transition tested, including `unknown` → settled/failed · Evidence: Penny-core `f5a274c` (PennyWallet/Penny-core#3): `receipts.test.ts`: every allowed and every forbidden transition, final states, signed payload kept in flight and dropped at final (D15), no query strings (E18), reconcile of queued/signing/submitted/unknown incl. `unknown` → settled/failed, chain-only (never re-signs)
- [x] **R3.13** `P0` `pipeline/fetch.ts` + `retry.ts`: full pipeline, GET-only option, price-changed re-ask, `paid_not_delivered`, retry reuses payload · Req: PAY6, PAY8, PAY9 · Needs: R3.05–R3.12 · Done when: mocked-fetch tests for each outcome in `FLOW.md` §3.3 · Evidence: Penny-core `37818e5` (PennyWallet/Penny-core#7): `fetch.test.ts` (15 tests: non-402, GET-only, final URL, auto pay, no sign before approval + mute, trust 30 d, payload persisted before send, retry reuses payload, unknown on no response, price-change re-ask, declined new price, same-price 402, paid_not_delivered, deny never signs, signing failure). The x402 builder is faked here; its testnet run is R3.18
- [x] **R3.14** `P0` `dexie-store.ts`: tables `receipts`, `devices`, `kv`, `keys`; `AmountStr` at the boundary; no query strings stored · Req: H1, H3 · Done when: round-trip tests (fake-indexeddb) · Evidence: Penny-core `9c09c9a` (PennyWallet/Penny-core#4): `dexie-store.test.ts` on fake-indexeddb: round trips for receipts, devices, settings, wallet, site rules; AmountStr in rows; query strings refused; clearHistory keeps in-flight; corrupted rows rejected; non-extractable keys verify
- [x] **R3.15** `P0` `wallet-service.ts` + `cap-usage.ts` (estimated fallback) · Req: L3 · Needs: R2.03 · Done when: works against testnet in a manual check; unit tests with a fake reader · Evidence: Penny-core `074a61b` (PennyWallet/Penny-core#5): `cap-usage.test.ts`, `wallet-service.test.ts` (fake reader: 15 s cache, shared reads, B9 fallback, D9 issuer check). Manual testnet read 2026-12-21 of spike wallet `CD6V3XRO…` at ledger 6367741: balance 9.83 USDC, rule 1 spent 0.16 = policy `cached_total_spent`, 4.84 remaining
- [x] **R3.16** `P0` `pairing.ts`: code, approve URL (fragment), on-chain verification · Req: L2 · Done when: tests; a callback with a mismatched key is rejected · Evidence: Penny-core `a28531f` (PennyWallet/Penny-core#6): `pairing.test.ts` (stable 6-char code with a known-vector check, fragment-only URL round trip, attacker key / missing rule / extra or delegated signer / wrong verifier / wrong target / missing policy rejected, malformed callback rejected without a chain read, RPC failure → NETWORK_ERROR)
- [x] **R3.17** `P0` `createPenny()` public API and `index.ts` exports only · Needs: all above · Done when: `apps/*` can import only from `@penny/core` · Evidence: Penny-core `be727b0` (PennyWallet/Penny-core#8): `penny.test.ts` (setup and pairing refusals, pass-through, pairing on the configured origin, startup reconcile; index exports the entry point and keeps decide/signing/protocol internals private); core `package.json` exports `.` only
- [x] **R3.18** `P0` Testnet run of `protocols/x402-payment.ts` through `pennyFetch`: a real x402 payment from the smart account via the device key, settled by the merchants' facilitator · Req: PAY6 · Needs: R3.13, R4.12 · Done when: tx hash recorded; found while building R3.13 (the builder needs RPC simulation, so unit tests fake it) · Evidence: `scripts/spike/09-pennyfetch.ts`: `createPenny(...).fetch` paid the real article route, `899d8dd6b227745443eda02219d9a25b85f080f179ae7290c366517956dcb80e` (core key store, decide → ask, sign once, receipt `settled` with the tx hash); device rule added by the passkey `c97a29f3…3c54` (spike notes, R3.18)

---

## 8. Phase 4: Setup and demo merchants (Dec 24)

- [x] **R4.01** `P0` `scripts/setup.ts` from an empty testnet: keys, friendbot, USDC trustlines, faucet funding, shared-contract checks, TTL extension, writes `.env` · Req: M6 · Needs: R2.10, R3.03 · Done when: works twice in a row with fresh keys · Evidence: two `--fresh` runs on testnet, each friendbot-funding 5 new accounts, adding 4 USDC trustlines and buying 20 USDC for the faucet on the DEX (run 1 trustline `a7c18f67…ff73`, USDC `d3706f0f…cfc5`; run 2 trustline `ad53d462…387e`, USDC `dac86b56…5033`); a rerun on the same file changed nothing; the written file parses with the merchants schema; `scripts/lib/env-file.test.ts` (5 tests)
- [x] **R4.02** `P0` Merchants server skeleton (Hono, `env.ts` zod) on :8787 · Needs: R1.05 · Done when: boots with `.env`; refuses to boot with a bad one · Evidence: Penny-merchants `053db9f` (PennyWallet/Penny-merchants#1): `env.test.ts`; booted with throwaway test keys → `GET /ping` 200; booted without `.env` → exit 1 listing 17 keys. Core portability fix found here: Penny-core `fa237ec` (PennyWallet/Penny-core#9)
- [x] **R4.03** `P0` `GET /article/:slug`: x402, 0.05 USDC · Req: M1 · Needs: R4.02, R4.12 · Done when: Penny pays it on testnet (tx hash) · Evidence: `apps/merchants/src/routes/article.ts` + `article.test.ts` (6 tests: 402 names our USDC contract ID, 0.05 USDC and the article merchant; 404 with no paywall for unknown or path-like slugs and non-GET; escaped rendering); testnet payment of the real route from the smart account via the device key `2f7afe54…176b` (spike notes, R4.03). The payer side was the kit + official x402 client; paying through `pennyFetch` is R3.18
- [ ] **R4.04** `P1` `GET /ai/answer`: MPP charge, 0.02 USDC, canned answers labeled · Req: M2 · Needs: R4.02, R3.06 · Done when: Penny pays it on testnet (tx hash) · Moved P0→P1 at G1 (D22, user)
- [x] **R4.05** `P0` `GET /files/:id`: x402, 0.25 USDC · Req: M3 · Done when: always triggers the approval sheet · Evidence: `apps/merchants/src/routes/files.ts` + `files.test.ts` (4 tests, incl. price 0.25 > core `DEFAULT_SETTINGS.autoPayLimit` 0.10, so `decide()` returns `ask` per core test "10 asks over_autopay"; the sheet itself is PWA work, Phase 5); testnet payment of the real route `9b0a87c3…74fa` (spike notes, R4.05)
- [x] **R4.06** `P0` `POST /faucet`: 2 USDC, 1 claim / 10 min / wallet, clear "empty" error · Req: M5, W4 · Done when: rate limit tested · Evidence: `apps/merchants/src/routes/faucet.ts` + `faucet.test.ts` (8 tests: 429 at 10 min − 1 ms, allowed at exactly 10 min; per wallet; 3 concurrent claims pay once; empty → 503 `faucet_empty` with the faucet address and the claim kept free; failed send frees the claim; C-addresses only; CORS PWA only); testnet claim `1344c6a1…639a` then 429 (spike notes, R4.06)
- [x] **R4.07** `P0` `POST /relay`: proxy to OZ Relayer; API key never leaves the server · Done when: `grep` of the web build shows no key; deploy through it works · Blocked: needs an OZ Channels API key and the hosted testnet endpoint (path, auth header, body wrapping). The docs don't state them (spike notes, R4.07, 2026-12-21), and the kit posts bare `{func, auth}`/`{xdr}`. Unblocked by R2.12 (the user obtains a key and the endpoint) · **Superseded design (D24):** our own fee sponsor instead of an OZ proxy. Evidence: `scripts/spike/10-relay.ts` deployed a passkey wallet through `/relay` (`eb2046f1…907a`) and added a rule (`73f7bd08…e5ae`); `relay.test.ts` (allowlist, `{xdr}` refused, rate limit, serialized, CORS); a web build with fake secrets contains none (R5.01). The sponsor key lives only in merchants
- [x] **R4.08** `P0` `GET /health`: RPC, facilitator, relayer, faucet balance, merchant trustlines · Req: M7 · Done when: each check can fail independently with a named reason · Evidence: `apps/merchants/src/routes/health.ts` + `health.test.ts` (10 tests: each of rpc, facilitator missing / low XLM, faucet empty / no trustline, merchant trustline fails alone with its reason while the rest stay ok; hung → `timeout`, throwing → `unreachable`; no secrets in the body); testnet run with the trustline check failing on purpose (spike notes, R4.08). The relayer check reports `skipped` until R4.07
- [~] **R4.09** `P0` `GET /`: index with links, payment links and QR codes · Done when: all links work from a phone on the same network · Progress: index page with every route, price and a Pay with Penny link (built from the request origin, so LAN addresses work), and our own 402 page for browsers without Penny (Penny-merchants PR #8; checked in the in-app browser). Left: QR codes (`qrcode` is not on the merchants allowlist: needs the user's OK) and the phone check, which needs the PWA served where a phone can use passkeys (HTTPS, not a LAN `http://` address)
- [x] **R4.10** `P0` `scripts/demo.ts` + `pnpm demo`: health check, then merchants + web, extension build · Needs: R4.08 · Done when: one command starts everything and prints the URLs · Evidence: `scripts/demo.ts` + `scripts/lib/health-report.test.ts`; run against a fresh `setup --out` env on testnet: merchants up, health printed (rpc, facilitator, faucet, trustlines ok; relayer skipped), PWA up on :5173, URLs printed, Ctrl+C stopped both. The extension build step runs and reports its failure: the extension entrypoints are still Phase 6 stubs
- [x] **R4.12** `P0` **In-process x402 facilitator** (`apps/merchants/src/facilitator.ts`, D23): official `x402Facilitator` + `@x402/stellar` scheme, `FACILITATOR_SECRET` fee key (setup funds it), `FACILITATOR_MAX_FEE_STROOPS` (default 5,000,000), and a filter that drops only `spending_limit_enforced` events from `SPENDING_LIMIT_POLICY` before the stock check · Req: M1, M3 · Needs: R4.02, R4.01 · Done when: unit test with a recorded simulation shows the policy event passes and any other extra event still fails; a test fails if the library's private method disappears; a smart-account payment settles on testnet (tx hash) · Evidence: `apps/merchants/src/facilitator.ts` + `facilitator.test.ts` (8 tests on the recorded simulation: our policy event passes; the stock check alone refuses it; the same event from another contract, a second transfer, a wrong amount or recipient still fail; building throws if the wrapped method disappears); testnet settle `c9f3df5d…e868` (spike notes, R4.12)
- [ ] **R4.13** `P0` Correct `Constraints.md` §1.1: "Only `pnpm setup` writes it" → `pnpm run setup` (plain `pnpm setup` is pnpm's built-in) · Needs: the user's OK (protected file) · Done when: the line is fixed
- [ ] **R4.11** `P1` `GET /drain`: repeating 0.09 USDC demo · Req: M4 · Done when: budget and rate limit visibly stop it

---

## 9. Phase 5: PWA (Dec 24–25)

- [x] **R5.01** `P0` App shell: routing, `TestnetBanner`, browser `platform.ts`, TanStack Query · Needs: R3.17 · Done when: all routes render · Evidence: Penny-web `web/shell` + Penny-core `ui/testnet-banner`; in-app browser: all 7 routes and the 404 render, nav works without reload; `public-env.test.ts` + a production build with fake secrets in the env contains none (T21). `penny.ts` moves to R5.03 (needs the passkey)
- [~] **R5.02** `P0` `packages/ui`: `ApprovalSheet`, `CapMeter`, `ReceiptRow`, `PairingCode`, `Money` · Done when: used by the PWA; no imports of core runtime code · Progress: `Money`, `CapMeter` (`spentPerMille` tested), `ReceiptRow`, `TestnetBanner` done and used by the PWA, types-only core import (T22); `ApprovalSheet` done (focus on open, Tab kept inside, Escape cancels, merchant text quoted as the site's words, button named with amount and site); `PairingCode` (R5.07) left
- [~] **R5.03** `P0` `/onboard`: create and connect with a passkey; backup-passkey warning · Req: W1, W2, W5 · Done when: new wallet on testnet (tx hash); reconnect works in another browser profile · Progress: core `createPasskeyWallet` + `/onboard` (create, connect on this browser, backup-passkey warning, five error messages); testnet deploy through the demo's `/relay` `e2b4a0e2…6861` and reconnect (spike notes, R5.03). Left: a real-passkey deploy in a browser (needs the user at the prompt) and reconnect in another profile (R5.14)
- [x] **R5.04** `P0` Web device key at onboarding with a 5 USDC/day cap · Req: L1 · Needs: R5.03 · Done when: rule visible on-chain · Evidence: core `addDevice` (rule `dev:<surface>-<6 hex>`, verified on-chain with the pairing check; 16 tests in `passkey-wallet.test.ts`) and `/onboard` step 2; testnet rule `dev:web-31bff1` `dd521ad054a5f7afa7791713f1e29b422a285ac775a6dd365c8248aa5b8309e1`, policy reads 5 USDC / 17280 ledgers (spike notes, R5.04). The browser step shares R5.03's real-passkey check
- [x] **R5.05** `P0` `/` home: balance, address + QR, cap meter ("estimated" label when needed), recent payments, "Get test funds" · Req: W3, W4, L3 · Done when: balance updates after a faucet claim · Evidence: in-app browser on the R5.04 testnet wallet `CBEF2WCL…VYES`: balance 0.00 → 2.00 USDC after "Get test funds" (`23e1959b899c6805a43f455c34e65072e4bf8d34cdb37e5d8927d950b18741fa`), second claim shows the rate-limit message; cap meter 0.00 of 5.00 read from the policy on-chain (not estimated); QR + copy + explorer link. Core `rpcChainIo` (5 tests), web `faucet.test.ts`, `time.test.ts`
- [~] **R5.06** `P0` PWA approver + `/pay?url=` payment links · Req: PAY4, PAY10 · Needs: R5.02 · Done when: the article and AI endpoint can be paid from a link, on desktop and phone · Progress: desktop done in the in-app browser: `/pay?url=` paid the article (`93c150c465560bd6fe87eec7441dbaa17344e7e7827fb186410054c83b895e72`, shown in a sandboxed iframe) and the file (`90069eb3124a763c717efbe1602a81419646f5a4ab40c4c4fcd2e9b0b60fb5b9`, offered as a download) from a device key generated in the PWA's IndexedDB (rule `dev:r506` added by spike 12, `e2f709701e3f9cb8da13b715c42b77ec0a77b92303c0445b0a8cd25270db69ff`); cancel and muted-site shown as status; home then read 0.40 of 1.00 on-chain. Merchants paid routes now allow CORS from the PWA origin only. Left: phone check (needs R4.09's HTTPS/phone path); the AI endpoint is MPP, P1 since D22
- [ ] **R5.07** `P0` `/approve`: pairing page (shows label, surface, cap, matching code) · Req: L2 · Needs: R3.16 · Done when: a test device pairs and verifies on-chain
- [x] **R5.08** `P0` `/devices`: list and revoke · Req: L4 · Done when: revoked key's next payment fails on-chain (tx hash) · Evidence: core `createPasskeyWallet().revokeDevice()` (one admin signature, confirms the rule is gone on-chain, marks the device revoked, deletes its key; 4 new tests) removed the browser key's rule `dev:r506` on testnet with the spike passkey (`scripts/spike/13-revoke.ts`): `f28a735881c90667cb80da0fe2ca07eca9aa5fd19c59130f074ff15fef657dea`. That key's next payment from `/pay` was refused by the chain (`Error(Auth, InvalidAction)` in simulation, so no transaction can even be built) and the balance stayed 11.07. `/devices` lists devices with on-chain usage and a confirm-then-revoke button; its real-passkey prompt was not clicked by the agent
- [x] **R5.09** `P0` `/history`: receipts with status and explorer links; "Clear history" · Req: H1, H2, H3 · Done when: shows `settled`, `failed` and `paid_not_delivered` correctly · Evidence: in-app browser: `/history` showed the four settled payments with explorer links and protocol, plus `paid_not_delivered` ("Paid, not delivered", with link) and `failed` ("Failed", no link) from two test receipts; "Clear history" asks to confirm, then empties the list (in-flight receipts are kept by the store, E18)
- [x] **R5.10** `P0` `/settings`: auto-pay limit, default site budget · Req: L6, L7 · Done when: changes affect `decide()` immediately · Evidence: in-app browser: site budget set to 0.30 (below the 0.40 already paid to localhost today) → the next `/pay` was refused "Limit reached" with no approval sheet; an auto-pay limit above the daily cap is refused with a message; `lib/settings-form.test.ts` (5 tests: base units, 0 = always ask, cap `==` and `+1`, junk, very large). The site budget is also written to this browser's device record, which `decide()` reads. Trusted/muted sites can be forgotten/unmuted
- [ ] **R5.11** `P0` Installable PWA and mobile layout · Done when: installs on a phone; approval sheet usable at 375 px wide
- [ ] **R5.12** `P0` Accessibility pass on the approval sheet (keyboard, labels, focus) · Done when: full approve/cancel by keyboard only
- [ ] **R5.13** `P0` Manual run of F1, F3 (via `/pay`), F5 in the PWA · Done when: tx hashes recorded for the README
- [ ] **R5.14** `P0` Reconnect a wallet from another browser profile: find the contract for a passkey without the kit's default indexer (not a configured endpoint): add `INDEXER_URL` to config, or recover it on-chain · Req: W2 · Needs: R5.03 · Done when: a wallet made in one profile connects in a fresh profile
- [~] **R5.15** `P0` Premium visual design and motion pass (user request, 2026-12-21): design system and app shell (`docs/design.md`, tokens, `packages/ui`), PWA screens, demo merchant pages; no new dependencies, no remote fonts or assets, reduced-motion respected · Done when: every PWA screen and merchant page follows `docs/design.md`; checked at desktop and 375 px; typecheck, lint, tests pass · Progress: demo merchants redesigned as a printed broadsheet with two shop identities ("Small Change" articles, "Countinghouse" files), CSS-only motion, no scripts, no remote assets; checked at desktop and 375 px. PWA design system and shell done (`docs/design.md`, "ledger paper"); screens being restyled

---

## 10. Phase 6: Extension (Dec 26)

- [ ] **R6.01** `P0` WXT scaffold; manifest with minimal permissions, `externally_connectable` (PWA origin), fixed `key`, `incognito: not_allowed` · Req: S5 · Done when: loads unpacked; permissions reviewed against `Constraints.md` §1.3
- [ ] **R6.02** `P0` Background worker: core init, store, reconcile in-flight receipts on startup · Req: B8 · Needs: R3.12 · Done when: killing the worker mid-payment leaves no stuck `pending`
- [ ] **R6.03** `P0` Pairing from the extension (code → PWA `/approve` → callback → on-chain verify) · Req: L2 · Needs: R5.07 · Done when: F2 works
- [ ] **R6.04** `P0` 402 detection on `main_frame` **GET** + background re-fetch; clear message for non-GET 402s · Req: S2, PAY1 · Done when: GET 402s handled; a POST 402 shows the message
- [ ] **R6.05** `P0` Approval window: one per origin, trust checkbox, mute after 3 rejections · Req: S3, PAY4 · Done when: spam test opens only one window
- [ ] **R6.06** `P0` Single-use DNR header rule + reload; viewer fallback if R2.09 required it · Req: PAY8 · Done when: F3 and F4 work in the extension
- [ ] **R6.07** `P0` Popup: balance, cap, recent payments, trust toggle, open Penny · Req: S2 · Done when: reflects a payment within 2 s
- [ ] **R6.08** `P0` Manual run of F2–F6 in the extension · Done when: tx hashes recorded
- [ ] **R6.09** `P1` Bundle guard: the built extension and PWA contain no `viem` code pulled in through the MPP client (X2); if they do, import only `@stellar/mpp/charge/client` paths or lazy-load MPP · Needs: R3.06, R6.01 · Done when: a bundle analysis (or grep of `.output/` and `dist/`) shows no `viem` modules, recorded here
- [ ] **R6.09** `P1` Badge for paid items the extension can't pay · Req: S4 · Done when: a page with a paid image shows the badge

---

## 11. Phase 7: Proof and hardening (Dec 27)

- [ ] **R7.01** `P0` Revoke end to end (F7) across PWA and extension · Req: L4 · Done when: extension shows "disconnected" after a failing tx
- [x] **R7.02** `P0` `scripts/integration.ts` + `pnpm test:integration`: create, add device, x402, over-cap fails, revoked fails; prints hashes · Done when: runs green twice on testnet · Evidence: green twice on testnet against `pnpm demo` (2026-12-21). Run 1: wallet `CBLXCZTA…ZOUM` deploy `4e12e318e801913755f84b79905b42f686a3f7063c54c386c9eaece266e322a1`, rule `be7dbd13…195b`, faucet `81bc18f9…09bc`, article `d62304fe09b7c351f44aebb50e8284118332768ec5ccda655439962eb0a071c0`, over-cap refused by the chain (`Error(Auth, InvalidAction)`, client fooled on purpose), revoke `6c9ce087…49bd8`, revoked key refused by the chain. Run 2: wallet `CCTIIGLK…UXY7` deploy `3020b00d…a378`, rule `15f6bc44…e36e`, faucet `f95dee0b…e544`, article `3b0a286569aa63f9895aea2c8ec7ac1946263b7521fe061f3c0e4cfbbaf31ad2`, over-cap and revoked refused by the chain, revoke `0b740840…d7dd9`. Balance moved 0.00 on both refusals. MPP not included (P1, D22)
- [ ] **R7.03** `P0` Fresh-testnet rehearsal: delete `.env`, run `pnpm run setup` with new keys, run the integration script · Req: M6, D17 · Done when: passes without manual fixes (except a documented USDC funding step, if any)
- [ ] **R7.04** `P0` Performance check: auto-pay round trip < 5 s, approval sheet < 500 ms · Done when: measured numbers recorded
- [ ] **R7.05** `P0` Security pass: every `Constraints.md` check, `ARCHITECTURE.md` §11 table, secrets scan, dependency list vs allowlist · Done when: findings fixed or logged as tasks

---

## 12. Phase 8: P1 extras (Dec 27, only after P0 in that area is done)

Order: R8.01 if **G2** passes, otherwise R8.02 first.

- [ ] **R8.01** `P1` Rust site-budget policy (`contracts/site-budget`): contract, unit tests, fuzzing, deployed by `setup`, installed on device rules, integration step showing an on-chain site-budget failure · Req: L8, D18 · Needs: G2 · Done when: failing tx hash recorded
- [ ] **R8.02** `P1` CLI `stellar-pay`: `login [--print]`, `pay`, `balance`, `limits`, `history`; loopback pairing; 1 USDC/day · Req: S6 · Done when: F8 works (tx hash)
- [ ] **R8.03** `P1` Backup passkey · Req: W6 · Done when: second passkey can revoke a device
- [ ] **R8.04** `P1` Change a device's cap · Req: L5 · Done when: new cap enforced on-chain
- [ ] **R8.05** `P1` Trusted-sites list in settings · Req: H4 · Done when: removing trust makes the next payment ask
- [ ] **R8.07** `P1` **MPP charge on the smart account:** when `@stellar/mpp` releases with an SDK 17 peer range and C-address payer support (stellar/stellar-mpp-sdk#90), rerun `scripts/spike/05-mpp.ts`; if a charge settles, unblock R3.06, R4.04, R6.09 · Req: PAY1, M2 · Done when: settled MPP tx hash from the smart account, or still blocked with the release checked
- [ ] **R8.06** `P1` Optional demo video (2–3 min) · Done when: linked in README

*(R4.11 and R6.09 are also P1.)*

---

## 13. Phase 9: Submission readiness (Dec 28–29)

- [ ] **R9.01** `P0` `README.md`: what it is and who it's for; screenshots/GIF; **How to run** (one-command demo); what's mocked; which limits are on-chain vs client-side; testnet-only and unaudited; "payments on Stellar are public"; contract IDs and tx hashes; links to `ROADMAP.md` and the roadmap rule · Done when: a reader can run it without asking anything
- [ ] **R9.02** `P0` Docs sync: every `[VERIFY]` answered; `Decision.md` statuses current; `FLOW.md` matches the code; `project_structure.md` matches the tree; this roadmap's counts correct; no `notImplemented` / `NOT_IMPLEMENTED` left in the code · Done when: checklist in the update log
- [ ] **R9.03** `P0` Fresh-clone test on a clean machine or new user account, following only the README · Done when: F1–F7 complete; time noted
- [ ] **R9.04** `P0` **Gate G3** code freeze at Dec 28 18:00 UTC+1 · Done when: only fixes/docs merged after
- [ ] **R9.05** `P0` **(User decides)** Repo public on GitHub with a license · Done when: public URL works logged out
- [ ] **R9.06** `P0` Tag `v0.1.0-hackathon` · Done when: tag pushed
- [ ] **R9.07** `P0` **(User)** Submit on DoraHacks: repo link, description, contract IDs, tx hashes, optional video · Done when: submission visible before Dec 29 21:00 UTC+1 · **Agents prepare the text; the user submits.**
- [ ] **R9.08** `P0` **Gate G4** confirmed: submission page checked after submitting · Done when: G4 row in §3 marked ✅
- [ ] **R9.09** `P1` Short post-submission note in README: known issues and next steps

---

## 14. Phase 10: After the hackathon (P2, not part of readiness)

- [ ] **R10.01** `P2` SDK `payFetch()` and `window.stellarPay` provider (S7)
- [ ] **R10.02** `P2` MPP sessions: pay-per-token streaming (PAY12)
- [ ] **R10.03** `P2` Paying subresources and non-GET requests in the extension
- [ ] **R10.04** `P2` Independent security audit before any mainnet use
- [ ] **R10.05** `P2` Mainnet configuration and asset allowlist (USDC, EURC, USDT0, PYUSD)
- [ ] **R10.06** `P2` Cash in/out through anchors (SEP-24)
- [ ] **R10.07** `P2` End-to-end-encrypted sync of history and site rules
- [ ] **R10.08** `P2` Chrome Web Store listing
- [ ] **R10.09** `P2` Merchant directory and seller quickstart
- [ ] **R10.10** `P2` Spending summary by site and day (H5); manual send (W7)

---

## 15. Update log (append-only, newest first)

| Date | Who | Tasks | Summary |
|---|---|---|---|
| 2026-12-21 | Claude (as Teescom) | R5.15 (in progress) | Demo merchant pages redesigned (index, 402 page, article; `theme.ts`, `content/catalogue.ts`); merchants tests unchanged and passing |
| 2026-12-21 | Claude (as Teescom) | R7.02 (done) | `pnpm test:integration`: wallet, device, faucet, x402 payment, over-cap and revoked payments refused by the chain (client checks bypassed on purpose); green twice on testnet. Core `createPasskeyKit` takes a test authenticator for Node; `scripts/lib/soft-passkey.ts` |
| 2026-12-21 | Claude (as Teescom) | R5.08, R5.09, R5.10 (done), R5.15 (new, in progress) | Devices with revoke (core `revokeDevice`; revoked `dev:r506` on testnet `f28a7358…7dea`, its next payment refused by the chain), History with all statuses and Clear history, Settings for auto-pay and site budget (applies to the next payment). New R5.15 for the user's premium design pass |
| 2026-12-21 | Claude (as Teescom) | R5.06 (in progress), R5.02 (in progress) | `/pay?url=` with `ApprovalSheet`: paid the article (`93c150c4…5e72`) and the file (`90069eb3…b5b9`) in the in-app browser with a device key generated in IndexedDB; one payment per visit even when React re-runs effects; merchants paid routes get PWA-only CORS; spike 12 adds a rule for an outside key. Phone check left |
| 2026-12-21 | Claude (as Teescom) | R5.05 (done), R5.02 (in progress) | Home: balance, QR address, on-chain cap meter, recent payments, "Get test funds"; core `rpcChainIo` (RPC-only balance, policy reads, receipt lookup); ui `Money`/`CapMeter`/`ReceiptRow` take formatted amounts (T22). Browser check: balance 0 → 2 USDC after a faucet claim (`23e1959b…41fa`) |
| 2026-12-21 | Claude (as Teescom) | R5.04 (done) | Web device key at onboarding: core `addDevice` adds `dev:web-…` (USDC only, Ed25519 key from the key store, 5 USDC/day) through `/relay`, re-checks it on-chain with the pairing check, removes the key on any failure; `/onboard` step 2. Testnet rule `dd521ad0…09e1`, policy 5 USDC / 17280 ledgers |
| 2026-12-21 | Claude (as Teescom) | R5.03 (in progress), R5.14 (new) | Passkey onboarding: core `createPasskeyWallet` (kit on RPC + `/relay` only), `/onboard` with create, connect, backup warning and the five error messages. Testnet deploy through the demo's `/relay` (`e2b4a0e2…6861`) and reconnect; a real-passkey deploy needs the user at the browser prompt. New R5.14: cross-profile reconnect |
| 2026-12-21 | Claude (as Teescom) | R4.07, R2.12 (done, D24) | `/relay` is our own fee sponsor (like D23): account-WASM deploys and calls only, `{xdr}` refused, 2 XLM ceiling, 20/min, PWA-only CORS. On testnet a kit with only `relayerUrl` deployed a passkey wallet (`eb2046f1…907a`) and added a rule (`73f7bd08…e5ae`). Setup writes and funds `RELAY_SPONSOR_SECRET`; `/health` checks it. Unblocks R5.03 |
| 2026-12-21 | Claude (as Teescom) | R5.01 (done) | PWA shell: path router (no dependency), TestnetBanner, browser Platform, TanStack Query, public-config allowlist injected by Vite (T21); every route renders; a build with fake secrets in the env bundles none |
| 2026-12-21 | Claude (as Teescom) | R3.18 (done), R4.07 (blocked) | Penny's own pipeline paid the real article route on testnet (`899d8dd6…b80e`; core key store, decide, sign once, settled receipt); Phase 3 complete. `/relay` blocked: no key, and the hosted Channels endpoint is undocumented (spike notes) |
| 2026-12-21 | Claude (as Teescom) | R4.10 (done) | `pnpm demo`: merchants, health report, extension build (reports the stub's failure), PWA, URLs, clean Ctrl+C; run against a fresh setup env; `zod` added to `@penny/scripts` (allowlisted everywhere) |
| 2026-12-21 | Claude (as Teescom) | R4.09 (in progress) | Demo index page (links, Pay with Penny links from the request origin) and our own 402 page in place of the library's developer notice; QR codes wait on the user (dependency); Penny-merchants PR #8 |
| 2026-12-21 | Claude (as Teescom) | R4.08 (done) | `GET /health`: rpc, facilitator, faucet, merchant trustlines, relayer (skipped until R4.07); each fails alone with a named reason; testnet run; Penny-merchants PR #7 |
| 2026-12-21 | Claude (as Teescom) | R4.06 (done) | `POST /faucet`: 2 USDC to a C-address, 1 claim / 10 min / wallet, clear empty error, PWA-only CORS; testnet claim `1344c6a1…639a` then 429; Penny-merchants PR #6 |
| 2026-12-21 | Claude (as Teescom) | R4.05 (done) | `GET /files/:id` (x402, 0.25 USDC, above auto-pay so Penny always asks; allowlisted types as attachments) and a shared `paywall.ts`; paid on testnet `9b0a87c3…74fa`; Penny-merchants PR #5 |
| 2026-12-21 | Claude (as Teescom) | R4.03 (done) | `GET /article/:slug` (x402, 0.05 USDC by USDC contract ID, 404 before the paywall, escaped HTML) mounted in the merchants app; paid on testnet `2f7afe54…176b`; Penny-merchants PR #4 |
| 2026-12-21 | Claude (as Teescom) | R4.12 (done), R2.13 (done) | In-process x402 facilitator (official scheme, 5M-stroop ceiling, policy-event tolerance) settled a smart-account payment on testnet, `c9f3df5d…e868`; recorded simulation fixture and 8 tests; Penny-merchants PR #3 |
| 2026-12-21 | Claude (as Teescom) | R4.01 (done), R4.13 (new) | `pnpm run setup` builds `.env` from an empty testnet (keys, friendbot, trustlines, DEX USDC for the faucet, shared-contract checks); ran twice with fresh keys. `scripts/` is now the package `@penny/scripts` (T20, allowlist row approved by the user). Docs now say `pnpm run setup`, since `pnpm setup` is pnpm's built-in. Merchants: `RELAYER_API_KEY` optional (Penny-merchants PR #2) |
| 2026-12-21 | Claude (as Teescom) | R4.02 (done) | Merchants zod env (core public schema + server secrets) and Hono skeleton that refuses a bad env; core key store made to compile under Node; Penny-merchants PR #1, Penny-core PR #9 |
| 2026-12-21 | Claude (as Teescom) | R3.17 (done) | `createPenny(platform, config, chainIo)` and the public API (internals private); Phase 3 is built and unit-tested, with only the R3.18 testnet run left; core: 174 tests; Penny-core PR #8 |
| 2026-12-21 | Claude (as Teescom) | R3.13 (done), R3.18 (new) | Payment pipeline: sign once with payload persisted before send, retry resends the stored payload, price change re-asked with `price_changed`, unknown on lost response; x402 builder on the official client; new R3.18 for its testnet run; core: 168 tests; Penny-core PR #7 |
| 2026-12-21 | Claude (as Teescom) | R3.16 (done) | Pairing code, fragment-only approve URL, on-chain verification of the callback (exact key, USDC target, spending-limit policy); core: 153 tests; Penny-core PR #6 |
| 2026-12-21 | Claude (as Teescom) | R3.15, R3.09 (done) | Cap usage from the policy's rolling history (B9 estimate fallback), wallet reader with 15 s cache and D9 issuer check, decision context; read-only testnet check of the spike wallet; core: 140 tests; Penny-core PR #5 |
| 2026-12-21 | Claude (as Teescom) | R3.14, R3.11 (done) | Dexie store and non-extractable key store; device signer with a per-request signing session for the x402 hook; expiry from the slowest recent ledger interval; ARCHITECTURE §6.5 updated; core: 124 tests; Penny-core PR #4 |
| 2026-12-21 | Claude (as Teescom) | R3.03, R3.10, R3.12, R1.06 (done) | Config schema (public keys only, checked against `.env.example`), payment queue with admission re-check, receipt state machine and startup reconciliation; core: 98 tests; Penny-core PR #3 |
| 2026-12-21 | Claude (as Teescom) | R3.04, R3.05, R3.07 (done) | x402 adapter on `@x402/core`, request validation, recorded testnet fixtures in core; `SignedPayment.retryHeaders` added (ARCHITECTURE §7.1); core: 77 tests; Penny-core PR #2 |
| 2026-12-21 | Claude (as Teescom) | R3.01, R3.02, R3.08 (done) | `decide()` implemented per §6.3 with rule, boundary, precedence and purity tests; money and error-mapping tests (core: 53 tests); Penny-core PR #1 |
| 2026-12-21 | Claude (as Teescom) | R2.13 (in progress); R4.12 (new); R4.03 (needs) | User chose our own x402 facilitator inside `apps/merchants` (D23); ARCHITECTURE, ESSENTIALS, FLOW, `.env.example` and project_structure updated; build is R4.12 |
| 2026-12-21 | Claude (as Teescom) | R1.14 (new, done) | PR #1 CI failed at gitleaks on three false positives (public contract ID and tx hash); user approved ignoring exactly those fingerprints in `.gitleaksignore` (X3); local scan of all 5 repos clean |
| 2026-12-21 | Claude (as Teescom) | R2.11 (done, G1 passed); R2.06 (cut); R3.06, R4.04, R6.09 (P0→P1); R8.07 (new); R7.02 (scope) | User chose "MPP to P1, x402 only" at G1 (D22): main path confirmed for x402; PRD, ARCHITECTURE, ESSENTIALS and spike notes updated; facilitator choice still open (R2.13) |
| 2026-12-21 | Claude (as Teescom) | R2.01–R2.05, R2.07, R2.08, R2.10 (done); R2.06 (blocked); R2.11 (in progress); R2.12, R2.13 (new) | Day 1 testnet spike: smart account + device rule; x402 settles from the C-address with the device key (needs a higher facilitator fee ceiling and the policy event allowed); over-cap fails on-chain; WebCrypto non-extractable key signs; MPP 0.7.1 crashes on SDK 17.4; fixtures and spike notes recorded; G1 waits on the user |
| 2026-12-21 | Claude (as Teescom) | R1.13 (done) | CI green in the PennyWallet org (run 50799974050); gitleaks CLI scanned all 5 repos, no leaks |
| 2026-12-21 | Claude (as Teescom) | R1.13, R1.07 | Replaced gitleaks-action (needs an org license) with the pinned, checksum-verified gitleaks CLI, scanning hub + all submodules (Decision X1, user-approved) |
| 2026-12-21 | Claude (as Teescom) | R1.13 (back to in progress) | CI on PennyWallet/Penny fails only at gitleaks (org repos need a gitleaks-action license); fresh clone passes locally; waiting on the user |
| 2026-12-21 | Claude (as Teescom) | R1.13 (done) | Moved all five repos into the PennyWallet org and renamed them (Penny, Penny-core, Penny-web, Penny-extension, Penny-merchants); org profile repo; submodule URLs and docs updated (D21) |
| 2026-12-21 | Claude (as Teescom) | R1.11 (done); R2.06 (note); R6.09 (new) | User chose to test MPP in the spike: installed `@stellar/mpp` 0.7.1 + `mppx` 0.6.31 under exception X2 (SDK stays 17.4.0; viem transitive only); entry points load and client types compile offline; testnet proof is R2.06; added a bundle guard against viem |
| 2026-12-21 | Claude (as Teescom) | R1.07, R1.08 (progress) | CI green on `main` (run 50794261605); noted what R1.07 and R1.08 still need to prove |
| 2026-12-21 | Claude (as Teescom) | R1.02, R1.07, R1.12 | First CI run was rejected (YAML syntax error from the scaffold); fixed it, pinned `packageManager pnpm@11.17.0`, raised Node to 22.13 (pnpm 11 needs it); fresh `git clone --recurse-submodules` of Teescom/Penny installs and passes typecheck, lint and test |
| 2026-12-21 | Claude (as Teescom) | R0.10, R1.12 (done) | Split into 5 public Teescom repos (hub + 4 submodules, D20); component READMEs, pointers and task-ID hooks; CI checks out submodules (exception X1); docs updated for the multi-repo layout |
| 2026-12-21 | Claude (as Teescom) | R1.01, R1.08 (evidence) | Recorded first commit hash `10a2271`; verified the pre-commit hook rejects a commit without a roadmap update |
| 2026-12-21 | Claude (as Teescom) | R1.01–R1.04 (done); R1.05, R1.07, R1.08, R1.09 (in progress); R1.11 (new, blocked) | git init with Teescom identity; installed deps (single SDK 17.4.0); typecheck, lint and tests pass (62 todo); lint bans verified; core test stubs became it.todo plans; MPP SDK conflict found and logged; Decision T18 |
| 2026-12-21 | Claude | R1.10 (done); R1.02–R1.08, R3.01, R3.02 (in progress) | Scaffolded the repo per project_structure.md: 118 files, all folders, root configs, stubs naming their tasks, real data models; README stub with the roadmap rule |
| 2026-12-21 | Claude (planning) | R0.01–R0.07 | Created ROADMAP.md with all remaining work; added the roadmap rule to every instruction and design doc |
