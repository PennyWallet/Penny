# stellar-pay

Lets a script or an AI agent pay x402 and MPP pages on Stellar testnet, up to 1 USDC a day. The limit is enforced on-chain, so a bug in this program can't get past it, and you can switch the terminal off from the web app.

You need a Penny wallet first: make one in the [web app](https://penny-wallet-app.vercel.app) and choose **Get test funds**. Then, from the hub's folder after `pnpm install`:

```bash
node apps/cli/bin/stellar-pay.mjs login
node apps/cli/bin/stellar-pay.mjs pay https://penny-shops.vercel.app/article/hello-paid-web --yes
```

| Command | What it does |
|---|---|
| `login` | Opens the web app; check the code matches and approve with your passkey |
| `login --print` | For a server without a browser: prints a link and QR code. Finish with `login --wallet <address> --rule <number>` |
| `pay <url>` | Pays and prints the content. Asks first, unless you pass `--yes` |
| `pay <url> --yes [--max 0.10]` | Never asks. Refuses anything above `--max` (0.10 USDC unless you say otherwise) |
| `shops` | Lists the approved shops. `shops add <address>`, `shops remove <address>`, `shops off` |
| `balance` · `limits` · `history` | Add `--json` for scripts |

To use it as a Stellar CLI plugin, put a link named `stellar-pay` in a folder on your PATH. Then `stellar pay <command>` runs it:

```bash
ln -s "$PWD/apps/cli/bin/stellar-pay.mjs" ~/.local/bin/stellar-pay
```

In scripts, the content goes to stdout and every message to stderr. Exit codes: `0` done, `1` error, `2` wrong usage, `3` refused and nothing paid, `4` paid but not delivered, or not confirmed yet. After a `4`, check `history` before paying again.

The key is in `~/.config/penny/device.json`, readable only by you, but not encrypted. Whoever copies it can spend up to the daily limit until you remove the device. `PENNY_CONFIG_DIR` moves the folder, and `PENNY_DEVICE_SECRET` supplies the key from a secret store.

## Approved shops
Until you make a list, `--yes` pays any site you give it, up to `--max`. To allow only shops you choose:

```bash
node apps/cli/bin/stellar-pay.mjs shops add https://penny-shops.vercel.app
```

From then on any other site is refused before anything is signed (exit code `3`), with or without `--yes`. The match is on the exact site, so a subdomain or another port is a different shop. If you remove the last shop, nothing can be paid until you add one or run `shops off`.

Adding a shop and `shops off` ask for a yes at a terminal, so a script can't do either by running the command. This is a check in the program, not on-chain. An agent that can edit your files can change the list, and someone who copies the key can ignore it. The daily limit still holds in both cases.

It isn't on npm.

`--local` uses the shops and web app from `pnpm demo` instead of the live ones.
