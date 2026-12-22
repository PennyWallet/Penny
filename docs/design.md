# Penny design system

How Penny looks and moves. Read this before you style any screen in `apps/web/src/routes/`. Tokens and recipes
live in **`packages/ui/src/styles.css`** (Tailwind 4 `@theme`, `@layer base`, `@layer components`), so the PWA and
the extension share one file; shared components in `packages/ui/src/`; the PWA frame and presentation helpers in
`apps/web/src/components/` (`Shell`, `Page`, `Link`, `Feedback`).

To use the tokens in another Tailwind 4 app (the extension), its entry stylesheet needs exactly:

```css
@import 'tailwindcss';
@import '@penny/ui/styles.css'; /* tokens, base styles, recipes; also @source-s packages/ui/src */
```

plus an `@source` for its own files if they sit outside Tailwind's automatic detection. `apps/web/src/index.css` is
that file for the PWA.

## Art direction: night ledger (D27)

Penny should feel like a precise instrument read at night: a green-black ground, light ink, hairline rules
between lines, and one colour, mint, used only where you act or measure. Amounts and page titles are set in
Space Grotesk, heavy and tight, with tabular figures, so money reads as exact; data (addresses, paths,
hashes) is JetBrains Mono. The testnet mark is a signal-yellow TESTNET badge. No gradients, glass, glows,
emoji or illustrations. Calm comes from spacing and type, trust from precision (aligned figures, exact
labels, honest status words), and the daily limit reads like a gauge: 20 blocks, each 5 % of the cap.

This is an **Operate** surface: people come to pay, check a limit or revoke a device. Familiar patterns win
over expression; the brand lives in the details (the display figures, the mint, the block meter, the coin
mark, the TESTNET badge). The previous "ledger paper" look is described in git history (before D27).

## Tokens

Use the semantic utilities in new code (`bg-paper`, `text-ink-2`, `border-rule`, `bg-accent`, `text-title`…).
The names come from the paper theme and were kept so every screen restyled from one file: **`paper` is the
ground and `ink` the text, whatever their lightness.** Never use `bg-ink` for a dark band: it is light now.
The `stone-*` and `orange-*` Tailwind palettes are **remapped** onto the same colours (50 = ground) so older
screens stay on-palette; treat them as legacy and replace them when you restyle a screen.

### Colour

| Token                | Value                 | Use                                                           | Contrast on paper |
| -------------------- | --------------------- | ------------------------------------------------------------- | ----------------- |
| `paper`              | `#0e1311`             | App background                                                | —                 |
| `paper-raised`       | `#161e1a`             | Cards, sheets, bottom bar, banner                             | —                 |
| `paper-sunk`         | `#1f2a25`             | Wells, quoted merchant text, empty meter blocks               | —                 |
| `ink`                | `#e9f0eb`             | Primary text                                                  | 16.4:1            |
| `ink-2`              | `#b9c8c0`             | Secondary text                                                | 11.0:1            |
| `ink-3`              | `#93a69c`             | Tertiary text, labels, currency codes (smallest allowed grey) | 7.2:1             |
| `rule`               | `#26332d`             | Hairlines, card borders                                       | decorative        |
| `rule-strong`        | `#3a4b43`             | Control borders, sheet grabber                                | decorative        |
| `scrim`              | `rgb(3 6 5 / .62)`    | Behind the approval sheet                                     | —                 |
| `accent`             | `#5fd3a3`             | Primary buttons, active tab, links, meter fill, focus ring    | 10.2:1            |
| `accent-strong`      | `#8be3bd`             | Hover/pressed accent (lighter on dark)                        | —                 |
| `accent-wash`        | `#173a2c`             | Text selection, quiet hover                                   | —                 |
| `on-accent`          | `#0b1210`             | Text on accent and on signal                                  | 10.6:1 on accent  |
| `positive` / `-wash` | `#7bd88f` / `#16301f` | "Paid", success lines                                         | 10.6:1            |
| `caution` / `-wash`  | `#f0b860` / `#33270f` | "Paid, not delivered", meter ≥ 80 %                           | 10.1:1            |
| `danger` / `-wash`   | `#ff8a7a` / `#3a1b17` | Errors, "Failed", meter at cap                                | 8.0:1             |
| `signal`             | `#e9b44c`             | The TESTNET badge only                                        | —                 |

Rules: one accent. Status colours colour **words and small marks**, never large fills or pills. Dark only for
now (`color-scheme: dark`); a light theme is not designed.

### Type

| Token                     | Size / line                      | Face                  | Use                                                 |
| ------------------------- | -------------------------------- | --------------------- | --------------------------------------------------- |
| `text-label` + `.label`   | 11 / 16, +0.08em, uppercase, 600 | sans                  | Data labels: "Balance", "Paid to", "The site says:" |
| `text-fine`               | 13 / 20                          | sans                  | Metadata, help lines, secondary row text            |
| `text-body`               | 15 / 24                          | sans                  | Default UI text                                     |
| `text-lead`               | 17 / 24                          | sans 600 or display   | Row titles, row amounts                             |
| `text-title`              | 30 / 36, −0.015em                | display 500           | Page `h1` (set by `Page`)                           |
| `text-figure` + `.figure` | 44 / 1, −0.03em                  | display 600           | Balance, approval amount                            |

Faces (bundled, nothing fetched): `font-sans` and `font-display` = Space Grotesk (Latin woff2 in
`packages/ui/src/fonts/`, SIL OFL) → the platform UI face; `font-mono` = JetBrains Mono → ui-monospace for
addresses, origins, paths and hashes (data, not decoration). Every figure uses `tabular-nums lining-nums`
(`Money` and `.figure` do this). Headings get `text-wrap: balance`, paragraphs `pretty` (base styles).

### Shape, depth, spacing

- Radii, three only: `rounded-control` 8 px (buttons, inputs, chips, wells), `rounded-card` 14 px (cards,
  sheets), `rounded-pill` (the tab indicator and the sheet grabber only).
- Cards: `.card` = `paper-raised` + 1 px `rule` border, **no shadow**. Never nest cards.
- Floating things only (approval sheet, bottom bar): `shadow-float`. Never border **and** shadow together.
- Lists of things are ledgers: rows separated by hairlines (`.ledger` or `divide-y divide-rule`), not a card
  per row.
- Spacing: page column `max-w-2xl`, `px-5`; `space-y-6` between page sections; 16–24 px inside cards
  (`p-5`); tight groups (label + value) 4–8 px. More space above a heading than below it.

### Motion tokens

| Token                | Value                         | For                                 |
| -------------------- | ----------------------------- | ----------------------------------- |
| `--duration-instant` | 90 ms                         | Press feedback                      |
| `--duration-quick`   | 160 ms                        | Hover, colour, small state changes  |
| `--duration-settle`  | 280 ms                        | Page enter, tab indicator, backdrop |
| `--duration-sheet`   | 360 ms                        | Approval sheet arrival              |
| `--duration-meter`   | 700 ms                        | Cap meter fill                      |
| `--ease-out`         | `cubic-bezier(0.22,1,0.36,1)` | Default; anything arriving          |
| `--ease-in-out`      | `cubic-bezier(0.65,0,0.35,1)` | Moving between two resting places   |
| `--ease-in`          | `cubic-bezier(0.55,0,1,0.45)` | Exits only                          |

Utilities: `animate-page-in`, `animate-fade-in`, `animate-sheet-up` (phone), `animate-sheet-pop` (≥ sm),
`animate-meter-fill`. In class lists use `duration-(--duration-quick) ease-(--ease-out)`.

## Recipes (in `packages/ui/src/styles.css`, `@layer components`)

- Buttons: `btn btn-primary` (one per view: the action), `btn btn-secondary` (Cancel, alternatives),
  `btn btn-quiet` (inline text actions). All are ≥ 44 px tall. A disabled button keeps its label and says
  why nearby; a busy one changes its label ("Sending test USDC…").
- Inputs: `field`. Label above, help line under in `text-fine text-ink-3`, error under in `text-danger`.
- Cards: `card p-5`. Section heading inside a card: `text-body font-semibold`, or `.label` when it labels a
  single value.
- Links in text: `text-accent underline` (offset and thickness come from base styles).
- Messages: success `text-positive`, error `role="alert"` `text-danger` with the recovery in the same
  sentence. A boxed message is `.notice` + the matching `-wash` background (`<Notice tone role>` in
  `Feedback.tsx`), `rounded-control`, no coloured side border.
- Destructive actions: `btn btn-quiet-danger` opens an inline "are you sure" group (`bg-danger-wash`,
  `rounded-control`, `p-4`) holding `btn btn-danger` and `btn btn-secondary` ("Keep it"). Never a filled danger
  button outside that group.
- Lists: `.ledger` for hairlines, `.stagger` to let rows arrive one after another (on first render only).
- Loading: `.skeleton` blocks shaped like the content, wrapped in `<Loading label>` (a `role="status"` with
  the words for screen readers). Never "…" alone.
- `.field[aria-invalid='true']` turns the border `danger`. Amount inputs carry the unit inside the field, in
  `.label` style, on the right.

## Screen patterns (`apps/web/src/routes`)

- **A page** is: display `h1`, an optional `lead` (one or two sentences in `ink-2`, ≤ 34 rem), then cards. The
  first-run welcome uses `<Page display>` (40/56 px display) and has one primary action.
- **Passbook card** (wallet home): balance (label + `.figure text-figure`) and the action, then a hairline, then
  this browser's limit in the same card. What you hold and what you may spend read as one object.
- **Ledger card**: a `.card` whose rows are `.ledger` lines (`px-5 sm:px-6`); a card title row above it when the
  card needs a heading. Used by recent payments, history, devices, sites, the limits on the welcome.
- **Steps**: onboarding uses `<StepRuler>`: three numbered segments on a 2 px ruler, mint up to the current
  step (numbers are allowed here: they say where you are). Payment uses `<ProgressLedger>`: check the price →
  your approval → sign once and send → show what you bought; the current line is ink 600 with a mint diamond,
  done lines get a drawn tick, upcoming lines an outlined diamond.
- **Outcome card**: success is a `.card` with `<Tick>` in `positive`, the outcome word, the counterparty and the
  transaction link, and the amount as a display figure on the right. Cancel and mute are plain status cards in ink
  (they were the user's choice, not errors); errors are a danger `Notice`.
- **Paid content** sits below the outcome in a `figure` captioned "From {host}"; HTML stays in the
  `sandbox=""` iframe.

## Components (`packages/ui`)

- `TestnetBanner`: a `paper-raised` band at the very top of every screen with a signal-yellow mono TESTNET
  badge, then "Unaudited · test USDC has no value" (screen readers also hear "Stellar testnet only"). Never
  hide, dismiss, shrink below 11 px or soften it. `theme-color` in `index.html` matches the ground.
- `Money`: the figure plus a small-caps currency code in `ink-3` at 0.56 em. It inherits face and size: wrap
  it in `.figure text-figure` for headline amounts, `.figure text-lead` in rows. Amounts arrive formatted;
  never format or compute money in UI code.
- `CapMeter`: a gauge of 20 blocks, each 5 % of the cap (`filledSegments`: any spending lights one block, the
  cap lights all). Filled blocks are mint (caution at ≥ 80 %, danger at 100 %), empty ones `paper-sunk`; they
  fade in one after another on mount. `role="meter"` stays.
- `ReceiptRow`: a ledger line. Domain (`text-lead` 600), path in mono · time · "transaction" link; amount in
  display on the right with the status as a word and a small diamond mark in the status colour.
- `ApprovalSheet`: bottom sheet on phones (grabber, safe-area padding, slides up), centred card from `sm`
  (rises and settles). Order: "Pay" label, domain, origin (mono), then a ruled band with the amount (display
  figure) and why Penny is asking, then the merchant's words in a `paper-sunk` well labelled "The site says:"
  (display italic, in quotes, plain text), then "Paid to"/"Limit", the trust checkbox, Cancel (secondary,
  narrower) and Pay (primary, wider, with the amount). Focus, Tab trap, Escape and the Pay `aria-label` are
  behaviour: keep them.

## Frame (`apps/web/src/components`)

- `Shell`: banner, then a letterhead header (coin mark + "Penny" in the display face, hairline under it).
  From `sm` (640 px) the nav sits in the header; the active item is `ink` 600 with a mint underline that
  scales in from the left. Below `sm` the nav is a fixed bottom tab bar (four drawn icons, 1.6 stroke, labels
  always shown, 64 px tall, safe-area padded); the active tab is mint with a mint bar on its top edge.
  `main` reserves room for the bar.
- `Page`: one display `h1` per route (`text-title`) and `space-y-6` content; the section plays
  `animate-page-in` on arrival.
- `Link`: unchanged behaviour (real `<a href>`, in-app navigation on plain left click).
- Mark: `apps/web/public/penny-mark.svg` (favicon) and the inline `Mark` in `Shell`: a mint coin with a
  struck rim and a P drawn as a path.

## Motion rules

What moves, and only this:

1. **Page arrival**: the route's section fades in and rises 6 px (280 ms, ease-out). Once per navigation.
2. **Approval sheet**: backdrop fades in; the sheet slides up from the bottom edge on phones, or rises 12 px
   and scales from 0.985 on wider screens (360 ms, ease-out). This is the one authored moment: a payment is
   being asked for.
3. **Cap meter**: the fill grows from zero on mount (700 ms) and animates width when the value changes.
4. **Navigation indicator**: the mint underline/bar scales in on the current tab (280 ms).
5. **Feedback**: hover colours (160 ms), button press nudges 1 px down (90 ms).
6. **List arrival**: `.stagger` rows rise 4 px and fade in, 40 ms apart, capped at 200 ms. First render only.
7. **State swap**: a status that replaces another (Checking → Paying → Paid, Copy → Copied, an error or a
   saved line appearing) mounts with `animate-swap`: 160 ms fade and a 2 px settle. Key the element by state.
8. **Confirmation**: `<Tick>` draws its check once (`animate-draw`, 520 ms after a 120 ms beat). Used for a
   payment that went through and the end of onboarding, nowhere else.
9. **Skeletons** fade in after 300 ms (`animate-skeleton`), so a fast read never flashes a placeholder. They do
   not shimmer or pulse.
10. **Step ruler** segments fill with the meter's 700 ms ease when the step advances.

What never moves: amounts (no counting up, no rolling digits), the testnet banner, status words, error
messages, anything looping or bobbing, anything on scroll. Never delay a payment button's availability for an
animation. Animations use fill-mode `backwards` (never `both`/`forwards` on `transform`): a lingering
transform makes the element a containing block and traps `position: fixed` children such as the approval
sheet.

`prefers-reduced-motion: reduce` collapses every animation and transition to 1 ms (global rule in
`packages/ui/src/styles.css`): state still changes, nothing travels.

## Accessibility floor

- Text contrast ≥ 4.5:1 (all text tokens pass on `paper`, `paper-raised` and `paper-sunk`); `ink-3` is the
  lightest text colour. `stone-400` is decorative only.
- Focus: a 2 px mint outline, 2 px offset, `:focus-visible` only, everywhere (base styles). Don't remove it.
- Touch targets ≥ 44 px (buttons, tabs, the trust checkbox row).
- Icons are `aria-hidden`; every control has a text name.
- Only one `nav[aria-label="Main"]` is visible at a time (the other is `display: none`).

## Do / Don't

Do

- Put the amount first and biggest; then who gets it; then why.
- Use the display figures for money and page titles only.
- Separate rows with hairlines; align figures right with tabular numbers.
- Say status as a word ("Paid", "Failed") with a small mark.
- Keep merchant text in its labelled well, plain text, quoted.
- Check 375 px and desktop for every screen, and reduced motion.

Don't

- Gradients, glass, glows, coloured shadows, emoji, decorative illustrations, stripes.
- Pills for status, rounded "pill" progress bars, tinted icon chips, cards of icon + heading + text.
- A second accent colour, or mint on non-interactive decoration.
- Coloured side borders thicker than 1 px on cards or alerts.
- Eyebrow labels above headings, section numbers, slogans.
- Remote fonts, icons, images or scripts (nothing leaves the device).
- `dangerouslySetInnerHTML`, or showing merchant text as if Penny said it.
- Animating numbers, or any motion that loops.
