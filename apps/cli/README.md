# stellar-pay

Lets a script or an AI agent pay x402 and MPP pages on Stellar testnet, up to 1 USDC a day. The limit is enforced on-chain, so a bug in this program can't get past it, and you can switch the terminal off from the web app.

You need Node 22.13 or newer, and a Penny wallet: make one in the [web app](https://penny-wallet-app.vercel.app) and choose **Get test funds**. Then:

```bash
npm install -g https://github.com/PennyWallet/Penny/releases/download/stellar-pay-testnet/stellar-pay.tgz
stellar-pay login
stellar-pay pay https://penny-shops.vercel.app/article/hello-paid-web --yes
```

It's one file with no dependencies, from [this release](https://github.com/PennyWallet/Penny/releases/tag/stellar-pay-testnet). It isn't on npm and doesn't update itself; run the first line again for a newer one. In a copy of the [Penny repo](https://github.com/PennyWallet/Penny) you can run it without installing it: after `pnpm install`, type `node apps/cli/bin/stellar-pay.mjs` instead of `stellar-pay`.

| Command | What it does |
|---|---|
| `login` | Opens the web app; check the code matches and approve with your passkey |
| `login --print` | For a server without a browser: prints a link and QR code. Finish with `login --wallet <address> --rule <number>` |
| `login --seller <paid page>` | The same, but the chain lets this terminal pay only that page's seller. Repeat it for more |
| `pay <url>` | Pays and prints the content. Asks first, unless you pass `--yes` |
| `pay <url> --yes [--max 0.10]` | Never asks. Refuses anything above `--max` (0.10 USDC unless you say otherwise), and never pays twice for one page: if a shop refuses the payment and asks a new price, it stops |
| `shops` | Lists the approved shops. `shops add <address>`, `shops remove <address>`, `shops off` |
| `limits --on-chain [--wallet <address>]` | Reads every device's limit and approved sellers from the wallet's contract, and says which checks aren't on-chain. Works for any Penny wallet, without pairing |
| `balance` · `limits` · `history` | Add `--json` for scripts |

It's also a plugin for the Stellar CLI. With both installed, `stellar pay <command>` runs it.

In scripts, the content goes to stdout and every message to stderr. Exit codes: `0` done, `1` error, `2` wrong usage, `3` refused and nothing paid, `4` paid but not delivered, or not confirmed yet. After a `4`, check `history` before paying again.

**Where the key is.** On a Mac, in your keychain, which macOS encrypts. On other systems, in `~/.config/penny/device.json`, readable only by you but not encrypted; a Mac terminal paired before 28 December 2026 stays there too, until you pair it again. `login` says which one it used. A program running as you can use the key from either place, so the on-chain limit is still what protects you, until you remove the device.

| Setting | What it does |
|---|---|
| `PENNY_KEYCHAIN=off` | Keeps new keys in the file. Use it when pairing a Mac that runs your script over ssh or from cron, where the keychain is usually locked |
| `PENNY_DEVICE_SECRET` | Supplies the key from your own secret store. Nothing is saved |
| `PENNY_CONFIG_DIR` | Moves the folder |

If your network blocks Stellar's testnet RPC, set `RPC_URL` to another public one, such as `https://rpc.ankr.com/stellar_testnet_soroban`.

## Approved sellers, enforced on-chain
Give `login` a paid page from each seller this terminal may pay:

```bash
stellar-pay login --seller https://penny-shops.vercel.app/article/hello-paid-web
```

It reads who each page asks to be paid, without paying. The web app shows those addresses, and your passkey puts them on-chain, up to 10. The chain refuses a payment to anyone else, even if someone edits this program's files or copies its key.

**This is also how to pay shops outside Penny.** Most x402 shops use a payment service that refuses a wallet with a total daily limit, but takes this kind. To try it with Stellar's own demo shop:

```bash
stellar-pay login --seller https://stellar.org/x402-demo/api/protected/testnet
stellar-pay pay https://stellar.org/x402-demo/api/protected/testnet --yes
```

- A seller is an address, not a site. One shop can use several, so give a page for each. The demo shops use one for articles, one for answers and one for files.
- The sellers share the 1 USDC a day equally, in whole cents: two get 0.50 each, three get 0.33. `limits` shows what is left for each. To change the list, pair again, naming every seller, and revoke the old device.
- Our own contract enforces this, and it's then the terminal's only on-chain limit. Nobody has audited it.
- With `--local`, first run the `export SITE_BUDGET_POLICY=…` line that `pnpm demo` prints.

## Approved shops
This list is by site and lives in this program. You can use it with or without approved sellers. Until you make one, `--yes` pays any site you give it, up to `--max`. To allow only shops you choose:

```bash
stellar-pay shops add https://penny-shops.vercel.app
```

From then on any other site is refused before anything is signed (exit code `3`), with or without `--yes`. The match is on the exact site, so a subdomain or another port is a different shop. If you remove the last shop, nothing can be paid until you add one or run `shops off`.

Adding a shop and `shops off` ask for a yes at a terminal, so a script can't do either by running the command. This is a check in the program, not on-chain. An agent that can edit your files can change the list, and someone who copies the key can ignore it. The daily limit still holds in both cases.

`--local` uses the shops and web app from `pnpm demo` instead of the live ones.
