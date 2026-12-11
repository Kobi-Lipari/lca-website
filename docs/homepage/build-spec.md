# LCA homepage: build spec

Final design, decided December 11, 2026. This file and the folder beside it are everything needed to build the new homepage.

- `mockup/index.html`: the final design as a working page. Open it in a browser, with `mockup/img/` beside it. It shows the whole page at 1440, 1200, 820 and 390 px, light and dark, news with posts or empty, and the side panel on three different days. When this spec and the mockup disagree, this spec wins. For any value this spec leaves out, read the mockup's markup.
- `screenshots/`: full-size pictures of the mockup (the list is at the end).
- Repo state when this was written: `main` at `e99d934f`. Nothing in `src/` was changed for this spec.

## Contents

1. Ground rules
2. Page order
3. Heritage look: tokens
4. Breakpoints
5. Sections 1 to 11, in page order
6. Links
7. Data sources
8. Existing pieces to reuse, and what is new
9. Still unbuilt, and open questions
10. Build order
11. Checks before switching it on
12. Screenshot list

## 1. Ground rules

- Put every change behind switches in `src/lib/features.ts`, off by default. Suggested switches: `homeV2` for the page, plus `homeTrustLine`, `homeSidePanel` and `mastheadTucked` if a part needs to ship alone. `newHome` stays on as today until `homeV2` replaces it.
- Extend the pieces that already exist (section 8). Don't fork them.
- Use real data only. The mockup's placeholders are labelled in section 7.
- Type: headings use Fraunces. Everything else, including dates, counts and small print, uses Geist with tabular numbers. No Geist Mono anywhere on public pages.
- Every section must work at 390, 820, 1200 and 1440 px wide, in light and dark.
- Use the copy exactly as written here. Write it in sentence case and use no dashes in sentences.
- Take every link from `src/lib/nav.ts` by its id. Never hard-code a path, so links move when a switch moves a page.
- Nothing printed or mailed: LCA no longer prints membership cards, and nothing on the homepage may mention a card.

## 2. Page order

| # | Section | Shown when |
|---|---|---|
| 1 | Header (masthead) | Always |
| 2 | Top section: photo, headline, search, chips, Glass event panel | Always |
| 3 | Trust line, on the bottom of the photo | Always |
| 4 | Event list with side panel | Always (empty state below) |
| 5 | Start here (three door cards) | Always |
| 6 | News | Only when there is a post in the last 30 days. Otherwise nothing renders and Clubs moves up |
| 7 | Clubs (Louisiana map) | Always |
| 8 | Champions (honour roll) | Always |
| 9 | Membership (compact) | Hidden for signed-in members whose membership is active, as today |
| 10 | Footer (colophon) | Always |
| 11 | Phone tab bar | Phones only, as today |

## 3. Heritage look: tokens

The Heritage look already exists in the repo (`themeHeritage`, on). Its values should match these. If one differs, this table wins for the homepage.

| Token | Light | Dark |
|---|---|---|
| Page background `--bg` | `#FBFAF6` | `#11151F` |
| Soft background `--bg2` (bands, date blocks) | `#F3EFE4` | `#181D2A` |
| Card `--card` | `#FFFFFF` | `#181D2A` |
| Ink `--ink` | `#1A2744` | `#EDE7D9` |
| Muted text `--mute` | `#5D6272` | `#AAA497` |
| Lines `--line` | `#E2DCCB` | `#2F3442` |
| Gold `--acc` (rules, ticks, seal) | `#C8A94A` | `#D9BF73` |
| Gold text `--acct` (links, labels) | `#8A6D1E` | `#D9BF73` |
| Primary button | navy `#1A2744` on white text | gold `#D9BF73` on `#11151F` text |
| Hero navy (photo overlay) | `#0D1322` | `#0B0E15` |

- **Fonts:** headings use Fraunces 600, line height 1.1, letter spacing -0.01em. Body and interface text use Geist 400, 500, 600 and 700. Numbers are tabular.
- **Sizes:** body 15px/1.5. Small print 12px on desktop and 13px on phones, in muted Geist. Section headings 28px (23px on phone). Big headings 34px on phone.
- **Caps label:** Geist 600 11px, letter spacing 0.1em, uppercase, muted. Gold text when it labels a section.
- **Corners:** 6px for buttons and inputs, 10px for cards and date blocks, 16px for the Glass panel, 99px for chips.
- **Buttons:** 11px × 17px padding, Geist 600 14px. The gold button is `#C8A94A` with navy text. The outline button has a 1px border in the current colour.
- **Chips:** Geist 500 13px, 7px × 12px padding, 1px line border. The selected chip is filled navy.
- **Section padding:** 44px × 40px on desktop, 34px × 28px on tablet, 28px × 18px on phone. Content is 1120px wide at most. The event list area goes up to 1320px.
- **Date block:** 64px wide, `--bg2` fill, 1px line, 10px corners. The month is gold-text 11px bold caps, the day Geist 700 22px (16px for a range like "16–18"), the weekday 11px muted.

## 4. Breakpoints

Use container queries on the page width, or media queries. The mockup uses container queries.

| Name | Width | Notes |
|---|---|---|
| Phone | up to 600 px | One column. Bottom tab bar. Masthead on two lines |
| Tablet | 601 to 900 px | Masthead smaller, Donate hidden, Glass panel under the headline |
| Desktop | 901 to 1399 px | Full layout. Side panel from 1100 px |
| Wide | 1400 px and up | Fourth side card, all seven trust items |

## 5. Sections

### 5.1 Header (A2 masthead, tucked, with no top strip)

The old thin strip above the masthead (date, since-1915 note, affiliate, Donate, Log in) is removed. Its items move like this:

| Item | Where it goes |
|---|---|
| Today's date | Not shown. The top section's status line already says what is on the calendar |
| Since 1915 | Trust line ("1915 founded") and footer |
| US Chess state affiliate | Trust line and footer |
| Log in | Desktop and tablet: on the logo line. Phone: bottom tab bar (becomes My LCA when signed in) |
| Donate | Desktop: outline button on the logo line. Tablet: hidden there. Phone: gold button in the Menu sheet. Footer on every size |

**Desktop (901 px and up).** Measured height is 130 px.
- Padding is 16px top and 40px at the sides.
- Logo line (14px gap below):
  - Left: "Search" with a 13px magnifier, Geist 500 14px muted. It opens site search.
  - Centre: 58px logo, a 14px gap, then "The Louisiana Chess Association" in Fraunces 600 40px, letter spacing -0.02em.
  - Right: "Log in" (Geist 500 14px), then a "Donate" outline button (1px ink border, 6px × 12px, 6px corners). They are 14px apart.
- Ruled nav:
  - A 3px double rule in ink above and a 1px rule below, with 10px padding, centred, 26px gaps, Geist 500 14px.
  - Links: Tournaments, Clubs, Scholastic, News, Champions, Membership, About, then **Join** in gold text, bold.
- Signed in: "Log in" becomes "My LCA" and opens the My LCA menu, as today.

**Tablet (601 to 900 px).** Measured height is 125 px. Logo 54px, name 32px, nav 13px with 16px gaps, side padding 28px. Donate is hidden.

**Phone (up to 600 px).** Measured height is 82 px.
- Padding is 10px × 16px.
- One row with space between: a magnifier icon on the left (muted, opens search), a 38px logo with "The Louisiana / Chess Association" on two lines (Fraunces 600 19px/1.08) in the centre, and "Join" (Geist 600 13px, gold text) on the right.
- Then a 3px double rule.
- The bottom tab bar stays as today: Tournaments, Clubs, Log in or My LCA, Menu.

**Phone Menu sheet.** "Menu" heading with a close ×, then the nav links as rows (Geist 500 17px, rules between, › on the right). Below them, two buttons side by side: **Donate** (gold) and **Contact** (outline). Under those, a small centred line: "US Chess state affiliate · since 1915".

**Inner pages.** These stay as today's condensed bar: 40px logo, the name at 22px, nav without Champions, Search, a Join LCA button, and a double rule under it.

**On scroll.** The homepage masthead folds into the inner-page bar once it leaves the screen.

### 5.2 Top section (A1 with the Glass event panel)

- Tournament photo, full bleed, darkened (brightness 0.6, saturation 0.85), with a navy gradient from left to right: `rgba(13,19,34,.93)` to `rgba(13,19,34,.4)`.
- Desktop layout: two columns, 1.35fr and 1fr, 40px gap, centred vertically. Padding is 60px top and bottom, above the trust line.
- Left column:
  - Status line: a gold dot, then "{N} events on the calendar · next one {Sat, Jan 16}". Geist 500 14px, `#DFE4EF`.
  - Headline: "Find your next game in Louisiana." Fraunces 52px desktop, 34px phone, white.
  - Line: "Tournaments, clubs and scholastic chess across the state, run by volunteers since 1915." 17px/1.5, `#DFE4EF`, at most 46 characters per line.
  - Search box: white, 10px corners, a magnifier, "Search tournaments and clubs", and a navy "Search" button inside it on desktop.
  - Chips: This weekend, Scholastic, Rated, New Orleans, Baton Rouge, Lafayette, North Louisiana. White text, white border at 40% opacity. On a phone they scroll sideways on one row.
- Right column, the **Glass panel**:
  - Fill `rgba(13,19,34,.55)`, 14px backdrop blur, 1px border in white at 20% opacity, 16px corners, 22px padding.
  - Top row: "NEXT UP" (Geist 600 12px caps, `#E2C873`) on the left, and a countdown pill on the right ("In 5 weeks"; gold tint `rgba(200,169,74,.18)`, text `#F1DC9A`, border `rgba(226,200,115,.45)`).
  - Date range: "Jan 16–18" in Geist 700 36px, letter spacing -0.03em.
  - Event name: Fraunces 600 23px, white.
  - Line: "{Saturday to Monday} · {City} · {Partner event | LCA event}", 14px, `#CFD6E4`.
  - "ALSO THAT WEEKEND" (caps label, `#AAB4C8`), then one row per side event: name on the left, "Sun, Jan 17" on the right, with thin rules between. Leave this block out when there are no side events.
  - Buttons: a gold "See the event" button (10px corners) and "All {N} events →" in `#E2C873`.
- Countdown: in weeks when 14 days or more away ("In 5 weeks"), in days when nearer ("In 3 days"), "Tomorrow", and "Today" or "On now".
- Tablet and phone: one column. The panel sits under the chips, still on the photo.
- Data: `selectHomeHero` picks the event. Side events are other events on the same weekend at the same city or venue.

### 5.3 Trust line (on the photo, one line)

A see-through strip on the bottom edge of the top section, inside the photo area.

- Style:
  - Fill `rgba(13,19,34,.62)`, 8px backdrop blur, a 1px rule in white at 14% opacity on top.
  - Padding is 14px top and bottom (12px on phone). Content is aligned with the page's content width.
  - Text is Geist 14px (13px on phone) in `#CFD6E4`. Numbers are Geist 700 18px (14px on phone) in white, tabular.
  - Items are divided by a 1px line in white at 22% opacity, with spacing either side of 22px on desktop, 16px on tablet and 10px on phone.
- **Always one line.** Use `white-space: nowrap` and `overflow: hidden`. Items appear in priority order by width and never wrap.
- Linked words get a gold underline: 1.5px thick, `rgba(226,200,115,.85)`, offset 4px. There are no arrows.

| Priority | Item | Shows from | Link |
|---|---|---|---|
| 1 | ✓ US Chess state affiliate (gold `#E2C873`, 600). Phone text: "✓ US Chess affiliate" | Every width | None |
| 2 | **300+** members | Every width | Membership |
| 3 | **25+** clubs | Every width | Club map (`clubMap`, `/clubs#map`) |
| 4 | **1915** founded | 601 px | None |
| 5 | **88** state champions on record | 901 px | State champions (`stateChampions`) |
| 6 | **5** regions | 1200 px | Board and regions (`boardRegions`) |
| 7 | Run by volunteers (pushed to the right end) | 1400 px | None |

- Checked in the mockup: 7 items at 1440, 6 at 1200, 5 at 1024, 4 at 820 and 3 at 390, all on one line. If real text runs longer than the mockup's, drop the lowest-priority item rather than wrap. A `ResizeObserver` fallback that hides from the bottom of the list is fine.
- **The count of upcoming events is not in the trust line.** It changes every week. It already appears in the top section's status line and in the event list heading.
- Figures:
  - **State champions:** count the rows in `state_champions` where `kind = 'state'`. That is 88 today: 87 from migration 0056 (1915 to 2025) plus 2026 from migration 0058. One row is one title. 48 different people have won it, if a count of people is ever wanted instead. Read it live through `getChampions`.
  - **Clubs:** count live from the club list and show it rounded down to a "+" figure (25+).
  - **Regions:** 5 (the regions list).
  - **Members:** "300+" is the figure the site already uses (Membership, Give and Clubs pages). Replace it with a live, rounded-down count only once there is an agreed rule (section 9).
- Facts used are only ones the site already states. There is no nonprofit or 501(c)(3) claim anywhere in the repo, so the strip makes none.

### 5.4 Event list with side panel

**Heading row.**
- "Coming up" (section heading), then "{N} events · {January} to {March 2027}" in small print.
- "All tournaments →" on the right, in gold text, links to Tournaments.

**Filter chips.** All (selected), Scholastic, LCA events, Partner events, Near me. They filter the list in place. "Near me" asks for location once.

**List.**
- One card with rows divided by rules.
- Each row: a date block, then the event name (Geist 600 16px/1.3) and "{Sat, Jan 16 – Mon, Jan 18} · {City}" in small print, with tags on the right on desktop (Blitz, Scholastic and so on).
- Under the name: "Details →" (gold text) and "＋ Add to calendar" (muted), both Geist 600 13px.
- No tags on phone.
- Empty calendar: "Nothing on the calendar right now." plus the "Add the LCA calendar" card.

**Layout by width.**
- 1100 px and up: two columns, 2.2fr and 1fr, 32px gap, 1320px wide at most. The side panel is a column of cards with 14px gaps.
- 601 to 1099 px: the list is full width, with 2 side cards side by side under it.
- Up to 600 px: 1 side card under the list.

**Side cards.** Every card: white card, 1px line, 10px corners, 18px padding, caps label first.

| Key | Label | Content | Source |
|---|---|---|---|
| weekend | THIS WEEKEND | With events that Fri to Sun: the event, "Sat to Mon · New Orleans", any side events, "See the weekend →". With none: "No tournaments on Dec 12 and 13, but clubs meet", then up to 3 clubs meeting that Fri to Sun (name left, "Tonight, 7:00 PM" / "Today, 10:00 AM" / "Sat, 10:00 AM" right), then "Next tournament: Sat, Jan 16 in New Orleans" | Calendar plus club meeting times |
| closing | ENTRIES CLOSE SOON | Event name, "Entries close Thursday at midnight", an "Enter now" button | LCA events with online entry closing within 7 days |
| scholastic | NEXT SCHOLASTIC EVENT | Date block, the name, "Sun, Jan 17 · New Orleans", "Then: {next one}, {date}", "All scholastic events →" (to Tournaments with `?type=scholastic`) | Calendar, Scholastic tag |
| champion | NEWEST STATE CHAMPION | 56px round photo with a 2px gold ring, the name in Fraunces 17px, "{2026} Louisiana State Champion", "Champions since 1915 →" | `getChampions`, newest state row |
| newsletter | THE LCA NEWSLETTER | "Events, results and club news by email", an email field and a "Sign up" button | **Needs a public sign-up (section 9)** |
| results | LATEST RESULTS | "Final standings from {event}", top finishers, "See the results →" | Standings of the latest finished LCA event (`homeResults` is off today) |
| subscribe | NEVER MISS ONE | "Add the LCA calendar to your phone", "New events show up in Google, Apple or Outlook calendars by themselves.", a "Subscribe" outline button | Existing webcal feed (`eventsView.ts`, `webcal://{host}/api/events/feed`) |
| organizers | ORGANIZERS (soft background) | "Running an event?", "List it here so players can find it.", "Add your tournament →" | Links to the Run a tournament page (section 9) |

**Rule for which cards show.**
1. **This weekend** is always first.
2. **Entries close soon** is next, only while an LCA event with online entry closes within 7 days.
3. **One rotating card** comes third. The pool is scholastic, champion, newsletter and results. Keep only the cards that have something to show. Pick one by day of the year modulo the pool size, so the card changes daily and is stable within a day.
4. Then **Add the calendar**, then **Running an event?**
5. Count by width: 4 cards at 1400 px and up, 3 from 1100 to 1399, 2 on tablet, 1 on phone. Cards drop from the end of the order.

Until the newsletter sign-up and results exist, leave those two out of the pool.

### 5.5 Start here (A1 door cards)

- A band on `--bg2` headed "Where do you want to start?"
- Three cards side by side (one column on phone). Each has a 3px gold top border and 20px padding.
- Each card has a Fraunces 20px heading and a muted line, then links as rows divided by rules: the link text in Geist 600 14px on the left, a gold → on the right.

| Card | Line | Links |
|---|---|---|
| I want to play | Find a game near you, from club nights to rated weekends. | Find a tournament · Find a club · Join LCA |
| My child plays | Chess for students and families, kindergarten to 12th grade. | Scholastic tournaments · Scholastic programs · Find a club |
| I run a club or tournament | List events, update your club and reach new players. | Run a tournament · List or update your club · Suggest a club |

Where each link goes is in section 6. Two of them still need work (section 9).

### 5.6 News (A2)

- Heading row: "News" on the left. On the right: "Follow" (muted), then "Facebook" and "Instagram" links in gold text.
- Desktop is two columns:
  - **Lead:** the newest post that has a photo. Large photo, then "FACEBOOK · SAT, DEC 5" (caps label), the title in Fraunces, and "Photo post · View on Facebook →".
  - **In brief:** the other recent posts as dated briefs (source and date, then the title in Fraunces). A long post shows 3 lines and "Read the rest on Facebook →". A post that links out gets a ↗.
- **From Instagram:** a row of six square photos with "Follow on Instagram →". Shown only with the existing `instagram` switch on.
- Phone: one column, the lead first.
- **Empty:** when there is no post from the last 30 days, the whole section is not rendered. No heading, note or placeholder. Clubs moves up. Posts get a 30-day end date from the news work in progress (migration 0110, not merged yet).

### 5.7 Clubs (A2 map)

- Two columns.
- Left: Louisiana drawn in the rook outline, with gold dots and labels for Shreveport, Ruston, Monroe, Baton Rouge, Slidell, Lafayette, Lake Charles and New Orleans.
- Right:
  - "CLUBS" caps label, then the heading "25+ clubs, from Shreveport to Slidell".
  - Five region rows (Fraunces name, muted towns):
    - North Louisiana: Shreveport, Monroe, Ruston
    - Baton Rouge / East Central: Baton Rouge, Gonzales
    - New Orleans Metro: New Orleans, Kenner, Gretna, Slidell, Mandeville
    - Lafayette / South Central: Lafayette, Houma, Morgan City, Opelousas
    - Lake Charles / Southwestern: DeRidder and the southwest
  - An "Open the club map" button.
- Phone: the map above the list.
- Club count and towns come from the club list.

### 5.8 Champions (A2 honour roll)

- Centred: "HONOUR ROLL" caps label, "Louisiana State Champions", and the line "From 1915 to today" in italic.
- Four portraits in black and white, each with a big year (Fraunces, gold text) and the name: 2026 Dr. Robert Forney, 2025 Nicholas Matta, FM, 1967 Jude Acers, 1923 Carlos Torre Repetto.
- Under them, decade links: 2020s … 1950s, Earlier. They open the champions page at that decade.
- Phone: two columns of portraits.
- Data from `getChampions`. Show the newest, the one before it, then two historic picks with photos (an admin choice, defaulting to these two).

### 5.9 Membership (A2 compact)

- About a third of a screen on desktop. Two columns, 1.25fr and 1fr, 48px gap, 1px rule above.
- Left:
  - "MEMBERSHIP" label, then "Join the Louisiana Chess Association" (Fraunces 30px).
  - Six benefits in two columns, each with a gold ✓, Geist 15px:
    1. Enter LCA tournaments across Louisiana
    2. Your member profile, linked to your US Chess ID
    3. The LCA newsletter by email
    4. A vote in LCA board elections
    5. Register and pay for events online
    6. Keep scholastic chess growing
  - Then "See everything membership includes →" (to Membership).
- Right:
  - A ruled price list from `tierCopy.ts` and `MEMBERSHIP_TIER_PRICES`:
    - Adult, 18 and up, $15 /yr
    - Scholastic, Kindergarten to grade 12, $5 /yr
    - Family, You and up to 3 children, $25 /yr
    - Senior, 65 and up, $10 /yr
  - Then a "Join LCA" button and "Already a member? Renew".
- Phone: one column, benefits in one column.
- No card, no printed items and no entry discounts. Hidden for signed-in members whose membership is active.

### 5.10 Footer (A2 colophon)

- Centred: the logo, "The Louisiana Chess Association" (Fraunces), and the italic line "Louisiana's chess community since 1915 · US Chess state affiliate · Run by volunteers".
- One row of links: Tournaments, Clubs, Scholastic, News, Champions, Membership, Board, Bylaws, Contact, Donate.
- Then "Appearance: Light · Dark · Automatic".
- Reuse `SiteFooter` and its `TRUST_FACTS`.

### 5.11 Phone tab bar

Unchanged: Tournaments, Clubs, Log in or My LCA, Menu. The Menu sheet is described in 5.1.

## 6. Links

| Place | Text | Nav id or target |
|---|---|---|
| Header | Search | `search` (site search; `siteSearch` switch) |
| Header | Log in / My LCA | sign-in / `myLca` |
| Header | Donate | `donate` (dialog today, `/give` with `newMembership`) |
| Header | Tournaments, Clubs, Scholastic, News, Champions, Membership, About | `tournaments`, `clubs`, `scholastic`, `news`, `stateChampions`, `membership`, `about` menu |
| Header | Join | `membership` (join slot from `headerParts.joinSlotOf`) |
| Top | Chips | Tournaments with the matching filter: This weekend `?when=weekend`, Scholastic `?type=scholastic`, Rated `?rated=1`. The city and region chips need a new filter (section 9) |
| Top | See the event / All N events | That event's page / `tournaments` |
| Trust | members / clubs / state champions / regions | `membership` / `clubMap` / `stateChampions` / `boardRegions` |
| Events | Details / Add to calendar | Event page / that event's .ics |
| Side cards | See the weekend / Enter now / All scholastic events / Champions since 1915 / Subscribe / Add your tournament | `tournaments?when=weekend` / the event's register page / `tournaments?type=scholastic` / `stateChampions` / webcal feed / Run a tournament page |
| Doors | Find a tournament, Find a club, Join LCA | `tournaments`, `clubs`, `membership` (all built) |
| Doors | Scholastic tournaments, Scholastic programs | `tournaments?type=scholastic` (the filter reads `type`), `scholastic` (built) |
| Doors | Run a tournament | Today `/dashboard`. **Needs a public page** (section 9) |
| Doors | List or update your club | Today `/contact?subject=club`. **Should send signed-in club keepers to `/my/club/:slug`** (section 9) |
| Doors | Suggest a club | `/clubs/suggest` (built, `newClubs` on) |
| News | Facebook / Instagram / post links | The LCA pages and each post's own link |
| Clubs | Open the club map | `clubMap` |
| Champions | decades | `stateChampions` at the decade |
| Membership | See everything / Join LCA / Renew | `membership` / join / renew |

`tournamentFilters.ts` already reads `when` (any, weekend, 30-days, 3-months, past), `type` (all, scholastic, open, blitz-rapid), `rated=1`, `lca=1` and `here=1`. The event list chips map to these: LCA events `lca=1`, Near me `here=1`. There is no city or region filter yet.

## 7. Data sources

| Shown | Source | In the mockup |
|---|---|---|
| Events, status line, Glass panel, list, weekend card, scholastic card | `getClearinghouse(true, 'home')`, `louisianaFirst`, `selectHomeHero`, `upcomingRows` | Real calendar as of Dec 11, 2026 |
| Club meeting times (weekend card) | Club list meeting times | Real (Slidell Fri 7:00 PM, Baton Rouge Sat 10:00 AM, Monroe Sat 10:00 AM) |
| News | `getPosts` | Real titles. One brief and the Instagram photos are samples |
| Champions | `getChampions` | Real |
| Prices | `tierCopy.ts`, `MEMBERSHIP_TIER_PRICES` | Real |
| Trust figures | See 5.3 | 300+, 25+, 5, 1915, 88 |
| Entries close soon, Latest results | Not available yet | Samples |

## 8. Existing pieces to reuse, and what is new

| Piece | File | Change |
|---|---|---|
| Page | `src/components/home/NewHome.tsx` | New section order (section 2). Load champions whenever the trust line or side panel needs them, not only with `homeChampions` |
| Header | `src/components/layout/SiteHeader.tsx`, `Navbar.tsx`, `headerParts.ts`, `SearchTrigger.tsx` | Tucked masthead variant without the strip, as in 5.1. Fold to the inner bar on scroll |
| Phone menu | `MobileMenu.tsx`, `sheetParts.ts` | Add the Donate and Contact buttons and the affiliate line |
| Tab bar | `BottomTabs.tsx`, `BottomDock.tsx` | No change |
| Top section | `HomeHero.tsx`, `HomeSearchBand.tsx`, `@domain/events/homeHero` | Glass panel, side events, countdown wording |
| Trust line | **New**: `src/components/home/TrustLine.tsx` | Strip, priority list, one line |
| Event list | `UpcomingList.tsx`, `homeRows.ts`, `eventWords.ts` | Row layout in 5.4, filter chips |
| Side panel | **New**: `src/components/home/SidePanel.tsx` plus one file per card, and a pure `pickSideCards(width, date, available)` in `domain/` with unit tests | Order, rotation, count by width |
| Calendar feed | `src/areas/events/components/discovery/eventsView.ts` | Reuse the webcal address |
| Doors | `DoorsBand.tsx`, `DoorLinks.tsx`, `doorsData.ts` | Copy as in 5.5. Two destinations in section 9 |
| News | `NewsBand.tsx` | A2 layout. Render nothing when empty |
| Clubs | **New** band, `src/components/home/ClubsMapBand.tsx` | Reuse the club list and regions. The rook-shaped Louisiana outline is in the mockup as an SVG path |
| Champions | `ChampionsBand.tsx` | Honour roll layout |
| Membership | `MembershipBand.tsx` | Compact layout and six benefits |
| Footer | `SiteFooter.tsx` | Colophon variant |
| Look | `themeHeritage` tokens | Check the values in section 3 |

## 9. Still unbuilt, and open questions

1. **Run a tournament page.** Today the door asks people to log in and opens My LCA. Directors find their tools there, but a first-time organizer finds nothing on how to get an event listed. Build a public page with the steps to list or sanction an event, who to contact, and a button into the director tools. The "Running an event?" side card links here too.
2. **List or update your club.** Send a signed-in club keeper (`clubKeepers` on) straight to `/my/club/:slug`. Everyone else keeps the contact form.
3. **Newsletter sign-up.** The newsletter today is sent from the admin mail pages to people already on the lists. A public sign-up (form, list, confirmation email) is needed before the newsletter side card can show. The membership benefit line is fine without it.
4. **Latest results card.** It needs standings of the most recent finished LCA event on the homepage (`homeResults` is off).
5. **Entries close soon card.** It needs entry close dates for LCA events with online entry.
6. **Member count.** Keep "300+" until the board agrees a rule for a live, rounded-down count.
7. **City and region chips.** New Orleans, Baton Rouge, Lafayette and North Louisiana need a city or region filter in `tournamentFilters.ts`. Partner events needs the opposite of `lca=1`.

## 10. Build order

Each step is its own pull request behind its switch, with tests, checked at 390, 820, 1200 and 1440 px in light and dark.

1. Look tokens check (section 3) and the tucked masthead with the strip removed, including the phone Menu sheet.
2. Top section with the Glass panel, and the trust line.
3. Event list layout and the side panel with `pickSideCards` and its tests. Ship the weekend, scholastic, champion, subscribe and organizers cards first.
4. Start here copy. Then the two destinations from section 9, items 1 and 2.
5. News A2 and the empty rule.
6. Clubs map band and the champions honour roll.
7. Compact membership band and the footer colophon.
8. Put the page together in `NewHome` in the order of section 2, behind `homeV2`.
9. Later: newsletter sign-up, results card, entries closing card.

## 11. Checks before switching it on

- [ ] Every link in section 6, signed out, as a member, as a club keeper and as a director.
- [ ] Trust line on one line at 360, 390, 601, 820, 901, 1024, 1200, 1400 and 1440 px.
- [ ] Header heights about 130, 125 and 82 px. The masthead folds on scroll.
- [ ] Side panel shows 4, 3, 2 and 1 cards at the four sizes, and the rotating card changes at midnight Central time.
- [ ] News section absent with no post in 30 days.
- [ ] Membership band hidden for an active member.
- [ ] Dark mode on every section. Accessibility checks (axe) pass. Keyboard focus visible on every link and chip.
- [ ] No mention of a printed card. No Geist Mono.

## 12. Screenshot list

All in `screenshots/` and taken from `mockup/index.html` at full size.

| File | Shows |
|---|---|
| `home-1440-light.webp` | Whole page, wide desktop |
| `home-1200-light.webp` / `home-1200-dark.webp` | Whole page, desktop, light and dark |
| `home-1200-news-empty.webp` | Whole page with no recent news: the section is gone |
| `home-820-light.webp` | Whole page, tablet |
| `home-390-light.webp` / `home-390-dark.webp` | Whole page, phone, with the tab bar |
| `header-1200.webp`, `header-820.webp`, `header-390.webp` | Masthead, top section and trust line |
| `phone-menu-390.webp` | Phone Menu sheet with Donate and Contact |
| `trust-1440.webp`, `trust-1024.webp` | Trust line with 7 and 5 items |
| `side-panel-1440-fri.webp` | 4 cards; a weekend with no tournament, so clubs meeting |
| `side-panel-1200-sat.webp` | 3 cards, the next day: the rotating card has changed |
| `side-panel-1200-busy-sample.webp` | A sample busy week with Entries close soon |
| `side-panel-820.webp`, `side-panel-390.webp` | 2 and 1 cards under the list |
| `side-cards-all-1200.webp` | All eight cards |
