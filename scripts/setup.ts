/**
 * Builds everything from an EMPTY testnet: keys, friendbot, USDC trustlines, faucet funding, shared-contract checks, TTL extension, writes .env, enables .githooks.
 *
 * Roadmap: R4.01 · Req: M6 · Design: ARCHITECTURE.md §5.5
 * Status: scaffold stub. Implement per ROADMAP.md, then update ROADMAP.md.
 */

export {};
// Steps (each must be idempotent):
// 1. Validate Node version and pnpm.
// 2. Generate testnet keys (faucet, merchants, relayer source) if missing; friendbot-fund them.
// 3. Create USDC trustlines for every G-address that receives USDC.
// 4. Fund the faucet with testnet USDC (document any manual step).
// 5. Check shared contract IDs exist on-chain (verifiers, spending-limit policy, account WASM).
// 6. (P1) Deploy contracts/site-budget; extend TTLs.
// 7. Write .env (never print secrets).
// 8. git config core.hooksPath .githooks
