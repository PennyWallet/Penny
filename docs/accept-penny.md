# Accept Penny payments in your own shop

For anyone who runs an HTTP server and wants to charge for a page or an API call, in USDC on **Stellar testnet**. You use the official x402 packages. Nothing in your shop is specific to Penny except, sometimes, the facilitator's address.

**Working example:** [`examples/shop/shop.mjs`](../examples/shop/shop.mjs), about 50 lines, tested as a separate project with its own install (payment `db6647f83bf1b64007ca9e1639494aa775972b4b9600d78af34acbae399751ee`, settled by the live facilitator).

## Which shops can Penny pay?
On Stellar testnet, priced in testnet USDC:

| Your shop | A terminal paired for your shop (`login --seller`) | The web app, the extension, and other terminals |
|---|---|---|
| x402, with a standard facilitator | Yes. [Three of the four outside shops we tried](evidence.md#shops-run-by-other-projects), and Stellar's own demo | No, the facilitator refuses their kind of limit |
| x402, with our facilitator | Yes | Yes. The web app also needs [a few lines of CORS](#paying-from-the-web-app) |
| x402, accepting only ordinary (G…) accounts | No | No |
| MPP charge, on the official `@stellar/mpp` 0.7.1 | No, it refuses smart-account wallets | No, for the same reason |
| MPP charge, set up like [our demo shop](https://github.com/PennyWallet/Penny-merchants/blob/main/src/routes/ai.ts) | Not tested | Yes |
| MPP sessions | No | No |

## Do you need our facilitator?
A facilitator checks a payment and puts it on the chain for you.

**Already have an x402 shop on Stellar testnet?** Terminals can pay it as it is, unless it accepts only ordinary (G…) accounts. [Three of the four shops we tried](evidence.md#shops-run-by-other-projects) took the payment. The buyer pairs for your shop once, with `stellar-pay login --seller <your paid page>`, and pays through the facilitator you already use.

The library's default fee limit (50,000 stroops) is enough: a terminal's first payment declares about 24,000. One catch: a terminal paired up to 28 December 2026, or more than two months ago, can go over that after a quiet day or two. `stellar-pay` then tells the buyer to pair again, which fixes it.

**To be paid from the web app, the extension, or a terminal that may pay anyone, use ours.** Those devices have OpenZeppelin's spending limit, and the standard Stellar facilitator refuses them for two reasons:
- **The daily limit leaves a trace.** Each payment also emits a `spending_limit_enforced` event. The stock check allows only the transfer event and answers `event_not_transfer`.
- **Their fees can pass the stock ceiling** of 50,000 stroops. A device's first payment needed about 480,000 in our tests.

Our facilitator allows exactly that one event from exactly that one policy contract, and has a higher fee ceiling. It still checks everything else with the official code. The upstream discussion is in [x402 #3352](https://github.com/x402-foundation/x402/issues/3352).

## Set it up
1. **Get a testnet address with a USDC trustline.** In [Stellar Lab](https://lab.stellar.org), create and fund a testnet account, then add a trustline to USDC, issuer `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`. Without the trustline every payment fails.
2. **Run the example:**
   ```bash
   cp -r examples/shop my-shop && cd my-shop
   npm install
   PAY_TO=G...your-address npm start
   ```
3. **Pay it** from the Penny command line, `stellar-pay pay http://localhost:4021/joke --yes` ([install and pair it](../apps/cli/README.md) first), or with the browser extension after choosing **Let Penny pay on this site**.

Already have an x402 shop on Stellar? Change one line:

```js
new HTTPFacilitatorClient({ url: 'https://penny-shops.vercel.app/facilitator' });
```

Any x402 wallet can still pay you: the facilitator accepts ordinary Stellar accounts too.

### Paying from the web app
The web app runs in a browser, and browsers hide your shop's answer from other websites unless you allow it (CORS). Without this the web app says "Failed to fetch" and nothing is paid. The example already does it. In your own Hono shop, add this **before** the paywall:

```js
import { cors } from 'hono/cors';

app.use(
  cors({
    origin: '*',
    allowHeaders: ['PAYMENT-SIGNATURE'],
    exposeHeaders: ['PAYMENT-REQUIRED', 'PAYMENT-RESPONSE'],
  }),
);
```

`'*'` lets any web wallet pay you; it is safe here because the shop uses no cookies or logins. If yours does, allow only `https://penny-wallet-app.vercel.app`. The command line and the extension don't need this.

To send a buyer to the web app, link to `https://penny-wallet-app.vercel.app/pay?url=` followed by your page's address, encoded with `encodeURIComponent`. Your shop must be on `https`.

## Limits
| | |
|---|---|
| Network and asset | Stellar testnet, Circle's testnet USDC only |
| Settlements | 20 a minute, shared by every shop |
| Checks (`/verify`) | 120 a minute, shared |
| Fees | Penny pays them, in test XLM. When less than 1,000 test XLM is left, outside shops are refused so the demo keeps working |
| Uptime | A demo service. No promise that it stays up |

When it refuses, it says so before anything is submitted: `success: false` with `rate_limited`, `facilitator_low_on_fees` or `network_unavailable`, and a `Retry-After` header. The buyer hasn't paid. If the connection fails *after* it started settling, it answers 502 without claiming either way, and Penny looks the payment up on-chain.

Check that it's up: `curl https://penny-shops.vercel.app/facilitator/supported`.

## Run your own
`apps/merchants` contains the same facilitator. `pnpm run setup` makes its keys, and `pnpm demo` serves it at `http://localhost:8787/facilitator`. You then pay the network fees yourself: see [costs](costs-and-pricing.md).
