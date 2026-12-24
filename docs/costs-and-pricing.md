# Costs, pricing and what stands between Penny and real money

Written 2026-12-24. The **measured** numbers come from Stellar testnet. Everything marked **assumption** is a guess to be tested, and nobody has paid for Penny yet.

## What a payment costs to settle
| Step | Fee (measured, testnet) | At $0.10 / XLM | At $0.25 | At $0.50 |
|---|---|---|---|---|
| Create a wallet | 0.0875 XLM | $0.009 | $0.022 | $0.044 |
| Add a device (or a backup passkey) | about 0.306 XLM | $0.031 | $0.077 | $0.153 |
| First payment from a device | 0.379 XLM | $0.038 | $0.095 | $0.190 |
| **Every later payment** | **0.0349 XLM** | **$0.0035** | **$0.0087** | **$0.0175** |

The XLM prices are examples, not quotes. Mainnet fees move with demand and storage prices, so these must be measured again there. The one-off cost of a new wallet with one device and its first payment is about **0.77 XLM** ($0.19 at $0.25).

**What this means**
- "No fees" means *someone else* pays: today that's our demo server, in test money. With real money it's a cost per payment.
- The fee doesn't depend on the price of the item. At $0.25 per XLM it takes 87% of a $0.01 sale, 17% of a $0.05 article and 3.5% of a $0.25 file.
- **Smallest sensible price:** to keep fees under 10% of the sale, charge at least 10 × the fee: **about $0.09** at $0.25 per XLM ($0.035 at $0.10, $0.17 at $0.50).
- True sub-cent payments need many calls settled together (MPP sessions, R10.02). One on-chain transfer per call will not get there.
- A new user costs about 22 times a normal payment. Wallets that pay once and leave lose money.

## Who pays, and for what
**The customer is a developer whose agent or script buys things.** Their problem: the agent needs to spend, and an API key or a card has no ceiling the agent can't get past. Penny gives each agent its own key with a daily limit the chain enforces, and an off switch.

| Offer | Who pays | Price (assumption) | Why they might |
|---|---|---|---|
| Wallet, command line, extension | Nobody | Free | Buyers bring the sellers |
| Hosted settlement for shops | The seller | Fee cost plus 1% of the sale, at least $0.01 | They'd otherwise run a server and hold XLM |
| Team controls: many agents, shared budgets, spending reports | A company running agents | $20 to $50 a month | One place to see and stop what its agents spend. **Not built** |

**Worked example (assumption):** a shop sells 10,000 calls a month at $0.10, and XLM is $0.25. Sales $1,000. Settlement costs us $87. At cost plus 1%, the shop pays about $97 and we keep $10. Settlement alone is a thin business; the team product would have to carry it.

**What would prove this wrong:** developers who run agents say a prepaid balance or a card with a limit is good enough. Test: ask ten of them to pair `stellar-pay` with a real agent. If fewer than three still use it a week later, the customer or the problem is wrong.

## Before real money
None of this is done. Penny stays on testnet until all of it is.

| Blocker | Why | Task |
|---|---|---|
| Independent security audit | The account contracts and kits are new and unaudited | R10.04 |
| **Choose the final domain** | A passkey belongs to the web address it was made on. Moving from `penny-wallet-app.vercel.app` later would lock out every existing user | R10.11 |
| Legal advice | Settling other people's payments and sponsoring fees may be regulated, and it differs by country | R10.12 |
| Limits on sponsored fees | On mainnet, free wallet creation is free money for an attacker. It needs per-user limits that cost something to get around | R10.12 |
| Support and incident plan | Someone has to answer when a payment goes wrong, at any hour | R10.12 |
| Upstream facilitator support | Until standard facilitators accept smart accounts with limits, Penny pays only shops that use ours | R10.13 |
| Recovery people actually use | A backup passkey exists, but it's optional and needs a saved recovery link | R8.03 |
| Mainnet configuration | Assets, endpoints, fee ceilings | R10.05 |
