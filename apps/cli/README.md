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
| `balance` · `limits` · `history` | Add `--json` for scripts |

To use it as a Stellar CLI plugin, put a link named `stellar-pay` in a folder on your PATH. Then `stellar pay <command>` runs it:

```bash
ln -s "$PWD/apps/cli/bin/stellar-pay.mjs" ~/.local/bin/stellar-pay
```

In scripts, the content goes to stdout and every message to stderr. Exit codes: `0` done, `1` error, `2` wrong usage, `3` refused and nothing paid, `4` paid but not delivered, or not confirmed yet. After a `4`, check `history` before paying again.

The key is in `~/.config/penny/device.json`, readable only by you, but not encrypted. Whoever copies it can spend up to the daily limit until you remove the device. `PENNY_CONFIG_DIR` moves the folder, and `PENNY_DEVICE_SECRET` supplies the key from a secret store.

There's no list of approved shops yet: with `--yes` it pays any address you give it, up to `--max`. It isn't on npm.

`--local` uses the shops and web app from `pnpm demo` instead of the live ones.
