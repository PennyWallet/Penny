# Try Penny in five minutes

Penny is a wallet for web pages and APIs that charge a few cents. It runs on Stellar **testnet**, so the money is pretend. You need a phone or computer whose browser supports passkeys (Face ID, Touch ID, Windows Hello or a password manager). The five steps below need nothing installed.

1. Open <https://penny-wallet-app.vercel.app> and choose **Create a wallet**. Name the passkey and confirm it.
2. Choose **Allow up to 5.00 USDC a day**, and confirm again. That limit is stored on the blockchain.
3. Choose **Get test funds**. You get 2 test USDC.
4. Open <https://penny-shops.vercel.app>, pick the 0.05 article and choose **Pay with Penny**. Approve it, and the article opens.
5. In **Devices**, choose **Revoke…** next to "This browser" and confirm. Then try to buy something again. This browser should no longer be able to pay.

### On a computer: let a script pay
This also works after step 5. It needs [Node](https://nodejs.org) 22.13 or newer. Install `stellar-pay`:

```bash
npm install -g https://github.com/PennyWallet/Penny/releases/download/stellar-pay-testnet/stellar-pay.tgz
```

Pair it for one seller only. Your browser opens: check that both codes match, then confirm with your passkey. If your wallet is in a different browser, copy the link from the terminal into that one:

```bash
stellar-pay login --seller https://penny-shops.vercel.app/article/hello-paid-web
```

Now it pays that seller without asking you:

```bash
stellar-pay pay https://penny-shops.vercel.app/article/hello-paid-web --yes
```

And this one should be refused, because you never approved that seller:

```bash
stellar-pay pay https://penny-shops.vercel.app/files/paid-web-sample.csv --yes --max 1
```

### If something fails
Open <https://penny-shops.vercel.app/health> first. The shared testnet services sometimes go down.

## Tell us how it went
**[Fill in this short form](https://github.com/PennyWallet/Penny/issues/new?template=tried-penny.yml)** (it needs a GitHub account), or reply to whoever sent you this. We'd like to know:
- Your wallet address (it starts with `C`; it's on the Wallet page), if you're happy for us to list it publicly as a tester. Anyone who has it can see the wallet's test payments.
- The step where you got stuck or weren't sure, in your own words.
- Whether you'd use something like this, and for what.

Never send a passkey, recovery link or password.

## If you sell something
If you have an x402 shop on Stellar testnet, a terminal can probably pay it as it is: that worked for [three of the four we tried](evidence.md#shops-run-by-other-projects). For the web app and the extension you change one address. The steps are in [Accept Penny](accept-penny.md).
