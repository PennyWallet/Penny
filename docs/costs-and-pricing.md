# Costs, pricing and what stands between Penny and real money

Written 2026-12-24. The **measured** numbers come from Stellar testnet. Everything marked **assumption** is a guess to be tested, and nobody has paid for Penny yet.

## What a payment costs to settle
Fees moved a lot between our measurements, so both are here. We haven't found out why they fell; plan for the higher ones.

| Step | 21–22 Dec 2026 | 24 Dec 2026 | In dollars at $0.25 / XLM |
|---|---|---|---|
| Create a wallet | 0.0875 XLM | 0.0113 XLM | $0.003 to $0.022 |
| Add a device | 0.306 XLM | 0.017 to 0.036 XLM | $0.004 to $0.077 |
| First payment from a device | 0.379 XLM | 0.0405 XLM | $0.010 to $0.095 |
| **Every later payment** | **0.0349 XLM** | **0.0048 XLM** | **$0.0012 to $0.0087** |

A terminal with approved sellers is cheaper to serve (measured 27–28 Dec): 0.0015 to 0.0017 XLM a payment, the first one included. Adding it costs about 0.4 XLM on the live site, because its storage rent is paid 90 days ahead ([D48](../Decision.md)).

The XLM price is an example, not a quote; at $0.50 double the dollars. Mainnet has its own fee settings, so everything must be measured again there.

**What this means**
- "No fees" means *someone else* pays: today that's our demo server, in test money. With real money it's a cost per payment, and it can change several times over without warning.
- The fee doesn't depend on the price of the item. A $0.05 article loses 2% to 17% of its price to fees; a $0.01 sale loses 12% to 87%.
- **Smallest sensible price:** to keep fees under 10% of the sale, charge at least 10 × the fee: **$0.012 to $0.09** at $0.25 per XLM. Setting prices at 10 cents or more is safe at both measurements.
- True sub-cent payments need many calls settled together (MPP sessions, R10.02). One on-chain transfer per call will not get there.
- A new wallet, with one device and its first payment, costs about 20 times a normal payment (0.09 to 0.77 XLM). Wallets that pay once and leave lose money.

## Who pays, and for what
**The customer is a developer whose agent or script buys things.** Their problem: the agent needs to spend, and an API key or a card has no ceiling the agent can't get past. Penny gives each agent its own key with a daily limit the chain enforces, and an off switch.

| Offer | Who pays | Price (assumption) | Why they might |
|---|---|---|---|
| Wallet, command line, extension | Nobody | Free | Buyers bring the sellers |
| Hosted settlement for shops | The seller | Fee cost plus 1% of the sale, at least $0.01 | They'd otherwise run a server and hold XLM |
| Team controls: many agents, shared budgets, spending reports | A company running agents | $20 to $50 a month | One place to see and stop what its agents spend. **Not built** |

**Worked example (assumption):** a shop sells 10,000 calls a month at $0.10, and XLM is $0.25. Sales $1,000. Settlement costs us $12 to $87. At cost plus 1%, the shop pays $22 to $97 and we keep $10. Settlement alone is a thin business; the team product would have to carry it.

**What would prove this wrong:** developers who run agents say a prepaid balance or a card with a limit is good enough. Test: ask ten of them to pair `stellar-pay` with a real agent. If fewer than three still use it a week later, the customer or the problem is wrong.

## Before real money
None of this is done. Penny stays on testnet until all of it is.

| Blocker | Why | Task |
|---|---|---|
| Independent security audit | Nobody has audited Penny. OpenZeppelin audited a v0.7.0 release candidate of the account contracts; we use v0.8.0 | R10.04 |
| **Choose the final domain** | A passkey belongs to the web address it was made on. Moving from `penny-wallet-app.vercel.app` later would lock out every existing user | R10.11 |
| Legal advice | Settling other people's payments and sponsoring fees may be regulated, and it differs by country | R10.12 |
| Limits on sponsored fees | On mainnet, free wallet creation is free money for an attacker. It needs per-user limits that cost something to get around | R10.12 |
| Support and incident plan | Someone has to answer when a payment goes wrong, at any hour | R10.12 |
| Upstream facilitator support | Standard facilitators take a terminal with approved sellers, but refuse OpenZeppelin's limit, which every other device has. Those pay only shops that use ours | R10.13, R10.14 |
| Recovery people actually use | A backup passkey exists, but it's optional and needs a saved recovery link | R8.03 |
| Mainnet configuration | Assets, endpoints, fee ceilings | R10.05 |
