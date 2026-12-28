# Demo video: script and shot list

About 2 minutes 30 seconds, for the DoraHacks submission (R8.06). It uses the live site on Stellar testnet.

**The published video** (2:18) is on the [demo-video release](https://github.com/PennyWallet/Penny/releases/tag/demo-video), with an earlier, shorter one beside it. Both were recorded by script, with a new demo wallet and a simulated passkey. The steps below are for filming one by hand.

## Before you record
Do this once, about 15 minutes ahead. Run every command from Penny's folder, in one terminal tab that stays open. Paste the commands; a **Run** button may open another tab, which loses the setup.

**Use one Chrome profile for everything.** The wallet, the extension and the terminal's approval must share it.

1. Check that everything is up, from the terminal:

   ```bash
   curl -s -m 15 https://penny-shops.vercel.app/health
   ```

   It should start with `{"ok":true`. If it prints nothing, your network can't reach the site; see "If something goes wrong".
2. In that Chrome profile, open the [web app](https://penny-wallet-app.vercel.app). You need a wallet with at least 1.50 USDC; use **Get test funds** if it has less.
3. Give the terminal a clean start, so earlier payments and lists don't get in the way:

   ```bash
   export PENNY_CONFIG_DIR="$HOME/penny-demo-2"
   ```

4. Make the command short enough to read on screen:

   ```bash
   alias stellar-pay="node $PWD/apps/cli/bin/stellar-pay.mjs"
   ```

5. For scene 5, load the live extension and connect it (steps in the [README](../README.md#try-it-in-the-extension)). Both builds look the same in Chrome: under **Details**, **Source** should end in `chrome-mv3-live`. In the popup, **Trust this site** must be off for the shops, or it won't ask.
6. Open the failed transaction from scene 4 in a spare tab: <https://stellar.expert/explorer/testnet/tx/7d248cd740ca1535f12913f2ef09705e18af687bd24def03e084175dd68d0ec4>.
7. Make the text big (terminal 20 pt or more, browser zoom 125%), turn on Do Not Disturb, and hide bookmarks, other tabs and anything personal.

**Recording:** on a Mac, press Shift-Command-5. Record each scene as its own clip, then join them. A payment takes 9 to 15 seconds, so cut the wait and show "payment takes about 10 seconds" on screen; don't make it look instant.

## Script

### 1. The problem (0:00 to 0:15)
**Show:** the web app's front page, "Give your agent a budget it can't exceed." If your wallet opens instead, use a private window.

> "AI agents are starting to buy things: an API call, an article, a file. But give an agent a wallet, and one bug or one bad prompt can empty it. This is Penny. It gives an agent a budget it can't exceed."

### 2. Pair the agent (0:15 to 0:45)
**Show:** the terminal. Run:

```bash
stellar-pay login
```

The web app opens in your Mac's default browser. If that isn't the Chrome profile with the wallet, paste the long link there. Type nothing at the terminal's wallet and rule prompt; it finishes by itself after you approve. Show both codes side by side, tick **The code on my device matches**, then choose **Approve with passkey**. Stop on "Paired. This terminal can pay up to 1 USDC a day."

> "My wallet is a smart account on Stellar, and my passkey controls it. There's no seed phrase. I pair the terminal my agent runs in: the codes match, so I approve with my passkey. The terminal now has its own key, limited to one USDC a day. That limit is stored on-chain, in my wallet."

### 3. The agent pays (0:45 to 1:05)
**Show:** run this, and stop on the answer, "Paid 0.02 USDC" and the amount left today:

```bash
stellar-pay pay "https://penny-shops.vercel.app/ai/answer?q=What%20is%20HTTP%20402" --yes
```

> "The shop answers with HTTP 402, Payment Required, and a price: two cents. Penny checks it, signs once, and pays in USDC on testnet. The agent gets its answer, and nobody clicked anything."

**On screen:** "Demo shop. The answer is written in advance."

### 4. The limit holds (1:05 to 1:40)
**Off camera, first:** run this three times. It leaves 0.23 USDC for today:

```bash
stellar-pay pay https://penny-shops.vercel.app/files/paid-web-sample.csv --max 0.25 --yes
```

**Show:** run it a fourth time. Penny answers `Payment refused: over_cap`. Then switch to the failed transaction in the spare tab.

> "Now the agent keeps spending. It's nearly at its limit, and Penny refuses the next payment. But what if Penny itself were hacked? In this earlier test we skipped our own checks and sent a payment over the limit straight to the network. The chain rejected it. The limit doesn't depend on our code."

**On screen:** "Earlier test, 21 December 2026".

### 5. The same wallet in the browser (1:40 to 2:00)
**Show:** in Chrome, open <https://penny-shops.vercel.app/article/hello-paid-web>. The approval window opens; choose **Pay**, and the page reloads with the article.

> "The same wallet works in the browser. The page asks for five cents, Penny shows me who gets paid, I approve, and the article opens. The extension has its own key and its own limit."

### 6. Switch the agent off (2:00 to 2:20)
**Show:** in the web app, open **Devices**, find the terminal, choose **Revoke…**, then **Revoke**, and confirm with your passkey. Back in the terminal, run the command from scene 3 again. It answers `This terminal was removed from the wallet.`

> "And if I stop trusting the agent, I revoke it with my passkey. Its next payment is refused."

### 7. Close (2:20 to 2:30)
**Show:** the GitHub page, or the two live addresses on a plain background.

> "Penny pays x402 and MPP on Stellar. It's open source, it's live on testnet, and you can try it now."

**On screen:** `github.com/PennyWallet/Penny`, `penny-wallet-app.vercel.app`, "Testnet only. Unaudited."

## If something goes wrong
| What you see | What to do |
|---|---|
| The first check prints nothing, or the sites don't load | Some networks can't reach the address given for `*.vercel.app`. Use a VPN, or the hosts-file line in the [README](../README.md#live-demo-stellar-testnet). Remove that line after filming |
| The extension opens `localhost` | The local build is loaded. Remove it, then load `chrome-mv3-live` |
| Penny offers to create a wallet when you pair | You're in a browser or profile without the wallet. Use the one that has it |
| A payment fails or hangs | Check `/health`. Stellar's shared testnet services sometimes go down; wait and retry |
| "No answer after sending" | Run `stellar-pay history` before paying again |
| You need another take of scenes 2 to 6 | The daily limit stays used for 24 hours. Set `PENNY_CONFIG_DIR` to a new folder (`penny-demo-3`), pair again, and get more test funds (once every 10 minutes) |
| The file is refused before the fourth try | The wallet is low on USDC, or this terminal has already paid today |

## Keep it honest
- Say testnet, and don't call it real money.
- Don't say the 0.10 auto-pay limit, trusted sites or the site budget are on-chain. Only the daily limit is.
- Don't say the answers come from an AI model.

## After recording
1. Watch it once with the sound off, and check that no personal details show.
2. Upload it to YouTube (unlisted is fine) or another site that plays without logging in.
3. Send the link, so it can replace the one in [`submission.md`](submission.md) and the README.
4. If the tricked-agent scene changed, make the README's clip again. `docs/screenshots/demo.gif` is 1:07 to 1:27 of the published video, cropped to the window and its captions.
5. When you've finished, revoke the demo terminal in **Devices** if it's still there, and close the terminal window.
