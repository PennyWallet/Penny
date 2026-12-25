# site-budget: planned, not built

This folder is a placeholder with no contract code. `pnpm run setup` deploys nothing from it, and nothing in Penny uses it.

The plan is a policy that limits how much a device can pay one site per day, enforced on-chain ([ROADMAP R8.01](../../ROADMAP.md), [Decision D18](../../Decision.md)). Today that limit (1 USDC a day per site) is a check in Penny's client. The daily limit per device is already on-chain, through OpenZeppelin's deployed policy.
