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

## Art direction: ledger paper

Penny should feel like a well-made banking instrument: a passbook or a sheet of good ledger paper. Warm
unbleached paper, near-black ink, hairline rules between lines, and one colour, oxidised copper, the colour
of an old penny, used only where you act or measure. Amounts and page titles are set in a book serif with
lining tabular figures, so money reads as something printed and exact; everything else is the platform's own
sans, small and quiet. No gradients, glass, glows, emoji or illustrations. Calm comes from spacing and type,
trust from precision (aligned figures, exact labels, honest status words).

This is an **Operate** surface: people come to pay, check a limit or revoke a device. Familiar patterns win
over expression; the brand lives in the details (the serif figures, the copper, the ruler-like meter, the
coin mark, the ink testnet band).

## Tokens

Use the semantic utilities in new code (`bg-paper`, `text-ink-2`, `border-rule`, `bg-accent`, `text-title`…).
The `stone-*` and `orange-*` Tailwind palettes are **remapped** onto the same colours so older screens stay
on-palette; treat them as legacy and replace them when you restyle a screen.

### Colour

| Token                | Value                 | Use                                                           | Contrast on paper              |
| -------------------- | --------------------- | ------------------------------------------------------------- | ------------------------------ |
| `paper`              | `#f4efe6`             | App background                                                | —                              |
| `paper-raised`       | `#fbf8f2`             | Cards, sheets, bottom bar                                     | —                              |
| `paper-sunk`         | `#ece6da`             | Wells, quoted merchant text, meter track                      | —                              |
| `ink`                | `#1b1916`             | Primary text                                                  | 15.3:1                         |
| `ink-2`              | `#4b463e`             | Secondary text                                                | 8.2:1                          |
| `ink-3`              | `#6b6458`             | Tertiary text, labels, currency codes (smallest allowed grey) | 5.1:1 (4.7:1 on `paper-sunk`)  |
| `rule`               | `#dcd3c3`             | Hairlines, card borders                                       | decorative                     |
| `rule-strong`        | `#bfb39f`             | Control borders, sheet grabber                                | decorative                     |
| `accent`             | `#8f4020`             | Primary buttons, active tab, links, meter fill, focus ring    | 6.3:1; `on-accent` on it 7.2:1 |
| `accent-strong`      | `#7a3116`             | Hover/pressed accent                                          | 8.1:1                          |
| `accent-wash`        | `#f1e2d4`             | Text selection, quiet hover                                   | —                              |
| `on-accent`          | `#fffaf4`             | Text on accent                                                | —                              |
| `positive` / `-wash` | `#2e6a43` / `#e3ecdf` | "Paid", success lines                                         | 6.1:1                          |
| `caution` / `-wash`  | `#8a5800` / `#f5e7c8` | "Paid, not delivered", meter ≥ 80 %                           | 5.7:1                          |
| `danger` / `-wash`   | `#a12a1f` / `#f6e0da` | Errors, "Failed", meter at cap                                | 6.9:1                          |
| `signal`             | `#e9b44c`             | The testnet mark on the ink banner only                       | 9.3:1 on ink                   |

Rules: one accent. Status colours colour **words and small marks**, never large fills or pills. Never use
pure white or pure black. Light only for now (`color-scheme: light`); a dark theme is not designed yet.

### Type

| Token                     | Size / line                      | Face                      | Use                                                 |
| ------------------------- | -------------------------------- | ------------------------- | --------------------------------------------------- |
| `text-label` + `.label`   | 11 / 16, +0.08em, uppercase, 600 | sans                      | Data labels: "Balance", "Paid to", "The site says:" |
| `text-fine`               | 13 / 20                          | sans                      | Metadata, help lines, secondary row text            |
| `text-body`               | 15 / 24                          | sans                      | Default UI text                                     |
| `text-lead`               | 17 / 24                          | sans 600 or serif figures | Row titles, row amounts                             |
| `text-title`              | 30 / 36, −0.015em                | serif 500                 | Page `h1` (set by `Page`)                           |
| `text-figure` + `.figure` | 44 / 1, −0.025em                 | serif 500                 | Balance, approval amount                            |

Faces (system only, nothing downloaded): `font-serif` = Iowan Old Style → Palatino Linotype → Palatino →
Noto Serif → Georgia; `font-sans` = the platform UI face; `font-mono` = ui-monospace for addresses, origins,
paths and hashes (data, not decoration). Every figure uses `tabular-nums lining-nums` (`Money` and `.figure`
do this). Headings get `text-wrap: balance`, paragraphs `pretty` (base styles).

`.label` is a data label beside or above a value. It is **not** an eyebrow over a heading; never put a small
caps line above an `h1`/`h2` for decoration.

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

- **A page** is: serif `h1`, an optional `lead` (one or two sentences in `ink-2`, ≤ 34 rem), then cards. The
  first-run welcome uses `<Page display>` (40/56 px serif) and has one primary action.
- **Passbook card** (wallet home): balance (label + `.figure text-figure`) and the action, then a hairline, then
  this browser's limit in the same card. What you hold and what you may spend read as one object.
- **Ledger card**: a `.card` whose rows are `.ledger` lines (`px-5 sm:px-6`); a card title row above it when the
  card needs a heading. Used by recent payments, history, devices, sites, the limits on the welcome.
- **Steps**: onboarding uses `<StepRuler>`: three numbered segments on a 2 px ruler, copper up to the current
  step (numbers are allowed here: they say where you are). Payment uses `<ProgressLedger>`: check the price →
  your approval → sign once and send → show what you bought; the current line is ink 600 with a copper diamond,
  done lines get a drawn tick, upcoming lines an outlined diamond.
- **Outcome card**: success is a `.card` with `<Tick>` in `positive`, the outcome word, the counterparty and the
  transaction link, and the amount as a serif figure on the right. Cancel and mute are plain status cards in ink
  (they were the user's choice, not errors); errors are a danger `Notice`.
- **Paid content** sits below the outcome in a `figure` captioned "From {host}"; HTML stays in the
  `sandbox=""` iframe.

## Components (`packages/ui`)

- `TestnetBanner`: ink band at the very top of every screen, signal-yellow diamond and "Stellar testnet only",
  then "· unaudited · test USDC has no value". Never hide, dismiss, shrink below 12 px or soften it.
  `theme-color` in `index.html` matches the band.
- `Money`: the figure plus a small-caps currency code in `ink-3` at 0.56 em. It inherits face and size: wrap
  it in `.figure text-figure` for headline amounts, `.figure text-lead` in rows. Amounts arrive formatted;
  never format or compute money in UI code.
- `CapMeter`: a ruler, not a pill: square ends, `paper-sunk` track with a hairline, quarter ticks, copper
  fill (caution at ≥ 80 %, danger at 100 %). The fill grows from zero on mount. `role="meter"` stays.
- `ReceiptRow`: a ledger line. Domain (`text-lead` 600), path in mono · time · "transaction" link; amount in
  serif on the right with the status as a word and a small diamond mark in the status colour.
- `ApprovalSheet`: bottom sheet on phones (grabber, safe-area padding, slides up), centred card from `sm`
  (rises and settles). Order: "Pay" label, domain, origin (mono), then a ruled band with the amount (serif
  figure) and why Penny is asking, then the merchant's words in a `paper-sunk` well labelled "The site says:"
  (serif italic, in quotes, plain text), then "Paid to"/"Limit", the trust checkbox, Cancel (secondary,
  narrower) and Pay (primary, wider, with the amount). Focus, Tab trap, Escape and the Pay `aria-label` are
  behaviour: keep them.

## Frame (`apps/web/src/components`)

- `Shell`: banner, then a letterhead header (coin mark + "Penny" in the serif, hairline under it).
  From `sm` (640 px) the nav sits in the header; the active item is `ink` 600 with a copper underline that
  scales in from the left. Below `sm` the nav is a fixed bottom tab bar (four drawn icons, 1.6 stroke, labels
  always shown, 64 px tall, safe-area padded); the active tab is copper with a copper bar on its top edge.
  `main` reserves room for the bar.
- `Page`: one serif `h1` per route (`text-title`) and `space-y-6` content; the section plays
  `animate-page-in` on arrival.
- `Link`: unchanged behaviour (real `<a href>`, in-app navigation on plain left click).
- Mark: `apps/web/public/penny-mark.svg` (favicon) and the inline `Mark` in `Shell`: a copper coin with a
  struck rim and a P drawn as a path.

## Motion rules

What moves, and only this:

1. **Page arrival**: the route's section fades in and rises 6 px (280 ms, ease-out). Once per navigation.
2. **Approval sheet**: backdrop fades in; the sheet slides up from the bottom edge on phones, or rises 12 px
   and scales from 0.985 on wider screens (360 ms, ease-out). This is the one authored moment: a payment is
   being asked for.
3. **Cap meter**: the fill grows from zero on mount (700 ms) and animates width when the value changes.
4. **Navigation indicator**: the copper underline/bar scales in on the current tab (280 ms).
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
- Focus: a 2 px copper outline, 2 px offset, `:focus-visible` only, everywhere (base styles). Don't remove it.
- Touch targets ≥ 44 px (buttons, tabs, the trust checkbox row).
- Icons are `aria-hidden`; every control has a text name.
- Only one `nav[aria-label="Main"]` is visible at a time (the other is `display: none`).

## Do / Don't

Do

- Put the amount first and biggest; then who gets it; then why.
- Use the serif for money and page titles only.
- Separate rows with hairlines; align figures right with tabular numbers.
- Say status as a word ("Paid", "Failed") with a small mark.
- Keep merchant text in its labelled well, plain text, quoted.
- Check 375 px and desktop for every screen, and reduced motion.

Don't

- Gradients, glass, glows, coloured shadows, emoji, decorative illustrations, stripes.
- Pills for status, rounded "pill" progress bars, tinted icon chips, cards of icon + heading + text.
- A second accent colour, or copper on non-interactive decoration.
- Coloured side borders thicker than 1 px on cards or alerts.
- Eyebrow labels above headings, section numbers, slogans.
- Remote fonts, icons, images or scripts (nothing leaves the device).
- `dangerouslySetInnerHTML`, or showing merchant text as if Penny said it.
- Animating numbers, or any motion that loops.
