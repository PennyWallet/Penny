// The smallest shop Penny can pay. It uses only the official x402 packages; the one Penny-specific line is the
// facilitator's address. Run: PAY_TO=G… npm start, then open http://localhost:4021/joke
import { serve } from '@hono/node-server';
import { HTTPFacilitatorClient, x402ResourceServer } from '@x402/core/server';
import { paymentMiddleware } from '@x402/hono';
import { ExactStellarScheme } from '@x402/stellar/exact/server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';

const payTo = process.env.PAY_TO;
if (!payTo) {
  console.error('Set PAY_TO to your testnet G… address. It needs a USDC trustline.');
  process.exit(1);
}
const network = 'stellar:testnet';
const facilitator = new HTTPFacilitatorClient({
  url: process.env.FACILITATOR_URL ?? 'https://penny-shops.vercel.app/facilitator',
  timeoutMs: 60_000, // a payment settles in about 5 to 15 seconds
});
const server = new x402ResourceServer(facilitator).register(network, new ExactStellarScheme());

const app = new Hono();
// Lets web wallets (any site) read the price, send the payment and read the receipt. Keep it before the paywall.
app.use(
  cors({
    origin: '*',
    allowHeaders: ['PAYMENT-SIGNATURE'],
    exposeHeaders: ['PAYMENT-REQUIRED', 'PAYMENT-RESPONSE'],
  }),
);
app.use(
  paymentMiddleware(
    {
      'GET /joke': {
        accepts: [{ scheme: 'exact', price: '$0.01', network, payTo }],
        description: 'One joke',
        mimeType: 'text/plain',
      },
    },
    server,
  ),
);
app.get('/joke', (c) => c.text('There are 402 kinds of people: those who paid for this joke.\n'));

const port = Number(process.env.PORT ?? 4021);
serve({ fetch: app.fetch, port }, () => console.log(`Shop on http://localhost:${port}/joke`));
