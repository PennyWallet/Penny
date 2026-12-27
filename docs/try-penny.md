# Try Penny in five minutes

Penny is a wallet for web pages and APIs that charge a few cents. It runs on Stellar **testnet**, so the money is pretend. You need a phone or computer whose browser supports passkeys (Face ID, Touch ID, Windows Hello or a password manager). There's nothing to install.

1. Open <https://penny-wallet-app.vercel.app> and choose **Create a wallet**. Name the passkey and confirm it.
2. Choose **Allow up to 5.00 USDC a day**, and confirm again. That limit is stored on the blockchain.
3. Choose **Get test funds**. You get 2 test USDC.
4. Open <https://penny-shops.vercel.app>, pick the 0.05 article and choose **Pay with Penny**. Approve it, and the article opens.
5. In **Devices**, choose **Revoke…** next to "This browser" and confirm. Then try to buy something again. This browser should no longer be able to pay.

If something fails, open <https://penny-shops.vercel.app/health> first. The shared testnet services sometimes go down.

## Send us
- Your wallet address (it starts with `C`; it's on the Wallet page), if you're happy for us to list it publicly as a tester. Anyone who has it can see the wallet's test payments.
- The step where you got stuck or weren't sure, in your own words.
- Whether you'd use something like this, and for what.

Post it as an [issue](https://github.com/PennyWallet/Penny/issues), or reply to whoever sent you this. Never send a passkey, recovery link or password.

## If you sell something
Any x402 shop on Stellar testnet can take Penny payments by changing one address. The steps are in [Accept Penny](accept-penny.md).
