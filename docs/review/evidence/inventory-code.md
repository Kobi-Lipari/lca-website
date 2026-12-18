# Shared front end components, as written in code

Facts only. Counts come from the code at commit 600da367 (2026-12-17). Nothing here is a rating.

## How the counts were made

- Scope: every `.ts` and `.tsx` file under `src/`, leaving out test files (`__tests__` folders and `*.test.*`). That is 790 files. Tests live outside `src` in `test/` and are not counted unless a row says so.
- "Files that import it" is the number of distinct files in `src` that import the component's file, through the `@/` alias or a relative path, including `lazy(() => import(...))`. It was worked out with a small Node script that resolves every import to a real file. It matches this one line for a spot check: `grep -rlE "from '@/components/ui/button'" src | wc -l` gives 170, the same as the script.
- "Tags" is the number of JSX opening tags of that name (for example `<Button`). It comes from a Node script that reads each tag to its closing bracket, so multi line tags count once. A plain `grep -c '<Button'` gives 583 against 582 from the script, because one match is in a comment.
- Class counts split every string literal in `src` on spaces and count tokens. A prefix such as `md:` or `hover:` is stripped before a token is counted unless the row says "with prefix". Comments are removed first.
- "Admin" means files under `src/areas/admin/` and `src/pages/Admin*`. "Fixtures" means `src/pages/fixtures/`. "Outside admin" means not admin and not fixtures.
- The repeatable one liner style is: `grep -rEo --include=*.tsx --include=*.ts -e "<pattern>" src | wc -l` for occurrences and `grep -rEl ... | wc -l` for files.

## Switch values that decide which version of a shared part is drawn

Values come from `src/lib/features.ts`. The file turns on a group of home page switches by itself when `homeV2` and `newLook` are both on (`homeV2Parts`), so the effective value is listed where it differs from the declared one.

| Switch | Value | Effect on what is in the tables |
|---|---|---|
| newLook | true | New look tokens apply (`data-look="new"` on the page root). |
| newNav | true | With newLook this makes `chromeOn()` true (`src/lib/nav.ts`). |
| navyFamily | true | `Navbar` draws `FamilyHeader`; `Footer` draws `SiteFooter` with `family`. |
| mastheadTucked | declared false, effective true | Not reached, because `navyFamily` is tested first in `Navbar`. |
| footerColophon | declared false, effective true | Not reached, because `navyFamily` is tested first in `Footer`. |
| siteSearch | true | Search button, search panel and `/search` page. |
| pageHeaderSeal | true | `PageHero` draws the seal layout and the breadcrumb trail. |
| themeHeritage | true | Six heritage pages sit in `HeritageLayout`. |
| themeScholastic, newScholastic | false | Scholastic page uses today's version, no scholastic scope. |
| newHome, homeV2, homeLighter | true | The lighter home page. |
| newClubs, clubKeepers, clubPageHeader | true | New club pages (`clubPagesOn()` is `newClubs && newLook`). |
| newEventPage | true | Event page header with seal. |
| newLive | false | `/tournaments/:id/standings` and `/tv` routes are not added. |
| newMembership, newNews, newAbout, newTournaments, newDashboard, myLcaRail | false | Today's versions of those pages. |
| donatePresets | true | Donate dialog draws preset amounts. |
| joinPath, glossary, becomeSponsor, sponsors, sitePhotos, siteSettings | true | Related pages and admin pages exist. |
| instagram, eventStrip, liveMarker | false | Not drawn. |

## Chrome

| Component | File path | Variants | Files that import it | Main places | Notes |
|---|---|---|---|---|---|
| Navbar (header chooser) | `src/components/layout/Navbar.tsx` | Returns one of five headers: today's header (`TodaysHeader`, when chrome is off), `FamilyNavbar` (navyFamily), `HomeHeader` with `Masthead` (mastheadTucked on the home page), or `ChromeHeader`, which draws `SiteHeader` from 768 px and `MobileAppBar` below. | 1 (`src/App.tsx`) | Every page. | 474 lines. Also holds its own `MoreMenu`, `NavLinkItem`, `DrawerLink` for today's header. With current switches it returns `FamilyNavbar`. |
| FamilyHeader and FamilyNavbar | `src/components/layout/FamilyHeader.tsx` | `size`: `bar` or `tall`. `form` from width: desktop (1024 px and up), tablet (768 to 1023), phone (below 768). `folded` boolean (inert copy under the fixed bar). Section link looks: current (2 px inset gold line), hover (1 px inset line), `text-[15px]` in tall, `text-sm` in bar. Menu button shown on tablet, and on phone when no tab bar holds the Menu tab. Name hides when the row has no room. Account part is a Log in link, `MyLcaAccount` on desktop, or `MyLcaMenu` on tablet and phone. Join slot is `Button variant="gold"` (Join, Renew or nothing). | 1 (`Navbar.tsx`) | Every page (bar); home page (tall, then fixed bar once scrolled past). | Live header at current switch values. Seven section links: Tournaments, Clubs, Scholastic, News, Champions, Membership, About (About opens `AboutMenu`). Name set in Fraunces through a local `SERIF` class string. Rook is `LcaMark` in cream. Navy ground is `bg-(--color-brand-navy)`. |
| SiteHeader | `src/components/layout/SiteHeader.tsx` | `form`: desktop or tablet. One 64 px navy row. | 1 (`Navbar.tsx`) | None at current switches (navyFamily is tested first). | 393 lines. Has its own `DonateDialog` lazy import, `AboutMenu`, `MyLcaMenu`, `SearchTrigger`, `MobileMenu`. |
| MobileAppBar | `src/components/layout/MobileAppBar.tsx` | One 56 px navy row; Menu button or section name at the row end. | 1 (`Navbar.tsx`) | None at current switches. | 179 lines. |
| Masthead (tucked masthead) | `src/components/layout/Masthead.tsx` | Three layouts from `useMastheadForm`: desktop (901 px and up, 132 px high), tablet (601 to 900, 127 px), phone (up to 600, 82 px). `folded` boolean. | 1 (`Navbar.tsx`) | None at current switches. | Uses the `data-home-heritage` scope, `hh-head` class and `--hh-*` tokens (10 token class uses in this file). |
| Today's header | inside `src/components/layout/Navbar.tsx` (`TodaysHeader`) | Desktop inline links, "More" menu, hamburger drawer. | Same file | None while `chromeOn()` is true. | Uses `bg-lca-gold ... hover:bg-lca-gold/90` string four times on `Button` tags. |
| DockProvider, BottomDock, DockBar | `src/components/layout/BottomDock.tsx` (helpers in `dockParts.ts`) | `DockBarKind`: `action` or `event`. Dock is drawn when not tablet, not reflow fallback, no on screen keyboard, and the path is not in `HIDE_TAB_BAR_ROUTES` (4 paths). | 2 (`App.tsx`, `components/dashboard/rail/RailTabBar.tsx`) | Phone widths on every page. | `DockBar kind="action"` is used once (`RailTabBar.tsx`). `kind="event"` has no caller in `src`. |
| BottomTabs (tab bar) | `src/components/layout/BottomTabs.tsx` | Four tabs from `navTabs()`: Tournaments, Clubs, Log in or My LCA, Menu. Selected tab has a 3 px top mark and bold text. | 1 (`BottomDock.tsx`) | Phone widths. | Icons come from `NAV_ICONS` in `navIcons.ts`. |
| MobileMenu (Menu sheet) | `src/components/layout/MobileMenu.tsx` | `shape`: `full` (phone, full window) or `drawer` (400 px, from the right). `family` look when navyFamily is on (Fraunces lockup, section rows with Champions). Two levels: top (account card, buttons, sections, tools, more) and a section's second level. | 4 (`FamilyHeader`, `SiteHeader`, `MobileAppBar`, `Masthead`) | Opened from the Menu tab or Menu button. | 864 lines. Built from `ui/dialog` parts plus `DialogPrimitive.Content`. Uses `ScrollPanel`, `AppearanceControl`, `Button variant="gold"` 3 times and `variant="outline"` once. |
| AboutMenu | `src/components/layout/AboutMenu.tsx` | Props `current`, `buttonClassName`, `label` (default "More"; "About" in `FamilyHeader`). Panel 272 px wide with groups from `ABOUT_GROUPS` and a "Follow LCA" group. | 2 (`FamilyHeader`, `SiteHeader`) | Header, desktop and tablet. | Opens by click and keys through `useNavMenu` (`navMenu.ts`), not hover. |
| MyLcaMenu and MyLcaAccount | `src/components/layout/MyLcaMenu.tsx` | `MyLcaMenu` (button and panel) and `MyLcaAccount` (inline link form for desktop). | 3 (`FamilyHeader`, `Masthead`, `SiteHeader`) | Header when signed in. | Also uses `useNavMenu`. |
| SearchTrigger | `src/components/layout/SearchTrigger.tsx` | `form`: `field`, `link`, `masthead`, `masthead-icon`. Ctrl or Command K opens the panel for every form except `link`. | 4 (`FamilyHeader`, `SiteHeader`, `MobileAppBar`, `Masthead`) | Header. | `FamilyHeader` uses `link` (phone), `masthead` (tall), `masthead-icon` (bar). Opens `SearchPanel` (lazy). |
| SearchPanel, SearchCombobox, SearchResults, HomeSearchBand | `src/components/search/` | `SearchCombobox` has `variant="inline"` in the panel. `HomeHeroSearch` has `round`. | `SearchPanel` 1, `SearchCombobox` 2, `SearchResults` 2, `HomeSearchBand` 3 | Header panel, `/search` page, home hero. | `SearchPanel` is a `ui/dialog` overlay with its own `PanelContent`, `rounded-2xl`, `shadow-2xl`. |
| Footer (chooser) | `src/components/layout/Footer.tsx` | Returns `TodaysFooter` (chrome off), `SiteFooter family` (navyFamily), `ColophonFooter` on home (footerColophon) or `SiteFooter`. | 1 (`App.tsx`) | Every page. | Contains `TodaysFooter` and `TodaysInstagramButton`; the file is 167 lines. With current switches it returns `SiteFooter family`. |
| SiteFooter | `src/components/layout/SiteFooter.tsx` | `family` boolean (large logo, 128 px phone and 180 px from 768, line form of `AppearanceControl`) or not (rook, name, sentence, segmented form). `folds` boolean: phone draws accordion columns, 768 and up draws open columns. | 1 (`Footer.tsx`) | Every page. | 391 lines. Four columns from `footerColumns()` (Play, Community, Governance, Contact; 24 declared links, 21 pass their `liveWith` test at current values). Brand buttons from `FOOTER_BRAND_ACTIONS`: Join (`Button variant="gold"`) and Donate (outlined class `OUTLINED`). Top border is `border-t-[3px] border-lca-gold`. |
| ColophonFooter | `src/components/layout/ColophonFooter.tsx` | One row of links, italic line, `AppearanceControl line`. | 1 (`Footer.tsx`) | None at current switches. | Uses the `data-home-heritage` scope. |
| AnnouncementBanner | `src/components/AnnouncementBanner.tsx` | `tone`: gold, navy, urgent (`bg-[#9b1c1c]`), info (`bg-[#1e4d7b]`). `size`: default or compact. Dismiss button (44 px) keeps ids in `sessionStorage`. | 1 (`App.tsx`) | Top of every page, above the header. | Link inside the message is `font-semibold underline underline-offset-2`. |
| ImpersonationBanner | `src/components/ImpersonationBanner.tsx` | One look: gold bar with an outlined Exit button. | 1 (`App.tsx`) | Top of page while an admin views as a member. | Raw `<button>` with its own classes. |
| FamilyViewBanner | `src/areas/households/components/FamilyViewBanner.tsx` | One look: navy bar with `border-b-4 border-lca-gold`. | 1 (`App.tsx`) | Top of main while a parent views a child's page. | Not in `src/components`. |
| Breadcrumbs (`HeroTrail`) | `src/components/PageSeal.tsx` | Phone: one back link to the parent. 640 px and up: full trail `<nav aria-label="Breadcrumb">` with chevrons. Last step has `aria-current="page"`. | Used inside `PageHero` and `WithSeal` | Heroes with `trail`. 27 `trail=` props in `src`, 23 on `PageHero` tags. | Trail steps come from `pageTrail()` in `src/lib/pageNames.ts` (18 files call it). Other breadcrumb navs written separately: `areas/clubs/components/ClubPage.tsx`, `areas/admin/newsletter/NewsletterHead.tsx`, `pages/MyRegionPage.tsx`, `pages/MyRegionClubPage.tsx`. |
| Skip link, RouteFocus | `src/App.tsx` (`SkipLink`), `src/components/RouteFocus.tsx` | Skip link is hidden until focused. `RouteFocus` moves focus to the page h1 on route change. | 1 each | Every page. | Skip link is only drawn when chrome is on. |
| Navigation model | `src/lib/nav.ts`, `src/lib/pageNames.ts` | `nav.ts`: 842 lines; `ENTRIES` with page, menu, action, account, control kinds; six sections; four tabs; footer columns; `HIDE_TAB_BAR_ROUTES`. `pageNames.ts`: 21 page records (name, path, description, section). | `nav.ts` 52 files, `pageNames.ts` 34 files | Chrome, search, pages. | Labels and addresses for header, sheet, footer and tab bar are read from these two files. |
| OnDemand, headerParts, dockParts, navMenu | `src/components/layout/` | `OnDemand` is an error boundary for lazy parts (menu, search, donate). | `OnDemand` 7 | Header, footer, search trigger. | Shows "could not be loaded" notices. |

## Page headers

| Component | File path | Variants | Files that import it | Main places | Notes |
|---|---|---|---|---|---|
| PageHero | `src/components/PageHero.tsx` | `size`: `default` or `compact` (11 of 40 tags use compact). Props: `title`, `eyebrow` (3 tags), `subtitle` (34), `backTo` (8), `trail` (23), `badges` (2), `meta` (4), `aside` (1) with `asideAlign` `start`/`end`, `wide` (2, 1480 px column), `dense` (2), `clampTitle` (1), `headingRef` (1), `className` (8), children as a bottom row (3). With pageHeaderSeal on it draws a grid with the seal; with it off it draws the older stacked markup. Inside `HeritageLayout` the h1 takes `data-heritage="display"` and a "Since 1915" line shows. | 37 (28 pages, 8 areas, 1 component); 40 JSX tags in 37 files | Tournaments, Clubs, Scholastic, News, Membership, Contact, Support, Search, Login, Register, Glossary, Sponsor, Run a tournament, Not found, Admin pages, Dashboard rail, Scanner. | Navy panel `bg-brand-navy`, bottom border `border-b-[3px] border-lca-gold`, column `max-w-6xl px-6` (or `max-w-[1480px]` when `wide`). h1 is `text-3xl font-bold tracking-tight sm:text-4xl`. |
| PageSeal | `src/components/PageSeal.tsx` | `small` boolean. 68 px at phone width; 124 px from 640 px unless `small`. `rounded-xl shadow-lg ring-2 ring-lca-gold`. | 4 (`PageHero`, `EventHeader`, `GovLayout` for a type, `TournamentDetailPage`) | Heroes. | Draws `LcaLogo` at 124 by 124 with empty alt. |
| WithSeal | `src/components/PageSeal.tsx` | Draws the seal with a children column, optional `trail`. With pageHeaderSeal off it draws a plain `min-w-0` box. | Used by `areas/events/components/event/EventHeader.tsx` and `pages/TournamentDetailPage.tsx` | Event page heroes. | These two heroes are not `PageHero`. |
| Seal | `src/components/Seal.tsx` | `className` for size (default `size-16`). SVG disc with ring and `LcaMark`. | 0 in `src`; 1 test file | None in `src`. | 46 lines. |
| LcaLogo | `src/components/LcaLogo.tsx` | Free size (`width`, `height`, `alt`) or `sized` (56 by 56 only, `srcSet` of the 56 and 112 px copies). Always `rounded-xl object-contain`. | 8 | `PageSeal` (124), `SiteFooter` (128 or 180), `Footer` (56), `ColophonFooter` (44), `Masthead` (38, 54 or 58), `AboutPage` (160), `ScoresheetSheet` (52), `PrintKit` (56). | 8 JSX tags, all with different sizes. |
| LcaMark | `src/components/LcaMark.tsx` | `title` (empty makes it decoration), `className` (default `size-9`), `slot`: `lca-mark` or `status-mark`. Takes colour from the text colour around it. | 12 | `FamilyHeader` (cream, 26 to 44 px), `MobileMenu`, `SiteFooter`, `StatusBadge` (LCA tag, 11 px), `Seal`, `ClubsMapBand`, newsletter pieces, `QrCode`. | 13 JSX tags. One path, 100 by 100 box. |
| ThickThinRule | `src/components/ThickThinRule.tsx` | Props `on` and `edge` exist but change nothing; no caller passes `on` or `edge`. One 1 px `bg-lca-gold` line. | 8 | Heritage pages, `ChampionsBand`, `BylawsReader`. | 15 JSX tags. |
| Event page header | `src/areas/events/components/event/EventHeader.tsx` | `WithSeal` plus its own `section` with `border-b-[3px] border-lca-gold bg-brand-navy text-white`, status notice. | 1 (`TournamentDetailPage.tsx`) | Tournament event pages. | Not `PageHero`. |
| Tournament detail hero | `src/pages/TournamentDetailPage.tsx` | `WithSeal`, own navy section, own h1 (`text-3xl font-bold tracking-tight sm:text-4xl`), own registration dialog. | n/a | `/tournaments/:id` | Page is the only importer of its hero parts. |
| Pairings hero | `src/pages/TournamentPairingsPage.tsx` | Own navy section with `border-b-[3px] border-lca-gold`. | n/a | `/tournaments/:id/pairings` | |
| Home heroes | `src/components/home/HomeHero.tsx` (+ `topStyle.ts`, `heroLook.ts`, `bandsStyle.ts`) | Several modes picked by `pick.mode` (`data-hero-mode`); photo with scrim (`rgba(13,19,34, ...)`), `shell` string `border-b-[3px] border-lca-gold bg-brand-navy px-4 py-10 text-white sm:px-6 sm:py-14`; search box `HomeHeroSearch`. h1 sizes `text-3xl`/`sm:text-4xl` and a `max-[600px]`/`min-[601px]`/`min-[901px]` set with `text-[34px]`, `text-[44px]`. | 2 | Home page. | 3 h1 tags in the file. |
| Club header | `src/areas/clubs/components/ClubCover.tsx` (with `ClubPage.tsx`) | Cover photo or colour block (`h-[180px]` or `@3xl:h-[340px]`), logo badge, h1 `@3xl:text-[44px]`; `compact` boolean. Container queries (`@3xl`, `@xl`). | 2 (`ClubPage.tsx`, `PagePreview.tsx`) | `/clubs/:id` | No navy band. h1 is `text-3xl font-bold text-ink`. |
| Governance layout | `src/areas/governance/components/GovLayout.tsx` | Draws `PageHero` with `trail` from `pageTrail`, then a `max-w-6xl px-6 py-10` section. | 8 | About, Board, Bylaws, Minutes. | |
| Account pages | `pages/ForgotPasswordPage.tsx`, `ResetPasswordPage.tsx`, `FinishProfilePage.tsx`, `AccountSecurityPage.tsx`, `YourClubPage.tsx` (and `MyRegionPage.tsx`, `MyRegionClubPage.tsx`) | Each writes its own navy section. The first four use `border-b-4 border-lca-gold`; the region and your club pages use `border-b-[3px]`. | n/a | Sign in and account flows. | h1 is `text-3xl font-bold tracking-tight sm:text-4xl` in each. |
| Plain h1 pages | see "Page header patterns" below | No navy band. | | | |

## Actions

| Component | File path | Variants | Files that import it | Main places | Notes |
|---|---|---|---|---|---|
| Button | `src/components/ui/button.tsx` | `variant`: `default`, `outline`, `secondary`, `ghost`, `destructive`, `link`, `gold`. `size`: `default` (h-8), `xs` (h-6), `sm` (h-7), `lg` (h-9), `icon`, `icon-xs`, `icon-sm`, `icon-lg`. `asChild` boolean. Base string has focus ring `focus-visible:ring-3 focus-visible:ring-focus`, invalid ring, `active:translate-y-px`. | 170 (55 pages, 96 areas, 19 components; 36 admin). 582 tags in 171 files. | Everywhere. | Usage by variant (tags): outline 313, none given (default) 198, gold 42, ghost 7, destructive 5, link 2, secondary 1, conditional expression 14. By size: none given 461, `sm` 107, `lg` 14. Sizes `xs` and all `icon*` sizes: 0 tags. 163 tags use `asChild`. 513 tags also pass a `className`; 276 of those set a height (`min-h-11` 248, `h-11` 20, `h-12` 3, `h-10` 2) over the `h-8` default. |
| GOLD_BUTTON, ACTION_SIZE, ADMIN_SCROLL | `src/lib/brand.ts` | `GOLD_BUTTON` = `bg-lca-gold font-semibold text-brand-navy hover:bg-lca-gold/90`. `ACTION_SIZE` = `h-11 gap-2 px-5 text-sm font-semibold`. | 58 files import `brand.ts` (13 admin). `ACTION_SIZE` named in 21 files (68 text matches; 47 lines in `.tsx` files outside import lines). `GOLD_BUTTON` named in 22 files other than `brand.ts`: 7 by its own name (16 uses) and 15 through the import alias `GOLD` (30 uses). | Pages' own actions. | `Button variant="gold"` reads `GOLD_BUTTON`. `LCA` palette object has 3 colours. |
| PRIMARY_BUTTON | `src/components/forms/formErrorRules.ts` | `bg-ink text-ground hover:bg-ink hover:opacity-90` | 4 files, 10 text matches | Login, Register, Contact (`ACTION_SIZE` plus this). | Navy button look that is not `variant="default"`. |
| DonateDialog and DonateButton | `src/components/DonateButton.tsx` (+ `donateParts.ts`) | `DonateDialog` (open, trigger, returnFocus, handOff). With donatePresets: radio cards for 25, 50, 100 and Other (`CHOICE_BOX`). Without it: one amount field. Submit is `Button` with the gold classes written inline. | 6 (all layout files, lazy). `DonateButton` function: 0 callers in `src`. | Header, footer and menu Donate. | Gold classes written inline 2 times in this file. |
| Link (react-router) | `react-router-dom` | n/a | 186 files, 489 uses (475 `<Link` tags in 179 files). 128 `<a` tags in 74 files. | Everywhere. | Link look is set per tag. See "More than one way to draw a link". |
| Native `<button>` | n/a | n/a | 417 tags in 168 files | Everywhere. | 197 of them carry 10 or more class tokens (108 files). See below. |
| FilterChip | `src/components/ui/filter-chip.tsx` | `pressed`, `onPressedChange` (toggle), `count`, `onRemove` (adds remove button), `large` (h-[2.875rem], 14 px words vs h-8, 13 px). Without `onPressedChange` it is a plain label. | 20 (1 admin) | Events discovery, clubs filters, live standings, search, results. | 36 tags: 35 toggles, 2 removable, 1 large. Radius `rounded-sm`. Check mark when on. |
| OutOfRowFilters | `src/components/tournaments/OutOfRowFilters.tsx` | Round removable chips: `rounded-full border border-white/40`. | 1 | Tournaments hero. | Written as raw `<button>`. |

## Forms

| Component | File path | Variants | Files that import it | Main places | Notes |
|---|---|---|---|---|---|
| Input | `src/components/ui/input.tsx` | One look: `h-10 rounded-md border border-input bg-background px-3 py-2 text-base md:text-sm`, ring offset focus. | 60 (21 admin). 198 tags in 60 files. | Forms. | 78 tags have no `className`; 50 add `min-h-11` or `h-11`. Types used: default 108, date 18, number 15, text 11, email 9, password 9, datetime-local 8, url 5, search 5, others. |
| Native `<input>` | n/a | Types: checkbox 36, radio 21, file 15, text 13, search 11, none 7, number 4, email 3, range 2, date 2, color 2, time 1, dynamic 2. | 119 tags in 71 files | Forms, filters. | 22 carry 10 or more class tokens. There is no shared checkbox or radio component. |
| Textarea | `src/components/ui/textarea.tsx` | One look: `min-h-[80px] rounded-md border border-input`. | 9 (6 admin). 10 tags. | Contact, Support, admin. | 25 native `<textarea>` tags in 24 files; 6 carry 10 or more class tokens. |
| Select | `src/components/ui/select.tsx` | Radix select parts (trigger, content, item, group, label, separator, scroll buttons). | 0 in `src`; 0 in `test` | None. | 59 native `<select>` tags in 36 files; 32 distinct class sets among them; 7 carry 10 or more class tokens. |
| Label | `src/components/ui/label.tsx` | One look: `text-sm font-medium leading-none`. | 54 (15 admin). 207 tags in 54 files. | Forms. | 161 tags have no `className`. 134 native `<label>` tags in 69 files; 12 carry 10 or more class tokens. |
| Toggle | `src/components/ui/toggle.tsx` | `variant`: `default`, `outline`. `size`: `default` (h-10), `sm` (h-9), `lg` (h-11). | 1 (`areas/governance/components/RichTextEditor.tsx`) | Rich text editor toolbar. | 6 tags in 1 file. Switch controls: `role="switch"` written by hand in 2 files (`areas/admin/newsletter/MoreOptions.tsx`, `pages/AdminSiteSettingsPage.tsx`). |
| FilterDropdown | `src/components/FilterDropdown.tsx` | `on`: `navy` or `light`. `large`. Optional `toggles` (checkbox rows), `onClear` (adds clear button), `active`, `icon`, `align`, `label`, `display`. Single choice list with radio dots. | 2 (`pages/TournamentsPage.tsx`, `areas/events/components/discovery/FilterBar.tsx`) | Tournaments filters. | 6 tags. Panel `max-h-72 min-w-[170px] rounded-lg border bg-popover shadow-md`. |
| MultiSelectDropdown | `src/components/MultiSelectDropdown.tsx` | `on`: `navy` or `light`. Checkbox rows, "N selected" label, Clear. | 0 in `src`; named in 7 test files | None in `src`. | Same trigger class strings as `FilterDropdown`. |
| Form error parts | `src/components/forms/formErrors.tsx` and `formErrorRules.ts` | `FieldError` (text under a field), `ErrorSummary` (box with a linked list), `SendFailure`. Rules file: `FIELD_CLASS` (`min-h-11 aria-invalid:border-destructive`), `PRIMARY_BUTTON`, `errorId`, `invalidProps`, `focusField`, `isEmailAddress`. | `formErrors` 3 (Contact, Login, Register); `formErrorRules` 4 | Contact, Login, Register. | `<FieldError` 29 tags in 8 files; `<ErrorSummary` 10 tags in 4 files. Elsewhere: `role="alert"` 104 uses in 73 files, `text-destructive` 201 uses in 101 files, `aria-invalid` 64 uses in 28 files. |
| Spam check | `src/components/forms/FormSpamCheck.tsx` (uses `src/areas/clubs/components/SpamCheck.tsx`) | `useFormSpamCheck()` returns `enabled`, `widget`, `token`, `hold`, `renew`. Enabled only when `VITE_TURNSTILE_SITE_KEY` is set. | 4 (Contact, Support, `AskAPerson`, `MissingYears`) | Contact and Support forms. | The text `<SpamCheck` matches 7 times in 5 files. |
| AppearanceControl | `src/components/AppearanceControl.tsx` | Three forms: default (buttons, `on`: `navy` or `light`), `segmented` (rounded track, `lead` node), `line` (text links with dots). Choices System, Light, Dark. | 4 (`Footer`, `SiteFooter`, `ColophonFooter`, `MobileMenu`) | Footer and Menu sheet. | The `line` form reads `--hh-mute`. |
| Donate amount choice | `src/components/DonateButton.tsx` (`CHOICE_BOX`) | Radio cards with `has-[:checked]` ring. | 1 | Donate dialog. | |

## Data

| Component | File path | Variants | Files that import it | Main places | Notes |
|---|---|---|---|---|---|
| Table | `src/components/ui/table.tsx` | Props: `stickyFirst` (false, true for first column, 2 for first two), `bounded` (70 vh box, sticky header), `label` (makes the box a focusable region), `containerClassName`. Parts: `TableHeader`, `TableBody`, `TableFooter`, `TableRow`, `TableHead`, `TableCell`, `TableCaption`. | 10 (1 admin) | Live standings, pairings, results, crosstable, scanner games, events table view. | 12 `<Table` tags. 25 native `<table>` tags in 20 files; 17 of those files do not import `ui/table`. 128 `<th>` and 113 `<td>` tags in 20 files. |
| Card (shadcn) | `src/components/ui/card.tsx` | Parts: `Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter`. One look: `rounded-lg border bg-card shadow-sm`. | 5 (`LoginPage`, `RegisterPage`, `ForgotPasswordPage`, `ResetPasswordPage`, `FinishProfilePage`) | Sign in and account pages. | 14 `<Card` tags in 8 files. |
| Badge (shadcn) | `src/components/ui/badge.tsx` | `variant`: `default`, `secondary`, `destructive`, `outline`. `rounded-full px-2.5 py-0.5 text-xs font-semibold`. | 1 (the US Chess search input in `src/areas/membership/components/`) | One place. | 1 tag. |
| StatusBadge | `src/components/StatusBadge.tsx` | Two modes. Tone pill: `tone` gold, emerald, red, blue, muted by `on` navy or light (10 looks), `rounded-full px-2.5 py-0.5 text-xs`. Status tag: `status` open, soon, full, waitlist, closed, live, partner, lca (8), `h-6 rounded-sm px-2 text-xs`, each with a shape mark (dot, dashed ring, half ring, bar, rook, arrow). | 12 (0 admin) | Event lists, club events, search results, Scholastic, scanner. | 26 tags in 9 files: 17 status tags (literal or computed `status`) and 9 tone pills. Status tags read `bg-status-*-tint text-status-*`. |
| StatusDot | `src/components/StatusBadge.tsx` | With newLook: dot plus words (open, draft, closed, other). With newLook off: dot only with a `title`. | same file | 2 files | 4 tags. |
| DateBlock | `src/components/DateBlock.tsx` | `value`, `endValue` (range tile), `year`, `stored`, `large` (`w-[4.75rem]`, 14 px words vs `w-16`). Draws a `<time>` or a range `<span>`. Tile `rounded-lg border border-hairline bg-surface`, month and weekday small caps in `text-ink-muted`, day `text-xl font-bold`. | 6 | Events list view, club events, Scholastic parents, home hero and upcoming list. | 10 tags: 5 with a range, 1 large, 1 with year. |
| HomeDateBlock | `src/components/home/HomeDateBlock.tsx` | `value`, `endValue`. Frame `w-16 rounded-[10px] border border-hairline bg-surface-2 px-0.5 py-2.5`; month first in `text-gold-ink`, day `text-base`, weekday last; two sizes of words by `lighterOn()`. | 3 | Home upcoming list, lighter events, Scholastic card. | 3 tags. Reads the same inputs as `DateBlock`. |
| Dashboard date block | `src/components/dashboard/rail/HomePanel.tsx` (`NextEventCard`) | Written inline: `w-14 rounded-lg border bg-card`, weekday on a `bg-brand-navy` strip, date `text-2xl`, month under. | n/a | My LCA Overview. | Uses `dateBlock()` from `railWords.ts`. |
| Rail chip and status chip | `src/components/dashboard/rail/RailParts.tsx` (`Chip`, `StatusChip`) | | 1 area | My LCA rail. | Local to the rail. |
| ResultCell, ColorMark, ResultLegend | `src/components/ResultCell.tsx` | `code`: W, L, D, X, F, B, H, U or blank; tones won, lost, drew, other; `color` white or black mark; `opponent`. `h-6 min-w-[58px] rounded-sm font-mono text-[13px]`. | 7 (0 admin) | Live pairings, standings, crosstable, results. | 3 tags. |
| Pager | `src/components/Pager.tsx` | Props `page`, `count`, `size`, `total`, `noun`, `hrefFor`, `label`, `busy`. Previous and Next links, page links, 44 px targets, count line. | 1 (`areas/admin/components/MembersTable.tsx`) | Admin members table. | 1 tag. |
| ScrollPanel | `src/components/ScrollPanel.tsx` | `label`, optional sticky `header`, `scrollsWhen` media query (1 tag uses it), `className`. `max-h-[70vh] overflow-auto rounded-lg border border-hairline bg-surface`. | 8 (0 admin) | Menu sheet, search results, scanner panes, club editor. | 8 tags; 2 pass `header`. |
| Separator | `src/components/ui/separator.tsx` | `orientation`, `decorative`. | 0 | None | |
| Avatar | `src/components/ui/avatar.tsx` | Parts: root, image, fallback. | 0 | None | |
| Cards written as classes | see "More than one card style" below | | | | |
| Social feeds | `src/components/FacebookFeed.tsx`, `InstagramFeed.tsx`, `SocialFeed.tsx`, `StaleFeedDot.tsx` | `StaleFeedDot` is a button that opens a small note panel. | | Home and News. | |

## Overlays

| Component | File path | Variants | Files that import it | Main places | Notes |
|---|---|---|---|---|---|
| Dialog | `src/components/ui/dialog.tsx` | Parts: root, trigger, portal, overlay (`bg-black/80`), content, header, footer, title, description, close. `DialogContent` has `hideClose`. Centered, `max-w-lg`, `sm:rounded-lg`. | 20 (3 admin) | Donate, Menu sheet, search panel, club filter sheet, club request and update sheets, scanner dialogs, admin archive and site settings. | 20 `<Dialog` tags, 13 `<DialogContent`. `MobileMenu` and `SearchPanel` use only its root, portal, overlay, close and title and draw their own content with `DialogPrimitive.Content`. |
| Sheet looks built on Dialog | `areas/clubs/components/SuggestUpdateSheet.tsx`, `RepRequestSheet.tsx`, `ClubFilters.tsx`, `MobileMenu.tsx` | Bottom sheet below 768 px, centered box from 768 px up (club sheets). Menu sheet: full or right drawer. | | | There is no component named Sheet. |
| Radix Dialog used directly | 17 files import `Dialog` from `radix-ui` | Includes `ui/dialog.tsx`, `SearchPanel`, `MobileMenu`, `TournamentDetailPage` (registration dialog), 7 admin newsletter files, `MemberDeleteDialog`, 5 club files. | | | See "More than one dialog or sheet". |
| Tabs (shadcn) | `src/components/ui/tabs.tsx` | `TabsList` (`h-10 rounded-md bg-muted p-1`), `TabsTrigger`, `TabsContent`. | 1 (`areas/governance/components/GovernanceDocuments.tsx`) | One place. | 1 tag. |
| Tab lists written by hand | 10 `role="tablist"` in `home/SponsorPanel.tsx`, `dashboard/DashboardTabList.tsx`, `areas/workspace/components/ManageStandingsTab.tsx`, `areas/events/components/HonorBoard.tsx`, `areas/scanner/components/ReviewPanes.tsx`, `pages/WorkspacePage.tsx`, `pages/AdminEmailPage.tsx`, `pages/TournamentPairingsPage.tsx`, `pages/ChampionsPage.tsx`, `pages/AdminMailArchivePage.tsx` | Underline tabs (champions, workspace, archive), pill tabs (standings, pairings, admin email). | | | `components/home/SponsorPanel.tsx` and `RailTabBar.tsx` also draw tab like controls. |
| Popover | none shared | Hand written panels: `AboutMenu`, `MyLcaMenu` (via `useNavMenu`), `FilterDropdown`, `MultiSelectDropdown`, `StaleFeedDot` note, `areas/clubs/components/HelpMark.tsx`, `MembersExportMenu`, `DownloadMenu`, `TextSizeMenu`, map popover. | | | 17 files use `aria-haspopup`. |
| MapPopover | `src/components/map/MapPopover.tsx` | A non modal `role="dialog"` card over a map, above or below its pin, with a caret; fade of 340 ms. | 2 (`ClubSvgMap`, `TournamentMap`) | Clubs and Tournaments maps. | |
| Tooltip | none | No tooltip component and no `role="tooltip"`. A `title` attribute is written on 25 plain HTML tags in 17 files. | | | |

## States

| Component | File path | Variants | Files that import it | Main places | Notes |
|---|---|---|---|---|---|
| LoadingLine | `src/App.tsx` (local function) | `tall` boolean: with chrome on, `min-h-[calc(100vh-var(--header-h,64px))]` and `data-loading-line`; off, `py-24`. Spinner `Loader2` plus "Loading…". | 1 | Suspense fallback for every lazy page. | `role="status"`. While it shows, the footer is hidden by a rule in `index.css`. |
| LoadingRows, LoadingBar, LOADING_BLOCK | `src/components/layout/LoadingRows.tsx` | Rows (`count`, `rowClass` default `h-24`) or one bar (`h-11`). Block class `rounded-xl border border-border bg-muted/70`. No animation. | 3 (`DirectoryLoading`, `ChampionsLoading`, `BoardPage`) | Clubs directory, champions, board. | 3 `LoadingRows` tags, 6 `LoadingBar` tags. |
| PageHold | `src/components/layout/PageHold.tsx` | `as` div or section. Height `min-h-[calc(100vh-var(--header-h,64px))]` and `data-page-hold`; `HoldFooter` marker. | 7 | Board, Champions, News, News feed, Clubs directory, social feed, heritage layout. | 6 tags. While it shows, the footer is hidden by a rule in `index.css`. |
| Skeleton and loader pieces written locally | `HomeHeroSkeleton` (home), `RailSkeleton` (dashboard rail), `DirectoryLoading` (clubs), `ChampionsLoading`, `CaptureLoading`, `ReviewLoading` (scanner), `ChildPageLoader` (family page), `StillLoading` in `ProtectedRoute` and in `RoleProtectedRoute` | | | | `animate-pulse`: 0 uses. `animate-spin`: 19 uses in 14 files. `Loader2`: 14 files. "Loading…" or "Loading..." text: 68 uses in 50 files. `role="status"`: 215 uses in 146 files. `aria-busy`: 12 uses in 11 files. |
| ErrorBoundary | `src/components/errors/ErrorBoundary.tsx` | One look: centered, h1 "Something went wrong", `Button` Refresh and `Button variant="outline"` Go home. | 1 (`src/main.tsx`) | Whole app. | `role="alert"`. |
| OnDemand notice | `src/components/layout/OnDemand.tsx` | Error boundary for lazy menu, search and donate parts. | 7 | Header and footer. | |
| NotFoundPage | `src/pages/NotFoundPage.tsx` | `PageHero` with title only, one line, `Button variant="gold"` Home, `Button variant="outline"` Tournaments, a Search link when search is on. | 2 (`App.tsx` lazily, `pages/SearchPage.tsx`) | Route `*`, only with chrome on. | |
| Empty states | no shared component | Written as classes in each place. | | | Counts: strings with `border-dashed` 53 (41 with a radius); centered blocks `py-6` to `py-24` with muted text 15. |
| Notice boxes | no shared component | `FeeNotice`, `PayNowNotice`, `AnnouncementNotice`, `SavedLineNotice`, `StageNotice`, `PreviewBanner` (2 versions), `ClubSuggestionsBanner`, `Notice` (3 versions), `ViewOnlyNote`, `ErrorNote`, `SecondStepNote`, `SheetTestNotice`. | | | Counts of strings in the tone box shape: `border-destructive` with `bg-destructive/N` 39; `border-ok-N` with `bg-ok-N` 14; `border-warn-N` with `bg-warn-N` 11; `border-bad-N` with `bg-bad-N` 7; `border-info-N` with `bg-info-N` 4; neutral `border-hairline bg-surface-2` 28. |

## Media

| Component | File path | Variants | Files that import it | Main places | Notes |
|---|---|---|---|---|---|
| ResponsiveImage | `src/components/ResponsiveImage.tsx` | `<picture>` with AVIF and WebP `srcSet`, fallback file, `priority`. | 2 (`HomeHero`, `HomePage`) | Home hero. | 2 tags. |
| SitePhotoImage | `src/components/SitePhotoImage.tsx` | `photo`, `sizes`, `decorative`, `priority`; `objectPosition` from focus point. | 1 (`HomeHero`) | Home hero photo. | 1 tag. |
| ChampionPhoto | `src/components/ChampionPhoto.tsx` | `size` and srcset from `championPhotoSet`, `eager`; falls back to the original URL on error. | 3 | Champions pages and honor board. | 3 tags. |
| Raw `<img>` | n/a | | 52 tags in 40 files | | `<picture>` is written directly in 1 other file (2 tags). |
| Gulf base map | `src/components/map/MapSurface.tsx`, `useMapSurface.ts`, `gulfMapData.ts`, `gulfProjection.ts`, `mapPlaces.ts`, `mapTowns.ts` | SVG map, no tiles. Colours from `--map-*` tokens, light and dark. | `MapSurface` 2, `useMapSurface` 3 | `areas/events/components/TournamentMap.tsx`, `areas/clubs/components/ClubSvgMap.tsx` | |
| Google map wrapper | `src/areas/clubs/components/LCAMap.tsx`, `DirectoryMap.tsx`, `ClubLocationPicker.tsx` | Modes include "directory". Uses `google.maps` types; colour literals in `clubMap.ts` and `LCAMap.tsx`. | `LCAMap` 4 | Club detail (`ClubPage`, `ClubDetailPage`), directory, club editor. | A third map family beside the two above. |
| QR code | `src/areas/live/components/QrCode.tsx` | | 3 (`PrintKit`, `areas/live/index.ts`, `pages/TournamentTvPage.tsx`) | Print kit and TV page. | |

## Icons

| Item | File path | Facts |
|---|---|---|
| Library | `package.json` | `lucide-react` `^1.17.0`. No other icon package is listed. |
| Use | across `src` | 218 files import `lucide-react`; 154 distinct icon names. Most used by import count: X 28, Trophy 26, Users 25, Check 22, ExternalLink 22, ChevronDown 20, Mail 18, Plus 18, ArrowLeft 18, Clock 17, MapPin 17, Trash2 16, Search 15, Loader2 14, Calendar 14. |
| Sizing | across `src` | Written as classes on each icon. `size-4` 337 uses (156 files), `size-3.5` 159 (68), `size-5` 128 (81), `size-3` 50, `size-6` 37, `size-[18px]` 23, `size-2.5` 19. `h-4`/`w-4` pairs also appear (16 and 10 uses). The `Button` base string sets `size-4` on child svgs that carry no `size-` class. |
| Hiding | across `src` | `aria-hidden` appears 624 times in `.tsx` files. `strokeWidth` is set 33 times. |
| Name to icon map | `src/components/layout/navIcons.ts` | `NAV_ICONS` maps 8 names (trophy, users, user, menu, graduation-cap, newspaper, id-card, landmark) to lucide icons for the tab bar and Menu sheet. Menu sheet rows use `RowIcon` with `strokeWidth={1.75}` at `size-[18px]`. |
| Custom SVG components | `src/components/LcaMark.tsx`, `Seal.tsx`, `ui/FacebookIcon.tsx`, `ui/SocialIcons.tsx` (`InstagramIcon`; re-exports `FacebookIcon`), `StatusBadge.tsx` (`StatusMark`, `PartnerMark`), `ResultCell.tsx` (`ColorMark`) | 31 inline `<svg` tags in 20 files. `FacebookIcon` is imported by 6 files, `SocialIcons` by 6. |
| Static file | `public/icons.svg` | 6 symbols (bluesky, discord, documentation, github, social, x). No file in `src` refers to it. |

## Entry points

| File | Facts |
|---|---|
| `src/App.tsx` (432 lines) | 80 `lazy(` calls (page routes, `HeritageLayout`, the test fixture page). Frame: `RouteFocus`, skip link, `PasswordRecoveryRedirect`, `ImpersonationBanner`, `AnnouncementBanner`, `Navbar`, `main` (with `FamilyViewBanner` and Suspense `LoadingLine`), `BottomDock`, `Footer`. `DockProvider` wraps the frame when chrome is on. Page container is not set here; each page sets its own. |
| `src/lib/nav.ts` | Exports `chromeOn`, `searchOn`, `navEntry`, `navTabs`, `navSheet`, `footerColumns`, `aboutMenu`, `headerUtilities`, `SECTIONS` (6), `HIDE_TAB_BAR_ROUTES` (4), `SEARCH_SYNONYMS`, `REGION_ALIASES`. |
| `src/lib/pageNames.ts` | `PAGES` (21 records), `tabTitle`, `pageTrail`, `SECTION_STEPS`. Tab title is "name | Louisiana Chess Association". |
| `src/lib/brand.ts` | `LCA` (navy `#1a2744`, gold `#c8a94a`, cream `#f4f4f0`), `GOLD_BUTTON`, `ACTION_SIZE`, `ADMIN_SCROLL`. `LCA.navy`, `LCA.gold` or `LCA.cream` is read 38 times in 18 files. |

## Places where two components do the same job differently

Counts below are strings in code (a string is one quoted class list) unless the row says tags or files.

### More than one button style

- `src/components/ui/button.tsx`: 7 variants and 8 sizes. In use: 582 tags (see Actions row). Of the 8 sizes, 3 are used.
- Native `<button>` with its own classes: 417 tags in 168 files. 197 carry 10 or more class tokens (108 files; 67 of the 197 are in admin). Radius among the long literal ones: `rounded-md` 38, `rounded-lg` 34, `rounded-sm` 5, `rounded-full` 3, `rounded-xl` 2, `rounded-[10px]` 1. Height among them: `min-h-11` 64, `h-11` 11, `min-h-12` 10, `min-h-[50px]` 2.
- Height of controls by literal string count: `min-h-11` 591 strings in 260 files, `h-11` 72, `h-8` 26, `h-10` 11, `h-12` 7, `h-9` 4.
- The gold button, written four ways:
  - `variant="gold"` on `Button`: 42 tags in 32 files.
  - `GOLD_BUTTON` constant from `brand.ts`: named in 22 files; 7 by its own name (16 uses: `AdminAnnouncementPanel`, `ScholasticParents`, `TodayScanner`, `SupportPage`, `AnnualMeetingPage`, `ClubDetailPage`, and `ui/button.tsx` for the gold variant) and 15 through the alias `GOLD` (30 uses; admin panels, `BoardPage`, `ScholasticPage`, `WorkspacePage`, `BoardInboxPage`, `NewsPostPage`, household cards and others).
  - The same four class tokens typed again: 31 occurrences of the exact string `bg-lca-gold font-semibold text-brand-navy hover:bg-lca-gold/90`, 25 files other than `brand.ts`. 11 files hold it in a local constant (`goldButtonClass` in `HomePage.tsx`, `AdminClubPage.tsx`, `FinishProfilePage.tsx`, `NameCheckPanel.tsx`, `PastMembersImport.tsx`, `ManageEmailTab.tsx`, `ManageStandingsTab.tsx`, `ClubPeoplePanel.tsx`, `ClubNewsPanel.tsx`, `pages/tournamentManage/classes.ts`; `goldBtn` in `TournamentDetailPage.tsx`). 6 more hold it as a multi line constant (`ResetPasswordPage`, `MembershipSuccessPage`, `MembershipPage`, `ForgotPasswordPage`, `DashboardPage`, `AccountSecurityPage`). `RoleTabPanels.tsx` builds it into a template string. The rest are inline in a `className`: `DonateButton.tsx` 2, `Navbar.tsx` 4, `UsChessMembership.tsx` 1, `ClubEditor.tsx` 1, `ClubLocationPicker.tsx` 1, `TournamentsPage.tsx` 2, `DonationSuccessPage.tsx` 1.
  - Gold fill with navy words on other shapes: 60 strings hold `bg-lca-gold` and `text-brand-navy` together (59 outside `brand.ts`). 13 more strings hold `bg-lca-gold` without `text-brand-navy`. Gold plus navy with `rounded-full` 5, `rounded-lg` 2, `rounded-md` 2. The hover form `hover:bg-lca-gold/90` is in 44 of the 60 strings; 16 have another or no hover form.
  - `bg-lca-gold` token class overall: 78 uses in 60 files; `bg-lca-gold/90` 47 uses in 38 files.
- The navy button, written several ways: `PRIMARY_BUTTON` (`bg-ink text-ground hover:bg-ink hover:opacity-90`) 10 uses in 4 files; strings with `bg-ink` and `text-ground`, `text-white` or `text-background` 13 in 11 files; strings with `bg-brand-navy` or `bg-lca-navy` plus `text-white` 100 in 74 files (43 of them also carry a radius); `bg-primary` 7. `Button variant="default"` is the `bg-primary` look (198 tags give no variant).
- Outlined buttons: `variant="outline"` 313 tags; strings with `border-white/40`, `/50`, `/60`, `/70` or `border-white` (outlined on navy) 24; strings with a navy or ink border and navy or ink text 6.
- Other button like controls: `OUTLINED` in `SiteFooter.tsx` (`rounded-lg border border-white/70`), `MENU_BUTTON` in `headerParts.ts`, `SearchTrigger` link (`border-[1.5px] border-white/75`), filter and view buttons in `FilterDropdown`, `FilterChip`, `AppearanceControl`, `Pager`'s `LINK` string.

### More than one card style

- Shadcn `Card`: 5 files import it (all sign in or account pages), 14 tags.
- Strings that draw a card with a border, a radius and a surface ground, by radius and ground (within one string):

| Radius | `bg-card` | `bg-surface` | `bg-surface-2` | `bg-raised` | `bg-background` | `bg-white` |
|---|---|---|---|---|---|---|
| `rounded-md` | 13 | 26 | 26 | 0 | 86 | 0 |
| `rounded-lg` | 35 | 18 | 2 | 0 | 47 | 2 |
| `rounded-[10px]` to `rounded-[18px]` (10, 12, 14, 16, 18) | 0 | 9 | 5 | 0 | 5 | 0 |
| `rounded-xl` | 166 | 24 | 2 | 4 | 15 | 1 |
| `rounded-2xl` | 1 | 12 | 0 | 0 | 0 | 0 |

  `bg-background` strings include fields and buttons as well as boxes. Of 221 `rounded-xl` strings with a border and any of these grounds (`bg-muted` also counted), 121 also carry `shadow`, `shadow-xs`, `shadow-sm` or `shadow-md`.
- Strings with `border-hairline` 209; strings with `border-border` 214 (97 in admin).
- Card shaped parts defined locally: `Card` in `areas/admin/newsletter/TemplateChooser.tsx`, `areas/events/components/discovery/Rail.tsx`, `areas/scanner/components/HowToScanCards.tsx`; home cards in `components/home/` (`SideCard` `rounded-[10px] ... p-[18px]`, `DoorsBand` `rounded-[10px] border border-t-[3px]`, `UpcomingList` and `LighterEvents` `rounded-xl` and `rounded-[10px]` lists, `SponsorPanel` `rounded-xl`, `HomeHero` `rounded-2xl p-[22px]`); `MobileMenu` `CARD` string (`rounded-[14px] border border-hairline bg-surface shadow-xs divide-y`); My LCA `NextEventCard` (`rounded-xl border bg-card p-5 shadow-sm`).
- Left accent border strings (`border-l-4` or `border-l-[3px]`): 13 in 13 files.

### More than one page header

- `PageHero`: 40 tags in 37 files (see Page headers).
- Own navy hero written in the page: `EventHeader`, `TournamentDetailPage`, `TournamentPairingsPage`, `HomeHero`, `NewsletterHead`, `LetterEditor`, `BoardInboxPage`, `MyRegionPage`, `MyRegionClubPage`, `YourClubPage`, `TournamentManagePage`, `ForgotPasswordPage`, `ResetPasswordPage`, `FinishProfilePage`, `AccountSecurityPage`, `FamilyViewBanner`. Strings with a navy ground, white text and a 3 px or 4 px gold bottom border: 17 in 16 files. Bottom border `border-b-[3px] border-lca-gold`: 13 strings in 12 files; `border-b-4 border-lca-gold`: 6 in 6 files.
- Club pages: `ClubCover` (photo or colour block, no navy band).
- Plain h1 with no hero band (by distinct h1 class set, outside fixtures): `font-bold text-2xl text-ink` 7 tags; `font-semibold text-2xl text-ink` 9; `font-bold text-3xl text-ink` 8; `font-bold mt-4 text-2xl text-ink` 7; `font-bold font-heading ...` in 4 live files. Pages in this group include Give, Join and renew, Household checkout, Donation success, Membership success, Give thanks, Email preferences, Email unsubscribe, Series standings, live pairings, TV, Shared game, club confirm and reply pages.
- h1 tags outside fixtures: 76, with 37 distinct class sets.
- Page content column: `mx-auto max-w-6xl px-6` appears 68 times; `mx-auto max-w-6xl px-4 sm:px-6` 21; `mx-auto max-w-6xl` alone 9; `px-8` once. `max-w-6xl` is in 139 uses in 85 files. No `container` class is used.

### More than one badge, chip or pill

- `StatusBadge`: tone pill (10 looks) and status tag (8 statuses). 26 tags.
- `Badge` (shadcn): 4 variants, 1 tag.
- `FilterChip`: 36 tags.
- `StatusDot`: 4 tags.
- Local ones: `StatusChip` and `Chip` (`dashboard/rail/RailParts.tsx`), `HeroTag` (`home/HomeHero.tsx`), the US Chess badge function in `areas/membership/components/UsChessMembership.tsx`, the eyebrow pill in `PageHero` (`rounded-full border border-lca-gold/50 bg-lca-gold/15 px-2.5 py-0.5 text-[10px]`).
- Strings that draw a pill by class: `rounded-full` with `px-1.5` to `px-3`, `py-0` to `py-1` and small text: 71 in 45 files (24 admin). Exact `rounded-full px-2.5 py-0.5 text-xs`: 25 in 17 files. `inline-flex h-6 rounded-sm px-2`: 2. Gold tinted pill (`rounded-full`, `bg-lca-gold/10` to `/20`, border): 4. Muted pill (`rounded-full`, `bg-muted` or `bg-surface-2`): 11. Strings with a `bg-status-*-tint` ground: 14 in 7 files. Strings with a tone shade ground (`bg-ok-50` style): 139 in 53 files (78 in admin). Strings with Tailwind palette tint grounds (`bg-emerald-*`, `bg-red-*`, `bg-amber-*`, `bg-blue-*`): 12 in 3 files.
- Small caps labels (`uppercase`, a `tracking-*` class and small text): 69 in 50 files.

### More than one date block

- `DateBlock` (`components/DateBlock.tsx`): 10 tags, 6 files. Frame `w-16` (or `w-[4.75rem]`), `rounded-lg`, `bg-surface`; order weekday, day, month; day `text-xl`.
- `HomeDateBlock` (`components/home/HomeDateBlock.tsx`): 3 tags. Frame `w-16`, `rounded-[10px]`, `bg-surface-2`; order month, day, weekday; day `text-base`; month in `text-gold-ink`.
- `NextEventCard` date tile in `components/dashboard/rail/HomePanel.tsx`: `w-14`, `rounded-lg`, navy weekday strip, day `text-2xl`, month under.
- Date text without a tile: `formatDate` is called in 59 files; `toLocaleDateString`, `toLocaleTimeString` or `toLocaleString` is called 78 times in `src` (9 files use `toLocaleDateString`), for example in `lib/posts.ts`, `dashboard/rail/railWords.ts` and `pages/TournamentDetailPage.tsx`.

### More than one loading or empty pattern

- Loading: `LoadingLine` in `App.tsx` (spinner and words, full height); `PageHold` (blank full height); `LoadingRows` and `LoadingBar` (grey blocks, no motion); `Loader2` icon with `animate-spin` in 14 files; plain "Loading…" text lines in 50 files (68 uses); local skeleton or loader functions (`HomeHeroSkeleton`, `RailSkeleton`, `DirectoryLoading`, `ChampionsLoading`, `CaptureLoading`, `ReviewLoading`, `ChildPageLoader`, `StillLoading` x2).
- Empty: no shared component. Strings with `border-dashed` 53 in 41 files (19 in admin); `HonorBoardPlaceholder`; centered muted blocks with `py-6` to `py-24`: 15.
- Errors and notices: `ErrorBoundary` (1), `OnDemand` notice (7 importers), `FieldError`, `ErrorSummary`, `SendFailure` (3 pages), many local notice functions (see States).

### More than one dropdown or menu

- `ui/select.tsx` (Radix): 0 importers. Native `<select>`: 59 tags in 36 files.
- `FilterDropdown` (2 importers), `MultiSelectDropdown` (0 importers), both with the same trigger class strings.
- `AboutMenu` and `MyLcaMenu` (`useNavMenu`).
- Hand written menus with a document `mousedown` or `pointerdown` listener to close: 12 files (`FilterDropdown`, `MultiSelectDropdown`, `Navbar`, `MembersExportMenu`, `MoreOptions`, `FootBar`, `LetterEditor`, `HelpMark`, `TournamentMap`, `GameActions`, `DownloadMenu`, `TextSizeMenu`).
- Native `<details>`: 14 tags in 14 files.
- Radius of menu panels: `rounded-xl` (AboutMenu), `rounded-lg` (FilterDropdown, MultiSelectDropdown, StaleFeedDot).

### More than one way to draw a link

- Inline text links: 209 `Link` or `a` tags carry an underline token. 28 distinct combinations of underline kind, offset and colour. The largest: `underline underline-offset-2` with no colour 40; `hover:underline` only with `text-ink` 34; `underline underline-offset-2 text-ink` 29; `underline underline-offset-4 text-ink` 27; `underline` with no offset or colour 18; `hover:underline` with `text-gold-ink` 15.
- Counts of the underline tokens across `src`: `underline-offset-2` 111 uses in 75 files; `underline-offset-4` 87 in 57; `hover:underline` 124 in 77; `hover:no-underline` 27 in 20.
- Link styled as a button: `Button asChild` 163 tags. Plain `Link` or `a` with button like classes: 21 `Link` tags and 10 `a` tags (rounded, padding, background or border, and a height class). `Link` tags with a gold fill: 8; with a navy fill: 8.
- Brand gold text: `text-lca-gold` 56 uses in 20 files; `text-gold-ink` 146 uses in 62 files. `index.css` adds an underline to `p > a.text-lca-gold` under the new look.
- `Link` tags with no `className`: 144 of 475; `a` tags with no `className`: 29 of 128.
- Facebook links: `text-facebook-link` token, and `#1877F2` typed in `Footer.tsx`.

### More than one dialog or sheet

- `ui/dialog` (Radix with shadcn styling, `bg-black/80` overlay): 20 files.
- Own overlay on Radix Dialog: `SearchPanel` (`bg-black/50`, `rounded-2xl`), `MobileMenu` (`bg-black/50` scrim, full or drawer), `TournamentDetailPage` registration dialog (`fixed inset-0 z-50 ... bg-black/50`), `MemberDeleteDialog` (`z-[90]`), and 7 admin newsletter files (`HelpWalkthrough`, `NewsletterHead`, `SendLater`, `SendQuestion`, `SidePreview`, `TemplateChooser`, `WhoGetsIt`) with overlays at `z-[80]` or `z-[90]` and `bg-brand-navy/55`.
- Own overlay with no dialog library: `ConfirmDialog` and `DirectorsModal` (`fixed inset-0 z-50`, `rgba(0,0,0,0.45)` typed in the style), `MemberSeatsCell` (`z-40`, `z-50`), `PeopleLetter` and `AdminNewsletterPage` (`z-[70]`), `CornerCheck` (`z-50`).
- `fixed inset-0` occurs 21 times in 18 files.
- `aria-modal` is written by hand 12 times in 10 files.
- Overlay layers by class: `z-50` (ui dialog, search panel, registration dialog, confirm dialogs), `z-[70]`, `z-[80]`, `z-[90]`. The full z-index count is in `tokens-code.md`.

### More than one table, input or label

- Table: `ui/table` (12 tags) against 25 native `<table>` tags.
- Inputs: `Input` 198 tags against native `<input>` 119 tags (text like types: 13 `text`, 11 `search`, 7 with no type, 4 `number`, 3 `email`, 2 `date`, 1 `time`).
- Label: `Label` 207 tags against native `<label>` 134 tags.
- Textarea: `Textarea` 10 tags against native `<textarea>` 25 tags.

### Other doubles

- Logo: `LcaLogo` (full colour) and `LcaMark` (one colour). Inline rook paths: `Seal` draws `LcaMark`. `public/favicon.svg` holds the same path.
- Maps: SVG map (`components/map`) and Google map (`areas/clubs/components/LCAMap.tsx`).
- Headers and footers present in code but not reached at current switch values: `TodaysHeader`, `SiteHeader`, `MobileAppBar`, `Masthead`, `HomeHeader`, `TodaysFooter`, `ColophonFooter`, non family `SiteFooter`.
- Default `ErrorBoundary` strings, `OnDemand` strings and the nav notices are separate text constants.
- Scoped looks: `ThemeScope` (6 importers) with scopes base, heritage, live, scholastic; `HeritageLayout` wraps six pages.

## Files not covered in the tables

- `src/components/dashboard/` (tab lists and the My LCA rail), `src/components/auth/` (route guards), `src/components/announce/` (announcement draft editor), `src/components/home/` (25 component files plus data files for the home page), `src/components/search/` (model and hooks).
- Admin only components under `src/areas/admin/`.
