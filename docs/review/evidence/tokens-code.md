# Design tokens, as written in code

Facts only. Counts come from the code at commit 600da367 (2026-12-17). Nothing here is a rating.

## How the counts were made

Counting style, repeatable in one line: `grep -rEo --include=*.ts --include=*.tsx -e '(^|[^A-Za-z0-9_-])text-sm($|[^A-Za-z0-9_-])' src | grep -v '\.test\.' | wc -l`.

- Scope: the 790 `.ts` and `.tsx` files under `src/` that are not tests. CSS files are read separately.
- The class counts in this file are token counts. A Node script cut every quoted string in those files into words, removed comments, stripped variant prefixes (`md:`, `hover:`, `dark:` and so on) and counted each word. The grep line above is the plain way to repeat a count; it runs a little higher because it also sees class names in places that are not strings. Four spot checks, token count against grep: `text-sm` 1721 and 1728, `text-xs` 564 and 570, `font-semibold` 1030 and 1032, `rounded-xl` 317 and 319.
- "Files" means distinct files that hold at least one use.
- Compiled values (rem and pixel sizes, shadow strings, ease curves) were read from the built stylesheet `dist/assets/index-BZN7DJ4W.css`. `dist/` is ignored by git and was built on 2026-12-18 05:12. Where a value is a Tailwind default, the text says so.
- Color tables were produced by a small CSS reader that lists every custom property per block in `src/index.css`. A blank cell means that block does not set the token, so the value comes from the nearest block that does.

## Where tokens are defined

| File | What it holds |
|---|---|
| `src/index.css` (1321 lines) | `@theme` (4 brand colors), `@theme inline` (129 entries: 118 color utilities, 7 radius, 4 font), `:root` (134 custom properties), `.dark` (31), new look light (47), new look dark (63, screens only), live scope (43, plus 2 for dark mode), scholastic scope (44), heritage scope (11, plus 9 for dark mode), a control reset block for heritage (18 light, 8 dark), two alias blocks (45 tone shades, 26 shadcn names), focus rules, ring ground rules, dark mode line rules, reduced motion rule, a block for browsers without `color-mix`. |
| `src/styles/homeHeritage.css` (83 lines) | Fraunces font face, `--font-fraunces` on `:root`, `--hh-*` tokens on `[data-home-heritage]`, `.hh-head`. Imported by `index.css`. |
| `src/styles/themes/heritage.css` (53 lines) | Font tokens for the heritage scope (`--font-display`, `--font-text`, `--font-accent` all point at the site sans), `.small-caps`, `.font-accent` reset. Loaded on demand by `ThemeScope`. |
| `src/styles/themes/live.css` (21 lines) | Imports Barlow Condensed and Barlow. Loaded on demand. |
| `src/styles/themes/scholastic.css` (60 lines) | Baloo 2 and Nunito font faces, fallback faces, heading rule. Loaded on demand. |
| `src/App.css` | Empty (0 lines). |
| `src/lib/brand.ts` | `LCA` object (navy `#1a2744`, gold `#c8a94a`, cream `#f4f4f0`), `GOLD_BUTTON`, `ACTION_SIZE`, `ADMIN_SCROLL` class strings. |
| `src/lib/themeScopes.ts` | No color values. Defines scope names `base`, `heritage`, `live`, `scholastic`, the heritage routes (6 paths, 7 with the Champions tab), `ALWAYS_BASE_PREFIXES` (6 paths), `routeScope()`, nesting rule (one level only; base inside heritage). `SCOPE_FACES` lists 3 font shorthands for scholastic. |
| `src/lib/colorScheme.ts` | Appearance choice (System, Light, Dark), `.dark` class on the page root, `PREPAINT_SCRIPT` (holds `#131c31`), `theme-color` handling. |
| `index.html` | Two `theme-color` meta tags: `#1a2744` for light, `#131c31` for dark. No font links; no stylesheet links. |
| `components.json` | shadcn setup: style `default`, `baseColor` `slate`, `cssVariables` true, `tailwind.config` empty. |
| Tailwind config | None. Tailwind 4 reads `@import "tailwindcss"` in `index.css` and the `@tailwindcss/vite` plugin. `tw-animate-css` and `shadcn/tailwind.css` are also imported. `@source not` excludes `docs`, `test`, `scripts` and root `*.md` files. |
| `src/lib/features.ts` | Switch `newLook` (true) decides whether the new look blocks apply. `src/main.tsx` sets `data-look="new"` on the page root when it is on. |

Three layers of the same names exist in `index.css`:

1. Today's look: the `:root` values and the stock shadcn `.dark` block. They apply only when `newLook` is off. `newLook` is true, so they are the fallback for any token a new look block does not set.
2. The new look, light: `:root[data-look="new"]` (and a `[data-theme=""]` copy inside other scopes).
3. The new look, dark: `:root[data-look="new"].dark`, inside `@media screen` only, so a printed page takes the light values.

Scopes are set with `data-theme` on a container by `ThemeScope`: `heritage` (six pages), `live` (live event pages; always dark on screen), `scholastic` (not drawn while `newScholastic` is false), and `""` for base inside heritage.

## (a) Color tokens

### Brand palette (`@theme`, same in every look and in dark mode)

| Token (utility name) | Value | Used for (from the file's comments) |
|---|---|---|
| `--color-lca-navy` (`bg-lca-navy`, `text-lca-navy`) | `#1a2744` | Older name for the brand navy. |
| `--color-lca-gold` (`bg-lca-gold`, `text-lca-gold`, `border-lca-gold`) | `#c8a94a` | Rules, seals, fills under navy text. Contrast against white 2.28 to 1, so the file says gold is an accent only on light grounds. |
| `--color-lca-cream` | `#f4f4f0` | Section and email grounds. Read as `text-lca-cream` for the rook in the header. |
| `--color-brand-navy` | `#1a2744` | "The navy that stays navy": no look and no dark mode redefines it. Used for navy bands, heroes, selected controls, and navy text on gold. |

Counts of these utilities in `src`: `bg-brand-navy` 131 uses (86 files), `bg-lca-gold` 78 (60), `border-lca-gold` 71 (52), `text-brand-navy` 63 (50), `text-lca-gold` 55 (20), `bg-lca-gold/90` 47 (38), `border-brand-navy` 34 (20), `bg-lca-gold/10` 23, `border-lca-gold/50` 20, `bg-lca-gold/20` 19, `bg-lca-gold/15` 15. `bg-lca-navy`, `text-lca-navy` and the other `lca-navy` forms: 0 uses. 668 uses in total across the brand classes (`lca-gold`, `brand-navy`, `lca-cream`) in 151 files.

### Utility names created from tokens (`@theme inline`)

118 `--color-*` entries map a utility name to a token. Groups: the shadcn names (`background`, `foreground`, `card`, `popover`, `primary`, `secondary`, `muted`, `accent`, `destructive`, `border`, `input`, `ring`, each with `-foreground` where one exists; `chart-1` to `chart-5`; 8 sidebar names); the semantic names (`ground`, `surface`, `surface-2`, `raised`, `ink`, `ink-muted`, `hairline`, `field`, `ok`, `bad`, `gold`, `gold-ink`, `gold-on-dark`, `gold-ink-badge`, `gold-ink-badge-club`, `gold-on-dark-badge`, `focus`, `on-navy`, `on-navy-muted`, `line-on-navy`); 16 status names (`status-open`, `status-open-tint` and so on for 8 statuses); the tone shades (`ok-50` to `ok-950`, `ok-green-*`, `bad-*`, `warn-*`, `warn-yellow-*`, `info-*`, `info-purple-*`, `info-banner`, `quiet-100`, `quiet-600`); `facebook-link`, `mark-warn`, `mark-ok`, `ok-fill`, `muted-on-light`, `veil-on-light`.

Use counts of the main token classes in `src`. The exact class counts under any variant prefix; forms with an opacity suffix such as `text-ink/70` are separate classes and are not added in:

| Class family | Uses | Files |
|---|---|---|
| `text-ink` | 1729 | 358 |
| `text-muted-foreground` | 1152 | 222 |
| `text-ink-muted` | 293 | 107 |
| `bg-card` | 259 | 153 |
| `border-hairline` | 220 | 106 |
| `border-border` | 234 | 88 |
| `bg-background` | 209 | 114 |
| `ring-focus` | 203 | 86 |
| `text-destructive` | 201 | 101 |
| `bg-surface` | 153 | 81 |
| `bg-muted` | 152 | 84 |
| `text-gold-ink` | 115 | 52 |
| `bg-surface-2` | 97 | 54 |
| `text-ok` | 57 | 35 |
| `text-white` (all opacities) | 236 for `text-white` alone | 105 |
| Tailwind palette colors with a number (`bg-emerald-500/20`, `text-red-300` and so on) | 32 in total | 6 files |
| Arbitrary color utilities such as `bg-[#9b1c1c]` or `bg-[var(--logo-badge)]` | 16 | 11 |

### Token tables

Columns: `today :root` is the value with newLook off and the fallback for blank cells. `today .dark` is the stock shadcn dark block. `new light` and `new dark` are the new look. The others are scopes. The last column is a `var()` the new look gives every scope.

#### Shadcn base tokens (neutral greys; in the new look these are re-pointed at the semantic tokens) (32)

| token | today :root | today .dark | new light | new dark | live | live in dark mode | scholastic | heritage light | heritage dark | alias (new look, every scope) |
|---|---|---|---|---|---|---|---|---|---|---|
| `--background` | `oklch(1 0 0)` | `oklch(0.145 0 0)` |  |  |  |  |  |  |  | `var(--ground)` |
| `--foreground` | `oklch(0.145 0 0)` | `oklch(0.985 0 0)` |  |  |  |  |  |  |  | `var(--ink)` |
| `--card` | `oklch(1 0 0)` | `oklch(0.205 0 0)` |  |  |  |  |  |  |  | `var(--surface)` |
| `--card-foreground` | `oklch(0.145 0 0)` | `oklch(0.985 0 0)` |  |  |  |  |  |  |  | `var(--ink)` |
| `--popover` | `oklch(1 0 0)` | `oklch(0.205 0 0)` |  |  |  |  |  |  |  | `var(--raised)` |
| `--popover-foreground` | `oklch(0.145 0 0)` | `oklch(0.985 0 0)` |  |  |  |  |  |  |  | `var(--ink)` |
| `--primary` | `oklch(0.205 0 0)` | `oklch(0.922 0 0)` |  |  |  |  |  |  |  | `var(--ink)` |
| `--primary-foreground` | `oklch(0.985 0 0)` | `oklch(0.205 0 0)` |  |  |  |  |  |  |  | `var(--ground)` |
| `--secondary` | `oklch(0.97 0 0)` | `oklch(0.269 0 0)` |  |  |  |  |  |  |  | `var(--surface-2)` |
| `--secondary-foreground` | `oklch(0.205 0 0)` | `oklch(0.985 0 0)` |  |  |  |  |  |  |  | `var(--ink)` |
| `--muted` | `oklch(0.97 0 0)` | `oklch(0.269 0 0)` |  |  |  |  |  |  |  | `var(--surface-2)` |
| `--muted-foreground` | `oklch(0.556 0 0)` | `oklch(0.708 0 0)` |  |  |  |  |  |  |  | `var(--ink-muted)` |
| `--accent` | `oklch(0.97 0 0)` | `oklch(0.269 0 0)` |  |  |  |  |  |  |  | `var(--surface-2)` |
| `--accent-foreground` | `oklch(0.205 0 0)` | `oklch(0.985 0 0)` |  |  |  |  |  |  |  | `var(--ink)` |
| `--destructive` | `oklch(0.577 0.245 27.325)` | `oklch(0.704 0.191 22.216)` |  |  |  |  |  |  |  | `var(--bad)` |
| `--border` | `oklch(0.922 0 0)` | `oklch(1 0 0 / 10%)` |  |  |  |  |  |  |  | `var(--hairline)` |
| `--input` | `oklch(0.922 0 0)` | `oklch(1 0 0 / 15%)` |  |  |  |  |  |  |  | `var(--field)` |
| `--ring` | `oklch(0.708 0 0)` | `oklch(0.556 0 0)` |  |  |  |  |  |  |  | `var(--focus)` |
| `--chart-1` | `oklch(0.87 0 0)` | `oklch(0.87 0 0)` |  |  |  |  |  |  |  |  |
| `--chart-2` | `oklch(0.556 0 0)` | `oklch(0.556 0 0)` |  |  |  |  |  |  |  |  |
| `--chart-3` | `oklch(0.439 0 0)` | `oklch(0.439 0 0)` |  |  |  |  |  |  |  |  |
| `--chart-4` | `oklch(0.371 0 0)` | `oklch(0.371 0 0)` |  |  |  |  |  |  |  |  |
| `--chart-5` | `oklch(0.269 0 0)` | `oklch(0.269 0 0)` |  |  |  |  |  |  |  |  |
| `--radius` | `0.625rem` |  |  |  |  |  |  |  |  |  |
| `--sidebar` | `oklch(0.985 0 0)` | `oklch(0.205 0 0)` |  |  |  |  |  |  |  | `var(--surface-2)` |
| `--sidebar-foreground` | `oklch(0.145 0 0)` | `oklch(0.985 0 0)` |  |  |  |  |  |  |  | `var(--ink)` |
| `--sidebar-primary` | `oklch(0.205 0 0)` | `oklch(0.488 0.243 264.376)` |  |  |  |  |  |  |  | `var(--ink)` |
| `--sidebar-primary-foreground` | `oklch(0.985 0 0)` | `oklch(0.985 0 0)` |  |  |  |  |  |  |  | `var(--ground)` |
| `--sidebar-accent` | `oklch(0.97 0 0)` | `oklch(0.269 0 0)` |  |  |  |  |  |  |  | `var(--surface)` |
| `--sidebar-accent-foreground` | `oklch(0.205 0 0)` | `oklch(0.985 0 0)` |  |  |  |  |  |  |  | `var(--ink)` |
| `--sidebar-border` | `oklch(0.922 0 0)` | `oklch(1 0 0 / 10%)` |  |  |  |  |  |  |  | `var(--hairline)` |
| `--sidebar-ring` | `oklch(0.708 0 0)` | `oklch(0.556 0 0)` |  |  |  |  |  |  |  | `var(--focus)` |

#### Semantic tokens: grounds, ink, lines, gold, focus (21)

| token | today :root | today .dark | new light | new dark | live | live in dark mode | scholastic | heritage light | heritage dark | alias (new look, every scope) |
|---|---|---|---|---|---|---|---|---|---|---|
| `--ground` | `oklch(1 0 0)` |  | `#fff` | `#131c31` | `#070b14` |  | `#fffaf1` | `#fff` | `#131c31` |  |
| `--surface` | `#fff` |  | `#fff` | `#1a2540` | `#0e1526` |  | `#fff` | `#fff` | `#1a2540` |  |
| `--surface-2` | `oklch(0.97 0 0)` |  | `#f7f8fa` | `#1f2b4b` | `#070b14` |  | `#fffaf1` | `#f7f8fa` | `#1f2b4b` |  |
| `--raised` | `oklch(1 0 0)` |  | `#fff` | `#243253` | `#1a2744` |  | `#fff` | `#fff` | `#243253` |  |
| `--ink` | `#1a2744` |  | `#1a2744` | `#e4e8f1` | `#f3f5f9` |  | `#1a2744` | `#1a2744` | `#e4e8f1` |  |
| `--ink-muted` | `oklch(0.556 0 0)` |  | `#5b6478` | `#a6b1c8` | `#8e9ab2` |  | `#4f5b75` | `#5b6478` | `#a6b1c8` |  |
| `--hairline` | `oklch(0.922 0 0)` |  | `#e5e7ed` | `#7686aa` | `rgb(255 255 255 / 8%)` | `#7686aa` | `#efe5cf` | `#e5e7ed` | `#7686aa` |  |
| `--field` | `oklch(0.922 0 0)` |  | `#7c8496` | `#8392b5` | `#5f6d89` | `#8392b5` | `#7c8496` | `#7c8496` | `#8392b5` |  |
| `--gold` | `#c8a94a` |  | `#c8a94a` |  | `#c8a94a` |  | `#c8a94a` |  |  |  |
| `--gold-ink` | `#c8a94a` |  | `#866a1e` | `#d8bf6a` | `#c8a94a` |  | `#866a1e` | `#866a1e` | `#d8bf6a` |  |
| `--gold-on-dark` | `#c8a94a` |  | `#c8a94a` |  | `#c8a94a` |  | `#c8a94a` |  |  |  |
| `--gold-ink-badge` | `#7a5c00` |  | `#705718` | `#d8bf6a` | `#c8a94a` |  | `#705718` |  |  |  |
| `--gold-ink-badge-club` | `#8a6d1f` |  | `#705718` | `#d8bf6a` | `#c8a94a` |  | `#705718` |  |  |  |
| `--gold-on-dark-badge` | `#f0d07a` |  |  |  |  |  |  |  |  |  |
| `--focus` | `color-mix(in oklab, var(--ring) 50%, transparent)` |  | `#1a2744` | `#c8a94a` | `#c8a94a` |  | `#1a2744` |  |  |  |
| `--border-width` | `1px` |  |  | `2px` |  |  |  |  |  |  |
| `--on-navy` | `#fff` |  |  | `#fff` |  |  |  |  |  |  |
| `--on-navy-muted` | `rgb(255 255 255 / 70%)` |  |  | `#c4ccdf` |  |  |  |  |  |  |
| `--line-on-navy` | `rgb(255 255 255 / 20%)` |  |  | `#7686aa` |  |  |  |  |  |  |
| `--gold-line` | `rgb(200 169 74 / 50%)` |  |  | `#a89040` |  |  |  |  |  |  |
| `--gold-hi` |  |  |  |  | `#e5c768` |  |  |  |  |  |

#### Status tag tokens (open, soon, full, waitlist, closed, live, partner, lca) and their dark lines (20)

| token | today :root | today .dark | new light | new dark | live | live in dark mode | scholastic | heritage light | heritage dark | alias (new look, every scope) |
|---|---|---|---|---|---|---|---|---|---|---|
| `--status-open` | `oklch(43.2% 0.095 166.913)` |  | `#047857` | `#5be0a3` | `#34d399` |  | `#047857` |  |  |  |
| `--status-open-tint` | `oklch(95% 0.052 163.051)` |  | `#e8f5ef` | `#12362d` | `#0e1526` |  | `#e8f5ef` |  |  |  |
| `--status-soon` | `#7a5c00` |  | `#705718` | `#e9cf78` | `#f3f5f9` |  | `#705718` |  |  |  |
| `--status-soon-tint` | `color-mix(in oklab, #c8a94a 20%, transparent)` |  | `#fbf7e9` | `#3a3219` | `#1a2744` |  | `#fbf7e9` |  |  |  |
| `--status-full` | `oklch(50.5% 0.213 27.518)` |  | `#c0362c` | `#ff9a9a` | `#c8a94a` |  | `#c0362c` |  |  |  |
| `--status-full-tint` | `oklch(93.6% 0.032 17.717)` |  | `#fdeeec` | `#4a1d24` | `#0e1526` |  | `#fdeeec` |  |  |  |
| `--status-waitlist` | `oklch(50.5% 0.213 27.518)` |  | `#c0362c` | `#ff9a9a` | `#c8a94a` |  | `#c0362c` |  |  |  |
| `--status-waitlist-tint` | `oklch(93.6% 0.032 17.717)` |  | `#fdeeec` | `#4a1d24` | `#0e1526` |  | `#fdeeec` |  |  |  |
| `--status-closed` | `oklch(0.556 0 0)` |  | `#5b6478` | `#a6b1c8` | `#8e9ab2` |  | `#5b6478` |  |  |  |
| `--status-closed-tint` | `oklch(0.97 0 0)` |  | `#f7f8fa` | `#243253` | `#0e1526` |  | `#f7f8fa` |  |  |  |
| `--status-live` | `oklch(50.5% 0.213 27.518)` |  | `#fff` | `#fff` | `#070b14` |  | `#fff` |  |  |  |
| `--status-live-tint` | `oklch(93.6% 0.032 17.717)` |  | `#c0362c` | `#c0362c` | `#ff4757` |  | `#c0362c` |  |  |  |
| `--status-partner` | `oklch(42.4% 0.199 265.638)` |  | `#1a2744` | `#d3dcf2` | `#a7b0c2` |  | `#1a2744` |  |  |  |
| `--status-partner-tint` | `oklch(97% 0.014 254.604)` |  | `#eef1f6` | `#2d4070` | `#0e1526` |  | `#eef1f6` |  |  |  |
| `--status-lca` | `#1a2744` |  | `#fff` | `#131c31` | `#070b14` |  | `#fff` |  |  |  |
| `--status-lca-tint` | `color-mix(in oklab, #c8a94a 20%, transparent)` |  | `#1a2744` | `#c8a94a` | `#c8a94a` |  | `#1a2744` |  |  |  |
| `--status-open-line` |  |  |  | `#34a373` |  |  |  |  |  |  |
| `--status-soon-line` |  |  |  | `#b39a38` |  |  |  |  |  |  |
| `--status-full-line` |  |  |  | `#e06b73` |  |  |  |  |  |  |
| `--status-partner-line` |  |  |  | `#8a9dd0` |  |  |  |  |  |  |

#### Other single tokens (20)

| token | today :root | today .dark | new light | new dark | live | live in dark mode | scholastic | heritage light | heritage dark | alias (new look, every scope) |
|---|---|---|---|---|---|---|---|---|---|---|
| `--ok` | `oklch(43.2% 0.095 166.913)` |  | `#047857` | `#5be0a3` | `#34d399` |  | `#047857` |  |  |  |
| `--bad` | `oklch(0.577 0.245 27.325)` |  | `#c0362c` | `#ff9a9a` | `#ff6b6b` |  | `#c0362c` |  |  |  |
| `--font-mono-face` | `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace` |  | `'Geist Mono Variable', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace` |  |  |  |  |  |  |  |
| `--info-banner` | `#1e4d7b` |  |  |  |  |  |  |  |  | `var(--status-partner)` |
| `--facebook-link` | `#1668d8` |  | `#1668d8` | `#93c5ff` | `#4599ff` |  | `#1668d8` |  |  |  |
| `--mark-warn` | `oklch(92.4% 0.12 95.746)` |  | `#fee685` | `#464643` | `#3d3a2f` |  | `#fee685` |  |  |  |
| `--mark-ok` | `oklch(90.5% 0.093 164.15)` |  | `#bcf7db` | `#2a5459` | `#184543` |  | `#bcf7db` |  |  |  |
| `--ok-fill` | `oklch(59.6% 0.145 163.225)` |  | `#047857` | `#08865c` |  |  |  |  |  |  |
| `--muted-on-light` | `oklch(0.556 0 0)` |  | `#5b6478` |  |  |  |  |  |  |  |
| `--veil-on-light` | `oklch(0.97 0 0)` |  | `#f7f8fa` |  |  |  |  |  |  |  |
| `--hero-search-bg` |  |  | `#fff` | `var(--surface)` |  |  |  |  |  |  |
| `--hero-search-ink` |  |  | `#5a6275` | `var(--ink-muted)` |  |  |  |  |  |  |
| `--hero-search-field-ink` |  |  | `#1a2744` | `var(--ink)` |  |  |  |  |  |  |
| `--hero-search-edge` |  |  | `transparent` | `rgb(255 255 255 / 0.55)` |  |  |  |  |  |  |
| `--hero-search-button` |  |  | `#1a2744` | `#c8a94a` |  |  |  |  |  |  |
| `--hero-search-button-ink` |  |  | `#fff` | `#1a2744` |  |  |  |  |  |  |
| `--logo-badge` |  |  | `transparent` | `#fff` |  |  |  |  |  |  |
| `--logo-badge-pad` |  |  | `0` | `0.375rem` |  |  |  |  |  |  |
| `--font-sans` |  |  |  |  | `'Barlow', 'Geist Variable', sans-serif` |  |  |  |  |  |
| `--font-heading` |  |  |  |  | `'Barlow Condensed', 'Barlow', 'Geist Variable', sans-serif` |  |  |  |  |  |

#### Tone shades (ok, bad, warn, info, quiet) (44)

| token | today :root | today .dark | new light | new dark | live | live in dark mode | scholastic | heritage light | heritage dark | alias (new look, every scope) |
|---|---|---|---|---|---|---|---|---|---|---|
| `--ok-50` | `oklch(97.9% 0.021 166.113)` |  |  |  |  |  |  |  |  | `var(--status-open-tint)` |
| `--ok-100` | `oklch(95% 0.052 163.051)` |  |  |  |  |  |  |  |  | `var(--status-open-tint)` |
| `--ok-200` | `oklch(90.5% 0.093 164.15)` |  |  |  |  |  |  |  |  | `var(--status-open-tint)` |
| `--ok-500` | `oklch(69.6% 0.17 162.48)` |  |  |  |  |  |  |  |  | `var(--ok)` |
| `--ok-600` | `oklch(59.6% 0.145 163.225)` |  |  |  |  |  |  |  |  | `var(--ok)` |
| `--ok-700` | `oklch(50.8% 0.118 165.612)` |  |  |  |  |  |  |  |  | `var(--ok)` |
| `--ok-900` | `oklch(37.8% 0.077 168.94)` |  |  |  |  |  |  |  |  | `var(--ok)` |
| `--ok-950` | `oklch(26.2% 0.051 172.552)` |  |  |  |  |  |  |  |  | `var(--ok)` |
| `--ok-green-50` | `oklch(98.2% 0.018 155.826)` |  |  |  |  |  |  |  |  | `var(--status-open-tint)` |
| `--ok-green-100` | `oklch(96.2% 0.044 156.743)` |  |  |  |  |  |  |  |  | `var(--status-open-tint)` |
| `--ok-green-200` | `oklch(92.5% 0.084 155.995)` |  |  |  |  |  |  |  |  | `var(--status-open-tint)` |
| `--ok-green-500` | `oklch(72.3% 0.219 149.579)` |  |  |  |  |  |  |  |  | `var(--ok)` |
| `--ok-green-600` | `oklch(62.7% 0.194 149.214)` |  |  |  |  |  |  |  |  | `var(--ok)` |
| `--ok-green-700` | `oklch(52.7% 0.154 150.069)` |  |  |  |  |  |  |  |  | `var(--ok)` |
| `--ok-green-800` | `oklch(44.8% 0.119 151.328)` |  |  |  |  |  |  |  |  | `var(--ok)` |
| `--bad-50` | `oklch(97.1% 0.013 17.38)` |  |  |  |  |  |  |  |  | `var(--status-full-tint)` |
| `--bad-100` | `oklch(93.6% 0.032 17.717)` |  |  |  |  |  |  |  |  | `var(--status-full-tint)` |
| `--bad-200` | `oklch(88.5% 0.062 18.334)` |  |  |  |  |  |  |  |  | `var(--status-full-tint)` |
| `--bad-500` | `oklch(63.7% 0.237 25.331)` |  |  |  |  |  |  |  |  | `var(--bad)` |
| `--bad-700` | `oklch(50.5% 0.213 27.518)` |  |  |  |  |  |  |  |  | `var(--bad)` |
| `--bad-800` | `oklch(44.4% 0.177 26.899)` |  |  |  |  |  |  |  |  | `var(--bad)` |
| `--bad-900` | `oklch(39.6% 0.141 25.723)` |  |  |  |  |  |  |  |  | `var(--bad)` |
| `--warn-50` | `oklch(98.7% 0.022 95.277)` |  |  |  |  |  |  |  |  | `var(--status-soon-tint)` |
| `--warn-100` | `oklch(96.2% 0.059 95.617)` |  |  |  |  |  |  |  |  | `var(--status-soon-tint)` |
| `--warn-200` | `oklch(92.4% 0.12 95.746)` |  |  |  |  |  |  |  |  | `var(--status-soon-tint)` |
| `--warn-300` | `oklch(87.9% 0.169 91.605)` |  |  |  |  |  |  |  |  | `var(--status-soon-tint)` |
| `--warn-600` | `oklch(66.6% 0.179 58.318)` |  |  |  |  |  |  |  |  | `var(--status-soon)` |
| `--warn-700` | `oklch(55.5% 0.163 48.998)` |  |  |  |  |  |  |  |  | `var(--status-soon)` |
| `--warn-800` | `oklch(47.3% 0.137 46.201)` |  |  |  |  |  |  |  |  | `var(--status-soon)` |
| `--warn-900` | `oklch(41.4% 0.112 45.904)` |  |  |  |  |  |  |  |  | `var(--status-soon)` |
| `--warn-950` | `oklch(27.9% 0.077 45.635)` |  |  |  |  |  |  |  |  | `var(--status-soon)` |
| `--warn-yellow-50` | `oklch(98.7% 0.026 102.212)` |  |  |  |  |  |  |  |  | `var(--status-soon-tint)` |
| `--warn-yellow-100` | `oklch(97.3% 0.071 103.193)` |  |  |  |  |  |  |  |  | `var(--status-soon-tint)` |
| `--warn-yellow-200` | `oklch(94.5% 0.129 101.54)` |  |  |  |  |  |  |  |  | `var(--status-soon-tint)` |
| `--warn-yellow-700` | `oklch(55.4% 0.135 66.442)` |  |  |  |  |  |  |  |  | `var(--status-soon)` |
| `--warn-yellow-800` | `oklch(47.6% 0.114 61.907)` |  |  |  |  |  |  |  |  | `var(--status-soon)` |
| `--info-50` | `oklch(97% 0.014 254.604)` |  |  |  |  |  |  |  |  | `var(--status-partner-tint)` |
| `--info-100` | `oklch(93.2% 0.032 255.585)` |  |  |  |  |  |  |  |  | `var(--status-partner-tint)` |
| `--info-200` | `oklch(88.2% 0.059 254.128)` |  |  |  |  |  |  |  |  | `var(--status-partner-tint)` |
| `--info-800` | `oklch(42.4% 0.199 265.638)` |  |  |  |  |  |  |  |  | `var(--status-partner)` |
| `--info-purple-100` | `oklch(94.6% 0.033 307.174)` |  |  |  |  |  |  |  |  | `var(--status-partner-tint)` |
| `--info-purple-800` | `oklch(43.8% 0.218 303.724)` |  |  |  |  |  |  |  |  | `var(--status-partner)` |
| `--quiet-100` | `oklch(96.7% 0.003 264.542)` |  |  |  |  |  |  |  |  | `var(--status-closed-tint)` |
| `--quiet-600` | `oklch(44.6% 0.03 256.802)` |  |  |  |  |  |  |  |  | `var(--status-closed)` |

#### Map tokens (12)

| token | today :root | today .dark | new light | new dark | live | live in dark mode | scholastic | heritage light | heritage dark | alias (new look, every scope) |
|---|---|---|---|---|---|---|---|---|---|---|
| `--map-water` | `#d4e0eb` |  |  | `#0c1426` |  |  |  |  |  |  |
| `--map-water-edge` | `#97afc5` |  |  | `#5a76a6` |  |  |  |  |  |  |
| `--map-abroad` | `#e3dfd4` |  |  | `#17223b` |  |  |  |  |  |  |
| `--map-land` | `#ece8de` |  |  | `#1f2c4a` |  |  |  |  |  |  |
| `--map-state` | `#fbfaf6` |  |  | `#2b3c63` |  |  |  |  |  |  |
| `--map-state-edge` | `#1a2744` |  |  | `#d8bf6a` |  |  |  |  |  |  |
| `--map-parish` | `#d9d1bf` |  |  | `#4d5f89` |  |  |  |  |  |  |
| `--map-state-line` | `#9d9586` |  |  | `#8d9bbb` |  |  |  |  |  |  |
| `--map-state-name` | `#5f5b53` |  |  | `#b4bfd6` |  |  |  |  |  |  |
| `--map-town-dot` | `#1a2744` |  |  | `#d8bf6a` |  |  |  |  |  |  |
| `--map-town-name` | `#2b3549` |  |  | `#eef1f7` |  |  |  |  |  |  |
| `--map-halo` | `#fbfaf6` |  |  | `#1f2c4a` |  |  |  |  |  |  |

#### Scope-only colors: live broadcast (5)

| token | today :root | today .dark | new light | new dark | live | live in dark mode | scholastic | heritage light | heritage dark | alias (new look, every scope) |
|---|---|---|---|---|---|---|---|---|---|---|
| `--live` |  |  |  |  | `#ff4757` |  |  |  |  |  |
| `--live-strong` |  |  |  |  | `#c81e32` |  |  |  |  |  |
| `--win` |  |  |  |  | `#34d399` |  |  |  |  |  |
| `--loss` |  |  |  |  | `#ff6b6b` |  |  |  |  |  |
| `--draw` |  |  |  |  | `#a7b0c2` |  |  |  |  |  |

#### Scope-only colors: scholastic hues and tiles (9)

| token | today :root | today .dark | new light | new dark | live | live in dark mode | scholastic | heritage light | heritage dark | alias (new look, every scope) |
|---|---|---|---|---|---|---|---|---|---|---|
| `--gold-tile` |  |  |  |  |  |  | `#fdf1cc` |  |  |  |
| `--coral` |  |  |  |  |  |  | `#b23e1a` |  |  |  |
| `--coral-tile` |  |  |  |  |  |  | `#ffe4da` |  |  |  |
| `--mint` |  |  |  |  |  |  | `#1f7a55` |  |  |  |
| `--mint-tile` |  |  |  |  |  |  | `#dcf5e9` |  |  |  |
| `--sky` |  |  |  |  |  |  | `#2563c9` |  |  |  |
| `--sky-tile` |  |  |  |  |  |  | `#e3eeff` |  |  |  |
| `--grape` |  |  |  |  |  |  | `#6a3fc1` |  |  |  |
| `--grape-tile` |  |  |  |  |  |  | `#eee6ff` |  |  |  |

#### Scope-only colors: heritage (2)

| token | today :root | today .dark | new light | new dark | live | live in dark mode | scholastic | heritage light | heritage dark | alias (new look, every scope) |
|---|---|---|---|---|---|---|---|---|---|---|
| `--baize` |  |  |  |  |  |  |  | `#2d5a45` |  |  |
| `--claret` |  |  |  |  |  |  |  | `#8a2b38` |  |  |

Notes on the tables:

- Map tokens are set on `:root` with no look condition, so the "today" values are also the new light values. Dark mode values are in the new dark block.
- `--font-sans` and `--font-heading` in the live column are scope overrides for fonts; the full font list is in section (b).
- `--chart-1` to `--chart-5` are five neutral greys with identical values in light and dark. No file in `src` reads a chart token (`bg-chart-*`, `text-chart-*` or `var(--chart-*)`: 0 matches).
- The grade band colors are the scholastic hues `--coral`, `--mint`, `--sky`, `--grape` and their tiles, set only inside `[data-theme="scholastic"]`. `src/areas/events/scholasticGuide.ts` lists four bands: K-5 coral, 6-8 mint, 9-12 sky, K-12 grape. They are read as `var(--${hue})` in `ScholasticParents.tsx` and `HonorRollByBand.tsx`, which are drawn only by the new Scholastic page (`newScholastic` false). `ScopeFixturePage.tsx` also reads `--coral-tile` and the others.
- `bg-gold-tile` is written once, in `src/areas/events/components/DayTimeline.tsx`. `@theme inline` has no `--color-gold-tile` entry, and the built stylesheet holds 0 matches for `bg-gold-tile`.
- Dark mode lines: in the new dark look every `border` class draws at `--border-width` (2px), and 27 border class names (white, ink, brand navy, gold and tone borders, with hover forms) are remapped to `--line-on-navy`, `--hairline`, `--field`, `--gold-line` and the four `--status-*-line` values. Seven `text-white` opacity classes (30, 40, 45, 50, 55, 60 and 65 percent) are remapped to `--on-navy-muted`. These are rules inside `@layer utilities` in `index.css`.
- Values written for browsers without `color-mix`: 12 token class rules (`.bg-ink\/5` and others) plus 2 hover forms, and `--status-soon-tint`, `--status-lca-tint` and `--focus` as plain hex, all inside `@supports not (color: color-mix(...))`.

### Home page heritage tokens (`src/styles/homeHeritage.css`)

Set on `[data-home-heritage]` (used by the tucked masthead and colophon footer, neither of which is drawn at current switch values).

| Token | Light | Dark |
|---|---|---|
| `--hh-bg` | `#fbfaf6` | `#11151f` |
| `--hh-bg2` | `#f3efe4` | `#181d2a` |
| `--hh-card` | `#ffffff` | `#181d2a` |
| `--hh-ink` | `#1a2744` | `#ede7d9` |
| `--hh-mute` | `#5d6272` | `#aaa497` |
| `--hh-line` | `#e2dccb` | `#2f3442` |
| `--hh-acc` | `#c8a94a` | `#d9bf73` |
| `--hh-acct` | `#8a6d1e` | `#d9bf73` |
| `--hh-btn` | `#1a2744` | `#d9bf73` |
| `--hh-btn-ink` | `#ffffff` | `#11151f` |
| `--hh-gold-btn` | `#c8a94a` | (not set) |
| `--hh-gold-btn-ink` | `#1a2744` | (not set) |
| `--hh-hero` | `#0d1322` | `#0b0e15` |

Use in code: `text-(--hh-mute)` 6 uses, `border-(--hh-ink)` 4, `bg-(--hh-bg2)` 2, `text-(--hh-acct)` 2, `text-(--hh-ink)` 1, in `Masthead.tsx` (10), `AppearanceControl.tsx` (3) and `ColophonFooter.tsx` (2).

### Other custom properties set or read in code (not in the token blocks)

| Name | Where set | Meaning in the file |
|---|---|---|
| `--header-h` | written to the page root by the bars (`useHeaderHeight`) | Height of the sticky header. Read 26 times as `var(--header-h, ...)` for scroll padding, loading height and hero padding. Fallbacks written: `64px`, `4rem`, `4.0625rem`, `0px`. |
| `--bottom-chrome-h` | written by `BottomDock` | Height of the phone tab bar. Read 10 times. |
| `--row-tint`, `--table-pin` | `src/components/ui/table.tsx` | Row tint and pinned column width. |
| `--hero-photo-band` | set in `components/home/HomeHero.tsx` on the photo | Read 6 times. |
| `--sheet-low`, `--sheet-top` | `components/layout/MobileMenu.tsx` and `areas/clubs/components/ClubDirectory.tsx` | `--sheet-low` read 3 times, `--sheet-top` 1. |
| `--bar-extra` | `areas/admin/newsletter/FootBar.tsx` | Set with `setProperty`, read once in a class. |
| `--radix-select-*` | Radix | Read in `ui/select.tsx` (4 uses). |
| `--font-fraunces` | `homeHeritage.css` on `:root` | `'Fraunces Variable', 'Fraunces Fallback', Georgia, serif`. Read 6 times in code. |

### (h) Hard coded colors in `.ts` and `.tsx`

Search: a hex pattern (`#` plus 3, 4, 6 or 8 hex digits, not followed by a letter, digit, dash or underscore, and not preceded by `&`), after comments were removed, in `src` outside `src/lib/brand.ts` (its 3 hex values are the `LCA` palette). `rgb()` and `rgba()` were counted the same way.

- Hex values: 122 uses, 49 distinct colors (after treating `#fff` and `#ffffff` as one), in 39 files. 18 of the 122 are in `src/pages/fixtures/` (test fixture pages). 14 sit inside a Tailwind arbitrary class such as `bg-[#f3eedc]`; the other 108 are in strings, style objects or SVG text.
- Functional colors: 38 uses of `rgba(...)` (36) and `rgb(...)` (2), 30 distinct, in 11 files. 7 uses of `color-mix(...)` in 6 files (3 live table files, `ui/button.tsx`, `ui/table.tsx` and the scope fixture page). Files with the most hex values: `areas/clubs/clubMap.ts` 11, `components/home/HomeHero.tsx` 11, `pages/AdminEmailPage.tsx` 10, `areas/clubs/components/LCAMap.tsx` 9, `pages/fixtures/HomeDoorsFixturePage.tsx` 7, `components/home/SponsorPanel.tsx` 6, `components/search/HomeSearchBand.tsx` 6, `pages/fixtures/HomeTopFixturePage.tsx` 6.

Top 25 distinct hex values:

| rank | value | uses | files | sample file |
|---|---|---|---|---|
| 1 | `#ffffff` (written as `#FFFFFF`, `#ffffff`, `#fff`) | 27 | 15 | `areas/admin/SponsorsSettings.tsx` |
| 2 | `#1a2744` (written as `#1A2744`, `#1a2744`) | 12 | 9 | `areas/admin/SponsorsSettings.tsx` |
| 3 | `#c8a94a` (written as `#c8a94a`, `#C8A94A`) | 7 | 6 | `areas/clubs/previews.ts` |
| 4 | `#e2c873` | 6 | 4 | `areas/admin/SitePhotosManager.tsx` |
| 5 | `#3a3f4b` | 5 | 2 | `areas/admin/newsletter/SidePreview.tsx` |
| 6 | `#f2efe6` | 4 | 4 | `areas/clubs/clubMap.ts` |
| 7 | `#2563eb` | 3 | 2 | `areas/clubs/components/ClubSvgMap.tsx` |
| 8 | `#866a1e` | 3 | 3 | `areas/clubs/directoryPins.ts` |
| 9 | `#0d1322` (written as `#0D1322`, `#0d1322`) | 3 | 3 | `components/home/HomeHero.tsx` |
| 10 | `#1877f2` | 3 | 2 | `components/layout/Footer.tsx` |
| 11 | `#dfe4ef` | 2 | 2 | `areas/admin/SitePhotosManager.tsx` |
| 12 | `#9b1c1c` | 2 | 2 | `areas/admin/components/AdminAnnouncementPanel.tsx` |
| 13 | `#1e4d7b` | 2 | 2 | `areas/admin/components/AdminAnnouncementPanel.tsx` |
| 14 | `#555555` (written as `#555`) | 2 | 1 | `areas/clubs/components/LCAMap.tsx` |
| 15 | `#0b0e15` | 2 | 2 | `components/home/HomeHero.tsx` |
| 16 | `#fbfaf6` | 2 | 2 | `components/layout/MobileMenu.tsx` |
| 17 | `#e0ddd5` | 2 | 1 | `pages/AdminEmailPage.tsx` |
| 18 | `#444444` (written as `#444`) | 2 | 1 | `pages/AdminEmailPage.tsx` |
| 19 | `#1f2a44` | 2 | 1 | `pages/fixtures/ScannerFixturePage.tsx` |
| 20 | `#8a8f99` | 2 | 1 | `pages/fixtures/ScannerFixturePage.tsx` |
| 21 | `#525252` | 1 | 1 | `areas/admin/SponsorsSettings.tsx` |
| 22 | `#efd98a` | 1 | 1 | `areas/admin/newsletter/LetterEditor.tsx` |
| 23 | `#f4f2ec` | 1 | 1 | `areas/clubs/clubMap.ts` |
| 24 | `#5b6272` | 1 | 1 | `areas/clubs/clubMap.ts` |
| 25 | `#eeeadf` | 1 | 1 | `areas/clubs/clubMap.ts` |

Hex values used once (29) or twice (10), with their files:

| Value | Uses | Files |
|---|---|---|
| `#dfe4ef` | 2 | `areas/admin/SitePhotosManager.tsx`, `components/home/topStyle.ts` |
| `#9b1c1c` | 2 | `areas/admin/components/AdminAnnouncementPanel.tsx`, `components/AnnouncementBanner.tsx` |
| `#1e4d7b` | 2 | `areas/admin/components/AdminAnnouncementPanel.tsx`, `components/AnnouncementBanner.tsx` |
| `#555555` | 2 | `areas/clubs/components/LCAMap.tsx` |
| `#0b0e15` | 2 | `components/home/HomeHero.tsx`, `components/home/heroLook.ts` |
| `#fbfaf6` | 2 | `components/layout/MobileMenu.tsx`, `pages/fixtures/ScannerFixturePage.tsx` |
| `#e0ddd5` | 2 | `pages/AdminEmailPage.tsx` |
| `#444444` | 2 | `pages/AdminEmailPage.tsx` |
| `#1f2a44` | 2 | `pages/fixtures/ScannerFixturePage.tsx` |
| `#8a8f99` | 2 | `pages/fixtures/ScannerFixturePage.tsx` |
| `#525252` | 1 | `areas/admin/SponsorsSettings.tsx` |
| `#efd98a` | 1 | `areas/admin/newsletter/LetterEditor.tsx` |
| `#f4f2ec` | 1 | `areas/clubs/clubMap.ts` |
| `#5b6272` | 1 | `areas/clubs/clubMap.ts` |
| `#eeeadf` | 1 | `areas/clubs/clubMap.ts` |
| `#bfd4e6` | 1 | `areas/clubs/clubMap.ts` |
| `#6b8fae` | 1 | `areas/clubs/clubMap.ts` |
| `#e4dfd2` | 1 | `areas/clubs/clubMap.ts` |
| `#ebe7dc` | 1 | `areas/clubs/clubMap.ts` |
| `#8a90a0` | 1 | `areas/clubs/clubMap.ts` |
| `#8a6d1f` | 1 | `areas/clubs/components/LCAMap.tsx` |
| `#94a3b8` | 1 | `areas/events/components/AgendaList.tsx` |
| `#000000` | 1 | `areas/live/components/QrCode.tsx` |
| `#f0d9b5` | 1 | `areas/scanner/components/reviewClasses.ts` |
| `#b58863` | 1 | `areas/scanner/components/reviewClasses.ts` |
| `#f1dc9a` | 1 | `components/home/HomeHero.tsx` |
| `#aab4c8` | 1 | `components/home/HomeHero.tsx` |
| `#cfd6e4` | 1 | `components/home/topStyle.ts` |
| `#f3eedc` | 1 | `components/layout/AboutMenu.tsx` |
| `#705718` | 1 | `components/layout/AboutMenu.tsx` |
| `#5a6275` | 1 | `components/search/HomeSearchBand.tsx` |
| `#131c31` | 1 | `lib/colorScheme.ts` |
| `#aaaaaa` | 1 | `pages/AdminEmailPage.tsx` |
| `#999999` | 1 | `pages/AdminEmailPage.tsx` |
| `#5d6272` | 1 | `pages/fixtures/HomeDoorsFixturePage.tsx` |
| `#8a6d1e` | 1 | `pages/fixtures/HomeDoorsFixturePage.tsx` |
| `#2f3442` | 1 | `pages/fixtures/HomeDoorsFixturePage.tsx` |
| `#2b5ba8` | 1 | `pages/fixtures/HomeTopFixturePage.tsx` |
| `#b0452f` | 1 | `pages/fixtures/HomeTopFixturePage.tsx` |

Functional colors (`rgba` and `rgb`), by count:

| Value | Uses | Files |
|---|---|---|
| `rgba(0,0,0,0.45)` | 2 | `areas/admin/components/ConfirmDialog.tsx`, `DirectorsModal.tsx` |
| `rgb(255 255 255 / 0.07)` | 2 | `areas/clubs/components/ClubCover.tsx` |
| `rgba(13,19,34,0.4)` | 2 | `components/home/HomeHero.tsx`, `heroLook.ts` |
| `rgba(13,19,34,0.76)`, `rgba(13,19,34,0.8)`, `rgba(13,19,34,0.54)`, `rgba(11,14,21,0.8)`, `rgba(11,14,21,0.54)` | 2 each | `components/home/heroLook.ts` |
| 15 more distinct `rgba(13,19,34,N)` and `rgba(11,14,21,N)` scrim values (11 with a fixed alpha, 4 with a computed alpha) | 1 each | `heroLook.ts`, `HomeHero.tsx`, `TrustLine.tsx`, `lib/sitePhotos.ts` |
| `rgba(200,169,74,${opacity})`, `rgba(${r},${g},${b},${opacity})` | 1 each | `areas/clubs/clubColors.ts` |
| `rgba(26, 39, 68, 0.75)` | 1 | `areas/scanner/components/BoardAtMove.tsx` |
| `rgba(200,169,74,0.18)`, `rgba(226,200,115,0.45)` | 1 each | `components/home/HomeHero.tsx` |
| `rgba(255,255,255,0.7)`, `rgba(255,255,255,${alpha})` | 1 each | `components/home/SponsorPanel.tsx`, `components/home/topStyle.ts` |

Other hard coded color facts:

- Inline `style={{ color: ... }}` or `background` values with a hex: `HomeHero.tsx` (`#AAB4C8`, `#F1DC9A`), `TrustRight.tsx` (`#C8A94A`), `SponsorPanel.tsx`, `HomeSearchBand.tsx` (`#1A2744`, `#5A6275`), `AdminEmailPage.tsx` (email preview styles with `Georgia, serif`), `SponsorsSettings.tsx`, `SitePhotosManager.tsx`.
- Brand blue of Facebook `#1877F2` is typed in `components/layout/Footer.tsx` (3 uses, today's footer). The token `--facebook-link` (`#1668d8` light, `#93c5ff` dark) is used elsewhere (1 class use, `text-facebook-link`).
- Announcement banner reds and blues are typed twice: `#9b1c1c` and `#1e4d7b` in `components/AnnouncementBanner.tsx` and in `areas/admin/components/AdminAnnouncementPanel.tsx`. The token `--info-banner` holds `#1e4d7b` in today's look.
- Club map colors typed in `areas/clubs/clubMap.ts` (11 values, among them `#f2efe6` land paper, used with a token description in `index.css` as "the club map's paper").
- The scanner board squares `#f0d9b5` and `#b58863` in `areas/scanner/components/reviewClasses.ts`.
- `#000000` once, in the QR code (`areas/live/components/QrCode.tsx`).

### Palette classes outside the tokens

`bg-emerald-500/20` 4, `text-emerald-300` 4, `bg-red-500/20` 2, `text-red-300` 2, `bg-blue-500/20` 2, `text-blue-200` 2, `border-gray-300` 2, `bg-slate-400` 2, and 12 others at 1 each: 32 uses in 6 files (mostly `StatusBadge.tsx` tone pills for navy grounds).

## (b) Fonts

| Family | Where loaded | Weights and axes loaded | What uses it |
|---|---|---|---|
| Geist Variable (`--font-sans`, `html { font-family }`) | `@import "@fontsource-variable/geist"` in `src/index.css` | Variable weight 100 to 900, normal style. 5 `@font-face` blocks by script: cyrillic-ext, cyrillic, vietnamese, latin-ext, latin (each with its own unicode range). | Every page: `html { @apply font-sans }`. `--font-heading` points at `--font-sans`, so `font-heading` is Geist unless a scope changes it. |
| Geist Mono Variable (`--font-mono` reads `--font-mono-face`) | `@import "@fontsource-variable/geist-mono"` in `src/index.css` | Variable weight 100 to 900. 6 blocks: cyrillic-ext, cyrillic, symbols2, vietnamese, latin-ext, latin. | `font-mono` class, 68 uses in 31 files (live results and standings tables, `ResultCell`, `FilterChip` counts, scanner cheat sheet, `AnnualMeetingPage`, `SeriesStandingsPage`). Under new look `--font-mono-face` starts with Geist Mono; with the look off it is the device monospace stack only. |
| Instrument Serif (`--font-accent`) | `@import "@fontsource/instrument-serif/400.css"` in `src/index.css` | Weight 400, normal. 2 blocks: latin-ext, latin. | The `font-accent` class: 0 uses in `src`. `themes/heritage.css` has rules for `.font-accent`. The stylesheet is loaded on every page. |
| Fraunces Variable (`--font-fraunces`, `--hh-font-head`) | `@font-face` in `src/styles/homeHeritage.css`, which `index.css` imports; file `@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2` | Variable weight 100 to 900, latin only, with a Georgia based fallback face (`size-adjust: 104%`). | `FamilyHeader.tsx` (the association name), `MobileMenu.tsx` (sheet bar name), `components/home/` (`homeType.ts` `DISPLAY`, `SideCard.tsx` `HOME_HEADING`, `topStyle.ts`, `bandsStyle.ts`, `ClubsMapBand.tsx`), and the `hh-head` class in `Masthead.tsx` and `ColophonFooter.tsx`. Headings are weight 600 with line height 1.1 and letter spacing `-0.01em` in those strings. |
| Barlow Condensed (`--font-heading` in live scope) | `@import "@fontsource/barlow-condensed/{500,600,700,800}.css"` in `src/styles/themes/live.css`, loaded when a live scope draws | 500, 600, 700, 800, normal. 3 subsets each (vietnamese, latin-ext, latin). | Live scope headings: `font-heading` 15 uses in 11 files (`TvBoard`, `TournamentStandingsPage`, `TournamentTvPage`, `PairingsList`, `ResultsTable`, `SeriesStandingsPage`, `MyBoardCard`, `LivePairingsPage`, and three event page blocks). |
| Barlow (`--font-sans` in live scope) | `@import "@fontsource/barlow/{400,500,600}.css"` in `themes/live.css` | 400, 500, 600, normal. 3 subsets each. | Body text inside a live scope. |
| Baloo 2 Variable (`--font-heading` in scholastic scope) | `@font-face` in `src/styles/themes/scholastic.css` | Variable weight 400 to 800, latin only; fallback face "Baloo 2 Fallback" (`size-adjust: 94%`). | `h1`, `h2`, `h3` and `.font-heading` inside a scholastic scope. Not drawn while `newScholastic` is false. |
| Nunito Variable (`--font-sans` in scholastic scope) | `@font-face` in `themes/scholastic.css` | Variable weight 200 to 1000, latin only; fallback face "Nunito Fallback" (`size-adjust: 101%`). | Body text inside a scholastic scope. |
| System stacks | `index.css` | `--font-serif`: `ui-serif, Georgia, Cambria, "Times New Roman", Times, serif`. | `font-serif` 6 uses in 5 files (admin photo manager, newsletter editor, club announce panel, draft words, `ChampionsBand`). `font-sans` written as a class: 12 uses in 6 files (mostly newsletter preview parts). |
| Georgia and `system-ui` typed in code | `AdminEmailPage.tsx` (`Georgia, serif`), `areas/clubs/components/LCAMap.tsx` (`system-ui, -apple-system, sans-serif`), `MapSurface.tsx` (`inherit`), fixtures | | |

How fonts reach the page: no `<link>` to a font host and no Google Fonts in `index.html`. All faces come from `@fontsource` packages through CSS `@import`, so the files are served from the site's own build (woff2 and woff pairs in `dist/assets`). The main stylesheet holds Geist, Geist Mono, Instrument Serif and Fraunces. The live stylesheet chunk holds Barlow and Barlow Condensed. The scholastic stylesheet chunk holds Baloo 2 and Nunito.

`font-display: swap` is set on the three `@font-face` rules written by hand (Fraunces, Baloo 2, Nunito) and in the `@fontsource` files.

## (c) Type scale

### Named size classes (Tailwind defaults; no custom `--text-*` values)

| Class | Size and line height (compiled) | Uses | Files |
|---|---|---|---|
| `text-xs` | 0.75rem (12 px), line height 1.333 times the size | 564 | 163 |
| `text-sm` | 0.875rem (14 px), 1.429 | 1721 | 373 |
| `text-base` | 1rem (16 px), 1.5 | 324 | 160 |
| `text-lg` | 1.125rem (18 px), 1.556 | 164 | 118 |
| `text-xl` | 1.25rem (20 px), 1.4 | 118 | 72 |
| `text-2xl` | 1.5rem (24 px), 1.333 | 101 | 72 |
| `text-3xl` | 1.875rem (30 px), 1.2 | 54 | 38 |
| `text-4xl` | 2.25rem (36 px), 1.111 | 20 | 17 |
| `text-5xl` | 3rem (48 px), line height 1 | 2 | 2 |
| `text-6xl` | 3.75rem (60 px), line height 1 | 1 | 1 |
| `text-7xl` and larger | | 0 | 0 |
| All named sizes | | 3069 | 427 |

The body has no size rule in `index.css` (`body { @apply bg-background text-foreground }`, `html { @apply font-sans }`), so unstyled text is the browser default.

### Arbitrary size classes (`text-[Npx]` and `text-[Nrem]`)

576 uses in 125 files, 38 distinct sizes: 33 in pixels (563 uses) and 5 in rem (13 uses). In addition: 5 `clamp()` sizes, 1 use each (`text-[clamp(16px,2.4vw,27px)]`, `text-[clamp(10px,1.3vw,14px)]`, `text-[clamp(9px,1vw,11px)]` and two with `calc` inside `clamp`), and 2 `text-[GrayText]` color uses that are not sizes.

| Size | Uses | Files | Size | Uses | Files |
|---|---|---|---|---|---|
| `text-[15px]` | 199 | 52 | `text-[19px]` | 7 | 7 |
| `text-[11px]` | 104 | 49 | `text-[36px]` | 7 | 4 |
| `text-[10px]` | 51 | 24 | `text-[30px]` | 6 | 5 |
| `text-[13px]` | 49 | 26 | `text-[0.90625rem]` | 5 | 3 |
| `text-[28px]` | 23 | 11 | `text-[12.5px]` | 5 | 5 |
| `text-[17px]` | 19 | 15 | `text-[40px]` | 5 | 4 |
| `text-[14.5px]` | 17 | 7 | `text-[11.5px]` | 5 | 4 |
| `text-[32px]` | 10 | 4 | `text-[9px]` | 4 | 4 |
| `text-[23px]` | 10 | 8 | `text-[0.9375rem]` | 4 | 3 |
| `text-[13.5px]` | 9 | 7 | `text-[15.5px]` | 4 | 4 |

The other 18 sizes each have 1 to 4 uses (for example `text-[12px]` 4, `text-[34px]` 4, `text-[16px]` 3, `text-[14px]` 3, `text-[21px]` 3, `text-[44px]` 2, `text-[22px]` 2, `text-[0.8125rem]` 2, and one each of 56, 52, 26, 24, 20, 18, 17.5, 10.5 px and `0.875rem`, `0.8rem`).

### Font weight classes

| Class | Uses | Files |
|---|---|---|
| `font-semibold` | 1030 | 339 |
| `font-medium` | 640 | 235 |
| `font-bold` | 429 | 206 |
| `font-normal` | 62 | 37 |
| `font-extrabold` | 5 | 4 |
| `font-black` | 1 | 1 |
| `font-thin`, `font-extralight`, `font-light` | 0 | 0 |
| Total | 2167 | 425 |

Weight values written as numbers or in CSS: 400 to 800 and 100 to 900 ranges only in font faces; `max-[600px]:!font-black` once in `HomeHero.tsx`.

### Line height and letter spacing

- Named line heights (Tailwind defaults): `leading-snug` 69 uses (44 files; 1.375), `leading-relaxed` 56 (27; 1.625), `leading-tight` 55 (26; 1.25), `leading-none` 30 (21; 1), `leading-normal` 8 (8; 1.5), `leading-6` 3, `leading-4` 2, `leading-7` 2, `leading-5` 1, `leading-8` 1.
- Arbitrary line heights: `leading-[1.3]` 8, `[1.35]` 5, `[1.1]` 4, `[1.08]` 3, `[1.45]` 2, `[1.62]` 2, `[1.2]` 2, `[1.12]` 2, and `[1.05]`, `[1.04]`, `[1.4]`, `[17px]`, `[18px]` once each. Total of all `leading-*` classes: 260 uses in 111 files, 23 distinct.
- Letter spacing named (Tailwind defaults): `tracking-wide` 57 (39 files; 0.025em), `tracking-tight` 29 (25; -0.025em), `tracking-wider` 15 (11; 0.05em), `tracking-widest` 10 (9; 0.1em), `tracking-normal` 1 (0).
- Letter spacing arbitrary: `tracking-[0.1em]` 15, `[-0.01em]` 6, `[0.08em]` 5, `[-0.015em]` 4, `[-0.005em]` 3, `[0.18em]` 2, and `[0.12em]`, `[0.16em]`, `[0.04em]`, `[-0.03em]`, `[-0.02em]` once each. Total of all `tracking-*` classes: 152 uses in 93 files, 16 distinct.
- Other text classes: `uppercase` 98 (65 files), `tabular-nums` 94 (47), `truncate` 58 (26), `italic` 22 (17), `line-clamp-2` 11, `line-clamp-1` 6, `line-clamp-3` 6, `capitalize` 5, `text-balance` 5, `line-clamp-4` 1.
- Custom text rules in `src/styles/themes/heritage.css`: `.small-caps` (0.85em, 0.07em tracking, uppercase). Small caps style labels written as classes (`uppercase` plus a `tracking-*` class plus text of 13 px or less): 69 strings in 50 files.

## (d) Spacing

- Spacing scale: Tailwind's `--spacing: 0.25rem` (compiled). No custom spacing tokens, no `--spacing-*` entries.
- Padding classes (uses, with the most common values; each value is in rem steps of 0.25 unless it is in brackets):
  - `p-*` 530 uses: `p-4` 150, `p-5` 100, `p-6` 92, `p-3` 82, `p-1` 24, `p-2` 22, `p-0` 19.
  - `px-*` 1539: `px-3` 484, `px-4` 403, `px-6` 224, `px-2` 158, `px-2.5` 74, `px-5` 54, `px-1` 25, `px-1.5` 24, `px-3.5` 21, `px-10` 14, `px-[18px]` 12, `px-7` 11.
  - `py-*` 1109: `py-2` 295, `py-1.5` 125, `py-3` 107, `py-0.5` 101, `py-1` 89, `py-2.5` 74, `py-8` 70, `py-10` 59, `py-12` 54, `py-6` 44, `py-4` 34, `py-16` 14.
  - `pt-*` 163: `pt-4` 28, `pt-2` 28, `pt-3` 18, `pt-6` 16, `pt-1` 14. `pb-*` 123: `pb-1` 23, `pb-4` 19, `pb-3` 17, `pb-2` 16. `pl-*` 96: `pl-6` 17, `pl-5` 16, `pl-8` 11. `pr-*` 82: `pr-2` 32, `pr-1` 16, `pr-3` 12.
- Gap classes: `gap-2` 579, `gap-3` 327, `gap-4` 145, `gap-1` 143, `gap-1.5` 143, `gap-6` 50, `gap-2.5` 33, `gap-8` 23. `gap-x-*` 149 (`gap-x-4` 43, `gap-x-3` 38, `gap-x-2` 22, `gap-x-6` 15). `gap-y-*` 96 (`gap-y-1` 44, `gap-y-2` 23, `gap-y-0.5` 10, `gap-y-3` 7).
- Stack spacing: `space-y-*` 671 uses (`space-y-2` 158, `space-y-3` 116, `space-y-1` 108, `space-y-4` 106, `space-y-1.5` 92, `space-y-6` 34, `space-y-8` 22). `space-x-*` 1 use.
- Margin classes: `mt-*` 1582 (`mt-2` 300, `mt-1` 288, `mt-4` 271, `mt-3` 254, `mt-0.5` 113, `mt-6` 99, `mt-1.5` 70, `mt-5` 62, `mt-8` 28). `mb-*` 372 (`mb-4` 92, `mb-2` 76, `mb-3` 65, `mb-6` 34, `mb-1` 29, `mb-5` 20). `mx-auto` 278. `ml-*` 91 (`ml-2` 29, `ml-auto` 23). `mr-*` 87 (`mr-1.5` 47, `mr-2` 14, `mr-1` 13). Negative margins appear 9 times as `-my-3` and a few others.
- Arbitrary spacing: 119 uses in 44 files of `p`, `m`, `gap` or `space` with a bracket value. Most common: `mt-[3px]` 13, `px-[18px]` 12, `pt-[calc(var(--header-h,4rem)+0.75rem)]` 6, `px-[11px]` 6, `pb-[env(safe-area-inset-bottom)]` 4, `mt-[9px]` 4, `mb-[3px]` 4, `py-[34px]` 4, `pt-[env(safe-area-inset-top)]` 3.
- Width and height arbitrary values (`w-[..]`, `h-[..]`, `min-h-[..]`, `min-w-[..]`, `max-h-[..]`): 240 uses in 115 files. Most common: `min-h-[50px]` 11, `min-h-[52px]` 9, `min-h-[46px]` 7, `w-[min(28rem,100%)]` 5, `w-[calc(100%-2rem)]` 5, `h-[var(--hero-photo-band)]` 5, `h-[420px]` 4, `h-[480px]` 3, `max-h-[70vh]` 4. Separately, `size-[..]` has 23 uses of `size-[18px]` and a few others.
- Tap target convention: `min-h-11` (44 px) appears in 591 strings in 260 files; `h-11` in 72 strings in 37 files; `size-11` has 28 uses in 25 files.
- Page column: the strings `mx-auto max-w-6xl px-6` (68), `mx-auto max-w-6xl px-4 sm:px-6` (21), `mx-auto max-w-6xl` (9), `mx-auto max-w-6xl px-4` (6) and a few others. There is no shared page container class and the Tailwind `container` class is used 0 times. `PageHero` draws its own column (`max-w-6xl px-6`, or `max-w-[1480px] px-4 sm:px-6` when `wide`).
- Max width classes: 381 uses in 204 files, 36 distinct. Compiled widths: `max-w-6xl` is 72rem (1152 px), `max-w-3xl` 48rem, `max-w-2xl` 42rem, `max-w-md` 28rem. Counts: `max-w-6xl` 139 (85 files), `max-w-3xl` 37 (28), `max-w-full` 24, `max-w-md` 24 (22), `max-w-2xl` 22 (15), `max-w-none` 17, `max-w-4xl` 15 (8), `max-w-xl` 13, `max-w-lg` 12, `max-w-sm` 11, `max-w-5xl` 6, `max-w-prose` 6, `max-w-xs` 5, `max-w-7xl` 2. Arbitrary: 48 uses, 22 distinct, for example `max-w-[1198px]` 9 (3 files), `max-w-[1120px]` 8 (7), `max-w-[1200px]` 5, `max-w-[240px]` 4, `max-w-[1480px]` 3, `max-w-[1320px]` 1, `max-w-[8in]` and `max-w-[8.5in]` for print.

## (e) Radii

Tokens (`src/index.css`): `--radius: 0.625rem`. `@theme inline` redefines the named steps from it: `--radius-sm` = 0.6 of `--radius`, `--radius-md` 0.8, `--radius-lg` 1.0, `--radius-xl` 1.4, `--radius-2xl` 1.8, `--radius-3xl` 2.2, `--radius-4xl` 2.6.

| Class | Compiled value | Uses | Files |
|---|---|---|---|
| `rounded-sm` | 0.375rem (6 px) | 49 | 39 |
| `rounded` (bare) | 0.25rem (4 px), Tailwind's own, not from the token | 24 | 18 |
| `rounded-md` | 0.5rem (8 px) | 383 | 176 |
| `rounded-lg` | 0.625rem (10 px) | 383 | 178 |
| `rounded-xl` | 0.875rem (14 px) | 317 | 175 |
| `rounded-2xl` | 1.125rem (18 px) | 18 | 13 |
| `rounded-3xl`, `rounded-4xl` | 1.375rem, 1.625rem | 0 | 0 |
| `rounded-full` | 2147483647px | 223 | 112 |
| `rounded-none` | 0 | 5 | 4 |

- Side forms (`rounded-t-xl` 8, `rounded-b-none` 3, `rounded-t-md` 3, `rounded-t-[18px]` 2, and 8 single uses): 24 uses in 19 files.
- Arbitrary radii: 60 uses in 27 files, 13 distinct. `rounded-[10px]` 32 (18 files), `rounded-[14px]` 8 (4 files), `rounded-[1px]` 4, `rounded-[9px]` 3, `rounded-[2px]` 2, `rounded-t-[18px]` 2, and one each of `[36px]`, `[18px]`, `[3px]`, `[14px]` top only, `b-[3px]`.
- All `rounded*` classes: 1482 uses in 385 files, 30 distinct.
- Button sizes in `ui/button.tsx` use `rounded-lg` (base), and `rounded-[min(var(--radius-md),10px)]` or `rounded-[min(var(--radius-md),12px)]` for xs, sm and icon sizes. `var(--radius-md)` is read in 4 places in code.

## (f) Shadows

No custom `--shadow-*` tokens. Compiled values are Tailwind defaults:

| Class | Value | Uses | Files |
|---|---|---|---|
| `shadow-xs` | `0 1px 2px 0 #0000000d` | 4 | 3 |
| `shadow` (bare) and `shadow-sm` | `0 1px 3px 0 #0000001a, 0 1px 2px -1px #0000001a` | 5 and 153 | 4 and 88 |
| `shadow-md` | `0 4px 6px -1px #0000001a, 0 2px 4px -2px #0000001a` | 26 | 21 |
| `shadow-lg` | `0 10px 15px -3px #0000001a, 0 4px 6px -4px #0000001a` | 23 | 23 |
| `shadow-xl` | `0 20px 25px -5px #0000001a, 0 8px 10px -6px #0000001a` | 17 | 16 |
| `shadow-2xl` | `0 25px 50px -12px #00000040` | 3 | 2 |
| `shadow-none` | none | 2 | 2 |

- All `shadow*` classes: 255 uses in 146 files, 22 distinct.
- Arbitrary shadows: 22 uses in 12 files, 14 distinct. Drop shadows: `shadow-[0_-6px_14px_rgba(16,24,43,0.07)]` 2, `shadow-[0_-10px_30px_rgba(16,24,43,0.25)]` 2, `shadow-[0_1px_3px_rgb(0_0_0/0.25)]` 2, `shadow-[0_-10px_28px_rgba(16,24,43,0.10)]`, `shadow-[0_18px_40px_rgba(16,24,43,0.14)]`, `shadow-[0_-4px_16px_rgba(0,0,0,0.12)]`, `shadow-[0_100vh_0_100vh_var(--ground)]`, `shadow-[0_0_0_2px_white]`. Inset lines used as borders or accents: `shadow-[inset_4px_0_0_var(--gold-ink)]` 2, `shadow-[inset_8px_0_0_var(--gold-ink)]` 2, `shadow-[inset_0_-2px_0_var(--gold-on-dark)]` 2 (header section current mark), `shadow-[inset_0_-1px_0_currentColor]` 2 (header section hover mark), `shadow-[inset_-1px_0_0_var(--border)]` 2 (pinned table column edge), `shadow-[inset_2px_0_0_var(--color-lca-gold)]` 1.
- Ring classes used as part of the look: `ring-3` 211 (88 files), `ring-2` 64 (46), `ring-1` 12 (9), `ring-offset-2` 27 (25), `ring-offset-background` 14, `ring-black/5` 6, `ring-lca-gold` 5, `ring-white` 4.
- Dark mode status tags add `box-shadow: inset 0 0 0 1px var(--status-*-line)` in `index.css` (4 rules).

## (g) Breakpoints

- Tailwind defaults (compiled): `sm` 40rem (640 px), `md` 48rem (768 px), `lg` 64rem (1024 px), `xl` 80rem (1280 px), `2xl` 96rem (1536 px). No custom `--breakpoint-*` entries.
- Variant uses in code: `sm:` 545 (172 files), `lg:` 262 (66), `md:` 65 (35), `xl:` 19 (7), `2xl:` 0. Max variants: `max-md:` 80 (8 files), `max-lg:` 53 (12), `max-sm:` 15 (7).
- Custom arbitrary breakpoints: 152 uses of `min-[...]` or `max-[...]`, 17 distinct, in 20 files.

| Variant | Uses | Files |
|---|---|---|
| `max-[600px]:` | 52 | 4 |
| `min-[601px]:` | 43 | 12 |
| `min-[901px]:` | 23 | 8 |
| `min-[1100px]:` | 8 | 3 |
| `max-[900px]:` | 6 | 1 |
| `max-[359px]:` | 4 | 1 |
| `max-[30rem]:`, `max-[480px]:`, `max-[374px]:`, `max-[360px]:`, `max-[900.5px]:` | 2 each | 1 to 2 |
| `max-[50.625rem]:`, `max-[810px]:`, `max-[18rem]:`, `min-[768px]:`, `min-[640px]:`, `min-[1200px]:` | 1 each | 1 |

- Container query variants: 83 uses, 15 distinct, in 10 files. Plain: `@3xl:` 16, `@xl:` 9, `@lg:` 1, `@max-3xl:` 13. Arbitrary: `@max-[59.375rem]:` 8, `@max-[950px]:` 8, `@max-[47.625rem]:` 6, `@max-[762px]:` 6, `@max-[18rem]:` 4, `@max-[45.5rem]:` 3, `@max-[728px]:` 3, `@max-[61.875rem]:` 2, `@max-[990px]:` 2, `@max-[68.625rem]:` 1, `@max-[1098px]:` 1.
- Breakpoints written in script (`matchMedia` and similar):
  - `(min-width: 1024px)` wide screen and `(min-width: 768px)` tablet in `src/hooks/useWideScreen.ts`; reflow fallback `(max-height: 479.98px), (max-width: 299.98px)`.
  - Masthead: `(min-width: 901px)` and `(min-width: 601px)` in `src/hooks/useMastheadForm.ts`.
  - Clubs: `(max-width: 1023.98px)` in `areas/clubs/narrowScreen.ts`; `PHONE_MAX = 639` in `DirectoryMap.tsx`; `(min-width: 64rem)` in `ClubEditor.tsx`, `MyRegionClubPage.tsx` and scanner `useReviewLayout.ts`.
  - Scanner capture: `(pointer: coarse)`.
  - `ScrollPanel` takes a media query string from its caller.
  - `prefers-reduced-motion: reduce` is read in 10 places; `prefers-color-scheme: dark` in `colorScheme.ts`.
- Other query kinds in the compiled stylesheet: `@media print` (2), `forced-colors: active` (2), `prefers-reduced-motion: reduce` (3), `@media screen` (6). `print:` variant 89 uses (35 files), `forced-colors:` 36 (8), `motion-reduce:` 9 (9), `dark:` 32 (13 files).

## (i) Focus ring, motion and z-index

### Focus ring

- One rule for the new look (`src/index.css`): `:root[data-look="new"] :focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }`, with Tailwind ring shadows set to none, so a control draws one ring.
- `--focus` values: light `#1a2744`; dark `#c8a94a`; live `#c8a94a`; scholastic `#1a2744`; today's look `color-mix(in oklab, var(--ring) 50%, transparent)`. Heritage keeps the base value.
- Ground attribute `data-ring-ground` (set on the header, footer, menus, search panel, banners): `navy` gives `#c8a94a`; `light` and `gold` give `#1a2744`; `light` in dark mode gives `#c8a94a`. Also: ring turns gold inside `.bg-brand-navy`, `.bg-lca-navy` and `[data-ground="dark"]` (and back to `--focus` inside `.bg-popover` or `.bg-surface` boxes there).
- Offsets drawn inside the control: skip link `-4px`, tab bar tabs `-4px`, menu sheet scroll panel and inset rows `-3px`, popover option buttons `-2px`.
- The router focus target `h1[tabindex="-1"]` and `#main-content` draw no ring.
- Component classes: `focus-visible:ring-3 focus-visible:ring-focus` is the shared string on `Button`, `FilterChip`, `Pager`, `ScrollPanel` and `Table` regions (`focus-visible:ring-3` 201 uses in 82 files; `focus-visible:ring-focus` 195 in 81). Older shadcn parts use another string: `focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2` (`Input`, `Textarea`, `Toggle`, `Tabs`; `focus-visible:ring-2` 32 uses in 24 files, `focus-visible:ring-ring` 29 in 22, `focus-visible:ring-offset-2` 23 in 21). `Select`, `Badge` and the dialog close mark use `focus:ring-2 focus:ring-ring focus:ring-offset-2`. Other counts: `outline-none` 265 uses (110 files), `focus-visible:outline-none` 37 (24), `focus:outline-none` 4, `focus-visible:outline-2` 5, `focus-visible:underline` 4, `has-[:focus-visible]:ring-2` 6.
- Variant totals: `focus-visible:` 577 uses in 110 files, `hover:` 585 in 234, `focus:` 62 in 14, `disabled:` 60 in 35, `aria-disabled:` 44 in 19.
- Base layer: `* { @apply border-border outline-ring/50 }`.
- `ring-focus` appears 203 times (86 files) as a class, and `ring-(--focus)` 3 times.

### Motion

- Default transition (Tailwind): duration 0.15 s (`--default-transition-duration`), curve `cubic-bezier(.4, 0, .2, 1)`. Other compiled curves: `--ease-in-out` `cubic-bezier(.4, 0, .2, 1)` and `--ease-out` `cubic-bezier(0, 0, .2, 1)`.
- Transition classes: `transition-colors` 125 (65 files), `transition-transform` 15, `transition-opacity` 10, `transition-none` 9, `transition-shadow` 4, `transition-all` 4. 167 in total in 81 files.
- Durations written in classes: `duration-200` 4, `duration-150` 2. Easing classes: `ease-in-out` 5, `ease-out` 2. Inline: `SponsorPanel.tsx` fades opacity with `FADE_MS`, `ease-out`; `MapPopover.tsx` has a late fade after an eased move of 340 ms.
- Animations: `animate-spin` 19 (14 files; `--animate-spin: spin 1s linear infinite`), `animate-in` 7, `animate-out` 4, `animate-none` 1, `animate-pulse` 0. Entry and exit helpers from `tw-animate-css` (`fade-in-0`, `zoom-in-95`, `slide-in-from-*` and so on) in 8 files: `ui/dialog.tsx`, `ui/select.tsx`, `MobileMenu.tsx`, `MapPopover.tsx`, `MemberCardQr.tsx`, `SuggestUpdateSheet.tsx`, `ClubFilters.tsx` and `RepRequestSheet.tsx`.
- `motion-reduce:` variant 9 uses. `index.css` rule under the new look: with `prefers-reduced-motion: reduce`, every element gets `animation-duration: 0s`, `transition-duration: 0s`, `animation-iteration-count: 1` and `scroll-behavior: auto`, all `!important`.
- Smooth scrolling is written 4 times (`behavior: 'smooth'` or `scroll-smooth`).
- `scroll-*` classes: 66 uses in 32 files (`scroll-mt-24` 26, `scroll-mt-20` 8, `scroll-mt-32` 4); `scroll-padding-top` from `--header-h` and `scroll-padding-bottom` from `--bottom-chrome-h` on `:root` in `index.css`.

### z-index

No z-index tokens. Class values in code (112 uses in 68 files, 18 distinct):

| Class | Uses | Files | Where it shows in the code |
|---|---|---|---|
| `z-50` | 28 | 24 | Headers (`FamilyHeader`, folded bar wrapper), `ui/dialog.tsx` overlay and content, `ui/select.tsx`, `MobileMenu`, `SearchPanel`, dropdown panels, `AboutMenu` |
| `z-30` | 13 | 13 | (not traced) |
| `z-10` | 13 | 11 | `ScrollPanel` sticky header and others |
| `z-[80]` | 9 | 4 | Admin newsletter overlays |
| `z-20` | 9 | 6 | `StaleFeedDot` panel |
| `z-40` | 7 | 6 | `BottomDock` |
| `-z-10`, `-z-20`, `-z-30` | 7, 5, 2 | | Negative layers (for example the home hero photo is `-z-20`) |
| `z-[90]` | 6 | 5 | Admin confirm dialogs in newsletter and member delete |
| `z-[1]` | 3 | 2 | Pinned table columns |
| `z-[70]` | 2 | 2 | `PeopleLetter`, `AdminNewsletterPage` |
| `z-auto` | 2 | 2 | |
| `z-[3]`, `z-[2]` | 2, 1 | 1 | Sticky table header cells (`ui/table.tsx`) |
| `z-[5]` | 1 | 1 | `areas/clubs/components/HelpMark.tsx` |
| `z-[60]` | 1 | 1 | Skip link in `App.tsx` |
| `z-[1100]` | 1 | 1 | `DirectoryMap.tsx` whole map button (the same file sets inline `zIndex` 10, 900 and 1000 on pins; `LCAMap.tsx` sets inline `zIndex: 1100`) |

Inline `zIndex` in style objects: 3 uses in `areas/clubs/components/DirectoryMap.tsx` and `LCAMap.tsx`.

### Other conventions in code

- Border width: 1 px by default; in the new dark look every `border` class draws at `--border-width` (2 px) through rules in `index.css`.
- Safe area: `env(safe-area-inset-*)` is read in class strings 22 times (header, dock, sheet), and the new look pads `body` left and right by the inset.
- `sr-only` 187 uses in 121 files; `not-sr-only` 4.
