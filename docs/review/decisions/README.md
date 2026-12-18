# Decision pictures: W28, W29, W30, W31, W33

Pictures for five entries of the visual review work list (W28, W29, W30, W31, W33), so the owner can see the options before deciding. Pictures only: no product code, switch or test is changed by this folder.

## How to read these pictures

- **"Today" pictures** are the real pages of the current main branch, built with the repo's fixture data and light mode. Names, dates and clubs on them are fixture data, not real people or events.
- **Every option picture is a mockup.** It is the same page with the change drawn on top, in the browser only. Nothing shown as an option exists on the site, and none of it is built.
- Every option file name says what it is: `W29-membership-b-390.png` is Membership, option b, 390 px wide. The number at the end is the page width in pixels: 390 is a phone, 1280 is a desktop.
- `compare` and `side-by-side` pictures put "today" and the options next to each other with a label over each.
- Light mode only. None of these five changes depends on the color scheme, so dark is not shown. Ask if you want it.
- Full page pictures leave the footer out. The phone tab bar is hidden in them so it does not float in the middle of a long page.

## W28. Body text 16 px on phones (390 wide)

The entry: below 640 px, paragraph and list text is 16 px, supporting lines 14 px, nothing under 13 px.

The mockup lifts every text block in the page body that is 14 px to 16 px, and every one under 13.5 px (the 12 px lines) to 14 px. Headings, buttons, tabs, the header and the footer are left as they are.

| Page | Today | Option | Files |
|---|---|---|---|
| About LCA | `W28-before-390-about.png` | `W28-after-390-about.png` | `W28-side-by-side-390-about.png` |
| Membership | `W28-before-390-membership.png` | `W28-after-390-membership.png` | `W28-side-by-side-390-membership.png` |
| A club page (Baton Rouge Chess Club) | `W28-before-390-club.png` | `W28-after-390-club.png` | `W28-side-by-side-390-club.png` |

Measured page height at 390 wide, one screen taken as 844 px:

| Page | Before | After | More | In screens |
|---|---|---|---|---|
| About LCA | 2532 px (3.00 screens) | 2737 px (3.24 screens) | 205 px | about a quarter of a screen |
| Membership | 3454 px (4.09 screens) | 3660 px (4.34 screens) | 206 px | about a quarter of a screen |
| Club page | 2918 px (3.46 screens) | 3004 px (3.56 screens) | 86 px | about a tenth of a screen |

Smallest text left in the page body after the change: 14 px on About and Membership, 13.5 px on the club page (a line in the page header that the mockup does not touch). Nothing in the body is under 13 px. Text sizes found in the body before the change: About had 26 lines at 14 px and 5 at 12 px, Membership 27 at 14 px and 4 at 12 px, the club page 28 at 14 px and 1 at 12 px. The tournament rows (W21) were not measured here.

## W29. "No faces" picture band under the page header

The entry: a band 160 px tall on phones and 240 px on desktop under the page header, with no text on it, and nothing drawn when no picture is chosen.

There are no real photos in the repo for this. The bands are **stand-in drawings** made for this folder, only so the owner can judge the subject and the place of the band. The real photo is still to be chosen. The pink dashed line under each band is a label for these mockups only and is not part of the proposal. The band itself carries no text.

Subjects, the same on all three pages:

- **a** hands on a chess clock
- **b** boards seen from above
- **c** on Membership and Become a sponsor, a trophy table. On Scholastic, the outside of a venue. Both c drawings are in `standins/` if you want to see either one on any page.

Files, for each page (`scholastic`, `membership`, `sponsor`) and each width (`390`, `1280`):

- `W29-<page>-none-<width>.png`: today, nothing chosen, nothing drawn
- `W29-<page>-a-<width>.png`, `-b-`, `-c-`: the three options
- `W29-<page>-compare-<width>.png`: today and the three options together

The drawings are in `standins/` as SVG (`standin-a-clock.svg`, `standin-b-boards.svg`, `standin-c-trophy-table.svg`, `standin-c-venue-outside.svg`). They are drawn wide and cropped to the band, so a real photo should be chosen with that crop in mind (about 2.4 to 1 on a phone, about 5.3 to 1 on desktop). No person's face is drawn.

## W30. About LCA history strip

### Dated facts already written down in the repo

Searched: `docs/`, `docs/history/`, `docs/redesign/`, the heritage tests in `test/a11y/heritage.spec.ts`, `src/`, `functions/`, `migrations/` and `public/champions/`. Only these were used. Nothing was added from outside the repo, and none of it was checked against any outside source.

| Fact | Where it is written |
|---|---|
| **1915**, the year the LCA was founded, "as the site says it everywhere" | `src/components/home/trustFigures.ts` (`FOUNDED_YEAR`), `src/components/layout/Footer.tsx` ("Serving Louisiana players since 1915"), `src/components/PageHero.tsx` (the "Since 1915" mark) |
| **1915**, the first year of the State champions list: "Every Louisiana State Champion since 1915" | `src/areas/events/components/HonorBoard.tsx`, `src/components/home/ChampionsBand.tsx` ("From 1915 to today"), `migrations/0056_champions_import.sql` (header: "every Louisiana State Champion from 1915 to 2025 (87 rows)") |
| **87 years** with a state champion on file from 1915 to 2025, one row for each. 24 years between 1918 and 1945 have no row, so the list is not unbroken. With the 2026 row that is **88 years** | counted from the rows in `migrations/0056_champions_import.sql` and `migrations/0058_state_champion_2026.sql` |
| **2009**, the first year of the scholastic section champions (75 rows, 2009 to 2021 in the import) | `migrations/0056_champions_import.sql`, `src/pages/AboutChampionsPage.tsx` ("the scholastic section champions since 2009"), `src/lib/pageNames.ts` |
| **1923**, the oldest state champion with a portrait file. 26 of the 87 imported rows have a portrait, from 1923 to 2025 | `public/champions/photos/state-1923-*`, `migrations/0056_champions_import.sql`, `src/components/home/bandsData.ts` (the Home band already uses 1923 as its oldest pick) |
| **2026**, the latest state champion on file, with a portrait the association supplied | `migrations/0058_state_champion_2026.sql`, `public/champions/photos/state-2026-*` |
| "**110+** years of history" (no year attached) | `src/pages/HomePage.tsx`, `src/pages/ClubsPage.tsx` |

Not found anywhere in the repo: who founded the LCA or how, when it joined US Chess, any first tournament, any charter or incorporation date, club or membership numbers for a past year, or any year between 1923 and 2009 with a story. `docs/history/` is a record of the website's own build, not of the association. The heritage tests only check that the "Since 1915" mark is drawn. The design boards in `docs/redesign/` only repeat "since 1915".

**Facts missing for a strip of three or four: none.** Four items are used here out of six usable facts.

### What the strip can honestly say

- The association dates itself to 1915, and the state champions list begins the same year.
- The champions list covers 88 different years up to 2026, with no champion on file for 24 of the years from 1918 to 1945.
- The oldest portrait on the champions pages is from 1923.
- Scholastic section champions are kept from 2009.
- The newest state champion on file is 2026.

It cannot say why or how the association began, who led it, or anything about what happened between the dates. Those would have to come from the owner later. Sentences in the mockup are kept to the facts above and name no person.

### Pictures

- `W30-before-390.png`, `W30-before-1280.png`: About LCA today.
- `W30-after-390.png`, `W30-after-1280.png`: the mockup. Under "Who we are", a strip of four items (year, one sentence, small gray portrait on 1923 and 2026). "Get involved" sits above "US Chess affiliation". Body text on the page is set to the size and color of the Board page's opening paragraph (16 px, the ink color). The portraits are files already in the repo's champions archive and already shown on the public Champions page and on Home. Which portraits may be used is the owner's call.

Page height: at 390 wide 2532 px before, 3047 px after (515 px more, about 0.6 of a screen, from the strip and the larger text). At 1280 wide 1963 px before, 2196 px after.

## W31. Board cards at one size

The entry: every officer and representative uses the same card with a 72 px picture or letter tile, the president first and allowed to span the row.

Today the featured officer has a round picture 128 px (phone) or 160 px (desktop) wide, the other cards 80 or 96 px square.

The fixture board data holds one named officer, one named representative and seven open seats, including the president, and no board photos. So the mockup shows a letter tile for the named people and the open seat tile for the others, and the president's card, which is open in the fixtures, comes first and spans the row. A photo would sit in the same 72 px square as a letter tile.

- `W31-before-390.png`, `W31-before-1280.png`: today
- `W31-after-390.png`, `W31-after-1280.png`: mockup

Page height: 390 wide 3178 px before, 2998 px after (180 px shorter). 1280 wide 2343 px before, 2214 px after (129 px shorter).

## W33. Home figures

Files (the strip at the foot of the Home top section):

- `W33-before-390.png`, `W33-before-1280.png`: today, "300+ members" and "25+ clubs"
- `W33-option-a-390.png`, `W33-option-a-1280.png`: **a** the club figure reads the same number as the Clubs page, the member figure is dropped
- `W33-option-b-390.png`, `W33-option-b-1280.png`: **b** the club figure matches the Clubs page and a member figure is shown. The "400" is a made up round number, marked "example" in the picture. It is not a real figure.
- `W33-compare-390.png`, `W33-compare-1280.png`: all three together

The club figure in the options is 27 because that is the number of clubs in the fixture list, and it is what the Clubs page prints for the same data. On the real list the entry says the Clubs page reads "25 clubs".

### Where each figure comes from in code

- **Members, "300+".** A typed constant: `MEMBERS_FIGURE = '300+'` in `src/components/home/trustFigures.ts`. Nothing is counted. The same "300+" is typed again in `src/pages/HomePage.tsx`, `src/pages/ClubsPage.tsx`, `src/pages/NewMembershipPage.tsx`, `src/pages/GivePage.tsx` and `src/areas/membership/components/WhatYourDuesDo.tsx`.
- **Clubs on Home, "25+".** `LiveTrustLine` in `src/components/home/TrustLine.tsx` (and the Home page's own copy of the figures in `src/components/home/NewHome.tsx`) reads the length of the list from `getClubs()` (`GET /api/clubs`). `plusFigure()` in `trustFigures.ts` then rounds it down: to a multiple of 5 under 50, of 10 from 50, of 50 from 100, and adds a plus. The "25+ clubs, from Shreveport to Slidell" heading lower on Home does the same with `clubCountWords()` in `src/components/home/bandsData.ts`.
- **Clubs on the Clubs page, "27 clubs".** `src/areas/clubs/components/ClubDirectory.tsx` prints `stripLine(clubs.length, …)` from `src/areas/clubs/directoryWords.ts`, the exact length of the list that `getClubsFromOrigin()` reads. It is the same `GET /api/clubs` answer, with no rounding.

### Can the two club counts differ today?

Yes. They count the same list, but Home rounds down and the Clubs page does not. In the fixtures the list has 27 clubs: the Clubs page says "27 clubs" and Home says "25+ clubs", two apart. They agree (apart from the plus) only when the count is a multiple of 5 under 50. The gap can reach 4 under 50 clubs and 9 from 50 to 99. There is also a second place that can disagree: the older Clubs page, shown only if the list does not have the directory's shape, has "25+ clubs statewide" typed into `src/pages/ClubsPage.tsx` and does not read the list at all.

## W19. Clubs on a phone: open on the list (390 wide, light and dark)

The entry: below 640 px the page opens on the list. One row with the search field and "Near me". One row with "List" and "Map" chips and, at the right, one menu for the order (A to Z, Nearest) and filters. Choosing "Map" shows the map at full height with the same controls above it. The hint "Press Near me, or type a place" shows only when "Nearest" is chosen and no place is set.

These are pictures of the first screen only (390 by 844, with the phone tab bar), the same pictures in light and dark. The dark ones have `dark` in the name.

| What | Light | Dark |
|---|---|---|
| Today's `/clubs` | `W19-before-390.png` | `W19-before-dark-390.png` |
| Mockup, opens on the list | `W19-after-list-390.png` | `W19-after-list-dark-390.png` |
| Mockup, "Map" chosen | `W19-after-map-390.png` | `W19-after-map-dark-390.png` |
| Mockup, "Nearest" chosen with no place set (the only time the hint shows) | `W19-after-nearest-390.png` | `W19-after-nearest-dark-390.png` |
| All four together | `W19-compare-390.png` | `W19-compare-dark-390.png` |

Notes:

- **The map is not drawn here.** The test browser's build has no map key, so today's picture shows the page's own line "There is no map on this page" and not the map sliver and "Show the list" sheet drawn in the review's `07-clubs` picture. So the "Map chosen" picture shows the map area as a plain pink dashed box with a label. The size of the box is the room left above the tab bar. The entry's own first step, looking at the page on a real phone to see whether the map draws, is still open.
- On today's page the "Press Near me, or type a place" line shows even with "A to Z" chosen. In the mockup it is left out unless "Nearest" is chosen.
- In the mockup the search label above the field is not drawn (the field's own hint text stays), and the "There is no map on this page" line is left out of the list picture.
- On today's page the first club starts 630 px down the screen (631 in dark). In the mockup it starts at 482 px (483 in dark), so three club cards show on the first screen and not one and a part.
- The menu is shown closed. What opens from it (the order choices and the filters) is not drawn.
