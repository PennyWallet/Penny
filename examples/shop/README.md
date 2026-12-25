# Example shop

One paid page (0.01 test USDC) on its own small server, using the official x402 packages and Penny's public testnet facilitator. It isn't part of the pnpm workspace: copy the folder anywhere.

```bash
npm install
PAY_TO=G...your-testnet-address npm start
```

`PAY_TO` needs a USDC trustline. For how it works, its limits and how to pay it, see [`docs/accept-penny.md`](../../docs/accept-penny.md).

| Variable | Default |
|---|---|
| `PAY_TO` | none, required |
| `PORT` | `4021` |
| `FACILITATOR_URL` | `https://penny-shops.vercel.app/facilitator` |
