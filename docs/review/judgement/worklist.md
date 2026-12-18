# Work list from the visual review

One entry per recommended option in [`README.md`](README.md). Each entry can be built without asking the reviewer anything. Pictures are in [`img/`](img/). Looked at on December 18, 2026, code at `600da36`.

## Rules for every entry

- Do not change behavior that the entry does not name.
- Keep every control at least 44 px tall and wide, text contrast at 4.5 to 1 or better, and no sideways scroll at 320 px.
- Check each change at 390, 820 and 1280 wide, light and dark, on a preview.
- A new switch starts off. Add it to `src/lib/features.ts`, to the lists in `REDESIGN_STATUS.md` (a unit test, `test/unit/status-page.test.ts`, holds them) and, where the pattern applies, to `test/unit/features.test.ts`.
- Site copy: plain words, sentence case, American spelling, "US Chess", no dashes inside sentences.
- "Owner decides" means: stop and ask the owner before building that part.
- File paths were read from the code but not every line was traced. If a named file turns out not to be the one that draws the part, find the one that does and note it in the pull request.

## Order

- **Group A** entries are independent of each other and of everything else. Build them at the same time.
- **Group B** entries are independent of each other but each starts with a look at a page that is built and switched off.
- **Group C** entries depend on an entry named in their "Depends on" line.
- **Group D** entries wait for an owner decision.

| # | Title | Group | Size | Switch | Depends on |
|---|---|---|---|---|---|
| W01 | Header: stop About and Search overlapping | A | Small | No | |
| W02 | Hero chips and badge: contrast on the photo | A | Small | No | |
| W03 | Donate: working addresses and a tidy sheet | A | Small | No | |
| W04 | Become a sponsor: ladder and buttons | A | Small | `sponsorLadder` | |
| W05 | Sponsor and Run a tournament links in menus and footer | A | Small | No | |
| W06 | Phone page header: title only | A | Small | `phoneHeaderCompact` | |
| W07 | Phone tab bar: Home and Scholastic | A | Small | `tabBarHome` | |
| W08 | News: hide empty cards, remove the dot | A | Small | No | |
| W09 | Annual meeting: say what is true every year | A | Small | No | |
| W10 | Minutes, Log in, Bylaws, not found, icon: small fixes | A | Small | No | |
| W11 | Club page: plain headings, meeting sentence once | A | Small | No | |
| W12 | Clubs rows and search hint | A | Small | No | |
| W13 | Dark mode: dark map | A | Small | No | |
| W14 | Admin queue: cards on phones | A | Small | No | |
| W15 | About menu: first row opens About LCA | A | Small | No | |
| W16 | State champions: fuller card, one decade menu | A | Small | No | |
| W17 | Home: say each thing once | A | Medium | `homeOnce` | |
| W18 | Clubs desktop: map stays in view, centered width | A | Medium | `clubsStickyMap` | |
| W19 | Clubs phone: open on the list | A | Small | `clubsListFirst` | Check the map on a real phone first |
| W20 | Preview check of the pages that are built and off | B | Medium | No | |
| W21 | Tournaments phone: the list is the page | B | Medium | `tournamentsPhoneList` | W20 |
| W22 | News: the association's posts lead | B | Medium | `newsLead` | W20, W08 |
| W23 | Membership: one chooser, one button | B | Medium | `membershipChooser` | W20 |
| W24 | One event row on Home, Tournaments and Scholastic | C | Medium | `eventRow` | W21 |
| W25 | Buttons and links: three roles | C | Medium | No | W23, W03 |
| W26 | Admin home: job buttons, guide, labels | C | Medium | Uses `adminHome` | W14 |
| W27 | Serif page titles and section headings | D | Small to medium | `serifTitles` | Owner picks option |
| W28 | Body text 16 px on phones | D | Small to medium | `largerText` | Owner agrees |
| W29 | "No faces" pictures on three pages | D | Small | Uses `sitePhotos` | Owner picks pictures |
| W30 | About LCA: a short history strip | D | Small | No | Owner supplies facts |
| W31 | Board cards at one size | D | Small | No | Owner and the people shown |
| W32 | Contact address on the association's domain | D | Small | No | Owner decides |
| W33 | Home figures: one club count, member figure | D | Small | No | Owner decides |
| W34 | Header with fewer links and a Donate button | D | Small | `headerFive` | Owner decides; replaces part of W01 |
| W35 | Short on-site page for partner events | D | Large | Uses `newTournaments` | W20; owner decides |

## Group A

### W01. Header: stop About and Search overlapping

- **Pages:** every page except Home, at 1024 px wide and up.
- **Files:** `src/components/layout/FamilyHeader.tsx` (the row with `max-w-6xl` and the `family-sections` nav), `src/components/layout/AboutMenu.tsx`, `src/components/layout/SearchTrigger.tsx`, `src/lib/nav.ts` (bar label only).
- **Change:** the row's contents are wider than the row, so the About button (953 to 1025 at 1280) runs under the Search button (987 to 1031). Make them fit: in the condensed bar only, label the champions link "Champions" (the page, footer and menus keep "State champions"); reduce the gap between section links by 2 to 4 px if still needed; keep at least 12 px between the end of About (arrow included) and Search. The About arrow must be visible.
- **Add a test:** at 1024, 1280 and 1440, no two visible links or buttons in the header have overlapping boxes.
- **Tests that may trip:** `nav.spec.ts`, `nav-bars-edges.spec.ts`, `header-center.spec.ts`, `masthead-header.spec.ts`, `masthead-hit-areas.spec.ts`.
- **Picture:** `img/01-header-overlap.webp`, option 1.

### W02. Hero chips and badge: contrast on the photo

- **Pages:** Home, 820 px wide and up.
- **Files:** `src/components/home/HomeHero.tsx`, `src/components/home/topStyle.ts`, `src/components/home/topChips.ts`, `src/components/home/SponsorPanel.tsx` (the "In 4 weeks" badge).
- **Change:** give each of the three chips a navy backing at about 55 percent opacity inside its outline and make the outline 2 px. Make the countdown badge text white (keep its gold outline). The result must hold 4.5 to 1 against any photo chosen in Admin, so do not rely on the built-in picture.
- **Add a test:** measure the chip label color against the chip's own backing blended over white (worst case); it must be 4.5 or more.
- **Tests that may trip:** `home-top.spec.ts`, `home-site-photo.spec.ts`.
- **Picture:** `img/15-hero-chips.webp` shows today.

### W03. Donate: working addresses and a tidy sheet

- **Pages:** the Donate dialog; the addresses `/donate` and `/give`.
- **Files:** `src/App.tsx` (routes), `src/components/DonateButton.tsx`, `src/components/donateParts.ts`, `src/components/ui/dialog.tsx` only if the close button is shared.
- **Change:**
  1. While `newMembership` is off, `/donate` and `/give` open Home with the Donate dialog already open (for example by a query such as `/?donate=1` that the dialog reads). When `newMembership` is on, today's redirects stay.
  2. In the dialog on phones: the close button is a 44 px square with 8 px clear of the title; the title may wrap to two lines.
  3. The four amounts are one row of four on widths of 360 px and up (two rows of two below that).
  4. Remove the blank band between the amounts and the Give button (16 px gap).
  5. Under the button, one line: "Card payment is handled by Stripe."
  6. Under that, a divider and one line: "A business or school?" with a link "Become a sponsor" to `/sponsor` (only while `becomeSponsor` is on).
- **Owner decides:** nothing. Do not add wording about tax status or receipts.
- **Tests that may trip:** `masthead-donate.spec.ts`, `give-membership-pages.spec.ts`, `signed-in.spec.ts`.
- **Picture:** `img/08-donate.webp`, option 1.

### W04. Become a sponsor: ladder and buttons

- **Pages:** `/sponsor`.
- **Files:** `src/pages/BecomeSponsorPage.tsx`.
- **Switch:** new, `sponsorLadder`, starts off.
- **Change:** under the page header add a band with "Talk to us about sponsoring", a gold "Contact LCA" button (same target as today's button) and, when Admin holds a package address, an outline "Package (PDF)" link. Replace the grid of level boxes with one list ordered from the lowest price to the highest. Each row: price, level name, and that level's own words. Use the existing approved text for each level without adding or removing any promise; where the text begins "Everything in X, plus" or "X recognition plus", show the part after "plus" with the lead-in "Adds:" and keep the full sentence available to screen readers. The High School Chess Package row keeps its full text and gets a tag "Equips one school club". Keep "Where your support goes", the note on recognition and "In kind gifts" as they are. On phones add a bar fixed above the tab bar: "From $250 · seven levels" and "Contact LCA".
- **Owner decides:** the shortened rows must be read by the owner before the switch goes on.
- **Tests that may trip:** `become-sponsor.spec.ts`.
- **Picture:** `img/09-sponsor-levels.webp`, option 1.

### W05. Sponsor and Run a tournament links in menus and footer

- **Files:** `src/lib/nav.ts`, `src/components/layout/AboutMenu.tsx`, `src/components/layout/MobileMenu.tsx`, `src/components/layout/sheetParts.ts`, `src/components/layout/SiteFooter.tsx`.
- **Change:** in the About menu's "Support LCA" group add "Become a sponsor" under Donate (while `becomeSponsor` is on). In the phone Menu sheet add a row "Become a sponsor" in the More group. In the footer's Play column add "Run a tournament" (`/run-a-tournament`).
- **Tests that may trip:** `nav.spec.ts`, `nav-edges.spec.ts`, `footer-edges.spec.ts`, `masthead-footer.spec.ts`.

### W06. Phone page header: title only

- **Pages:** every page that uses the standard page header, below 640 px wide.
- **Files:** `src/components/PageHero.tsx`, `src/components/PageSeal.tsx`, and the club page header if it does not use `PageHero`.
- **Switch:** new, `phoneHeaderCompact`, starts off.
- **Change:** below 640 px do not draw the logo plate. Keep the back link, the title and the gold edge. Clamp the description to one line (the full text stays in the page for screen readers). Top and bottom padding 12 px and 14 px. At 640 px and up nothing changes.
- **Also (no switch):** in the phone footer draw the logo plate at 64 px, not 128 px.
- **Tests that may trip:** `seal-header.spec.ts`, `page-titles.spec.ts`, `cls-guard.spec.ts`, `footer-edges.spec.ts`.
- **Picture:** `img/06-phone-page-header.webp`, option 1.

### W07. Phone tab bar: Home and Scholastic

- **Files:** `src/components/layout/BottomTabs.tsx`, `src/components/layout/BottomDock.tsx`, `src/components/layout/dockParts.ts`, `src/components/layout/navIcons.ts`.
- **Switch:** new, `tabBarHome`, starts off.
- **Change:** signed out, the tabs are Home, Tournaments, Clubs, Scholastic, Menu. Signed in, the fourth tab is My LCA. Log in stays as the top button of the Menu sheet. Each tab is one fifth of the width and at least 44 px tall; labels stay on one line at 320 px (11 px text).
- **Tests that may trip:** `dock.spec.ts`, `nav.spec.ts`, `nav-bars-edges.spec.ts`, `signed-in.spec.ts`, `signed-in-edges.spec.ts`.
- **Picture:** `img/13-tab-bar.webp`, option 1.

### W08. News: hide empty cards, remove the dot

- **Pages:** `/news`, the Home news band.
- **Files:** `src/pages/NewsPage.tsx`, `src/components/FacebookFeed.tsx`, `src/components/SocialFeed.tsx`, `src/components/StaleFeedDot.tsx`, `src/components/home/NewsBand.tsx`.
- **Change:** a feed post whose text (after the title) has fewer than 12 words is not drawn as a card. Count such posts and show one line under the cards: "2 photo posts are on Facebook." Cards are as tall as their content (no fixed or stretched height). The dot beside "See all posts on Facebook" is removed for visitors, or drawn with a visible text label if it reports that the feed is out of date.
- **Tests that may trip:** `news-pages.spec.ts`, `news-matrix.spec.ts`, `home-bands.spec.ts`.
- **Picture:** `img/05-news.webp`, option 2.

### W09. Annual meeting: say what is true every year

- **Pages:** `/meeting`.
- **Files:** `src/pages/AnnualMeetingPage.tsx`.
- **Change:** keep the "Next meeting" card (it shows the date, time, place or link from Admin when set, and today's sentence when not). Under it add three short cards, "Who can come", "What happens", "How to join", and a row linking to the newest minutes on `/governance/minutes`.
- **Owner decides:** the words in the three cards. Draft wording is in `img/12-thin-pages.webp` and is made up. Do not ship it unread. Do not build the "Email me the date" button in the picture unless the owner asks for it.
- **Tests that may trip:** `annual-meeting.spec.ts`, `governance-tidy.spec.ts`.

### W10. Minutes, Log in, Bylaws, not found, icon: small fixes

- **Minutes** (`src/pages/MinutesPage.tsx`): move "Minutes for these years are not posted here: 2019 to 2022." from the top of the page to the place in the list between 2023 and 2018.
- **Log in** (`src/pages/LoginPage.tsx`): the card title reads "Log in", not "Member login". When the page was reached from a Renew link, show one line above the form: "Log in to renew your membership."
- **Bylaws** (`src/pages/BylawsPage.tsx`): above the adopted text add one line: "Where the bylaws name the national federation by its older initials, they mean US Chess." Do not change the quoted text.
- **Event not found** (`src/pages/TournamentDetailPage.tsx`): when an event address has no event, draw the same content as `src/pages/NotFoundPage.tsx` with the title "Tournament not found" and a "Back to tournaments" button.
- **Tournaments panel** (`src/pages/TournamentsPage.tsx`): the organizer's email line uses the envelope icon, not the globe.
- **Tests that may trip:** `governance-tidy.spec.ts`, `sign-in-outage.spec.ts`, `smoke.spec.ts`, `page-titles.spec.ts`.

### W11. Club page: plain headings, meeting sentence once

- **Pages:** `/clubs/<club>`.
- **Files:** `src/pages/ClubDetailPage.tsx` and the parts under `src/areas/clubs/components/`.
- **Change:** section headings use the same heading style as other pages (no bar on the left) and do not repeat the club's name: "About", "When and where", "Contact", "Clubs nearby". The meeting sentence appears once, in "When and where"; the About section shows the club's description, or is left out when the description is the same sentence. The `aria-label` of each section may keep the club's name.
- **Tests that may trip:** `clubs-page.spec.ts`, `clubs-matrix.spec.ts`.

### W12. Clubs rows and search hint

- **Pages:** `/clubs`.
- **Files:** `src/areas/clubs/components/ClubDirectory.tsx` and the row component it uses.
- **Change:** the search field gets the hint text "Town, ZIP or club name". A club with no schedule shows one gray line, "Meeting times not listed yet", and no link in the row. Above the list, after the count line, add once: "Know when a club meets? Open its page and press Suggest an update."
- **Tests that may trip:** `clubs-directory.spec.ts`, `clubs-suggest.spec.ts`, `clubs-help.spec.ts`.

### W13. Dark mode: dark map

- **Pages:** `/clubs`, club pages, `/tournaments?view=map`.
- **Files:** `src/components/map/`.
- **Change:** when the site is in dark mode, load the map with the provider's dark style (or a dark map ID). Pins and cluster circles keep 3 to 1 contrast against the dark tiles. Changing Appearance while the page is open restyles the map.
- **Tests that may trip:** `dark-spot.spec.ts`, `dark-grounds.spec.ts`, `tournaments-map.spec.ts`.

### W14. Admin queue: cards on phones

- **Files:** `src/areas/admin/components/NeedsAttentionQueue.tsx`.
- **Change:** below 640 px draw each row as a card: a source tag and the waiting time on the first line (items waiting 2 days or more keep today's emphasis), the title in bold, the detail line in gray, and an "Open" button at the right, 44 px tall. At 640 px and up the table stays.
- **Tests that may trip:** `admin-home.spec.ts`.
- **Picture:** `img/14-admin.webp`, option 1.

### W15. About menu: first row opens About LCA

- **Files:** `src/lib/nav.ts`, `src/components/layout/AboutMenu.tsx`, `src/components/layout/MobileMenu.tsx`.
- **Change:** in the header's About menu the first row reads "About LCA" and opens `/about` (today it reads "Governance" and opens the Board page). In the phone Menu sheet, "About LCA" opens `/about`. The governance side menu is unchanged.
- **Note:** decision 121 chose one "Governance" row. This changes its label and target, so name the decision in the pull request.
- **Tests that may trip:** `nav.spec.ts`, `nav-edges.spec.ts`, `about-tabs.spec.ts`.

### W16. State champions: fuller card, one decade menu

- **Pages:** `/champions`.
- **Files:** `src/pages/ChampionsPage.tsx`, `src/components/home/ChampionCard.tsx` if shared.
- **Change:** the reigning champion card puts the photo at the left edge at 150 px wide and, beside the name, shows the number of titles and their years from the existing data, and a row "Next championship" only when a date is known from existing data (leave the row out otherwise). Replace the "Winner of a year" menu and the row of decade chips with one menu, "Jump to a decade". Keep the tabs and the name search.
- **Tests that may trip:** `heritage.spec.ts`, `chess-data.spec.ts`.
- **Picture:** `img/12-thin-pages.webp`, right column, option 1.

### W17. Home: say each thing once

- **Pages:** Home.
- **Files:** `src/components/home/NewHome.tsx`, `HomeHero.tsx`, `SponsorPanel.tsx`, `LighterEvents.tsx`, `UpcomingList.tsx`, `WeekendCard.tsx`, `ClubFinderLine.tsx`, `MembershipBand.tsx`, `topChips.ts`.
- **Switch:** new, `homeOnce`, starts off.
- **Change:**
  1. The hero's event card lists up to two more events on the same dates and place as "Same weekend" rows under its button (name and day). On desktop this fills the part of the card that is empty today.
  2. The "Coming up" list leaves out the event shown in the hero card and any "Same weekend" rows, and its heading reads "After that". When the hero card is showing a sponsor, the list is unchanged.
  3. The "This weekend" card drops its "Next tournament" line and gains the club finder (the "Town or ZIP" field and "Find clubs") at its foot. The separate "Find a club near you" bar is removed.
  4. The "Near me" chip reads "Clubs near me".
  5. The membership band's button becomes a link, "See membership", so the page has one gold Join button below the header (in the strip under the hero).
- **Tests that may trip:** `home-v2.spec.ts`, `home-top.spec.ts`, `home-events.spec.ts`, `home-bands.spec.ts`, `home-sponsors.spec.ts`, `home-doors.spec.ts`, the `test/home-lighter` set.
- **Picture:** `img/04-home-repeats.webp`, option 1.

### W18. Clubs desktop: map stays in view, centered width

- **Pages:** `/clubs` at 1024 px and up.
- **Files:** `src/pages/ClubsIndexPage.tsx`, `src/areas/clubs/components/ClubDirectory.tsx`.
- **Switch:** new, `clubsStickyMap`, starts off.
- **Change:** the content uses the same centered maximum width as Tournaments. The map column is sticky under the header and as tall as the window allows (at least 420 px). The list column is 380 to 420 px wide. Hovering or focusing a club row highlights its pin; choosing a pin scrolls its row into view and moves focus to it. The legend line stays under the map.
- **Tests that may trip:** `clubs-directory.spec.ts`, `clubs-directory-keys.spec.ts`, `clubs-reflow.spec.ts`, `clubs-matrix.spec.ts`, `cls-guard.spec.ts`.
- **Picture:** `img/07-clubs.webp`, desktop option 1.

### W19. Clubs phone: open on the list

- **Before building:** open `/clubs` on a real phone. If the map area is blank there, fix that first and say so in the pull request.
- **Files:** `src/areas/clubs/components/ClubDirectory.tsx`.
- **Switch:** new, `clubsListFirst`, starts off.
- **Change:** below 640 px the page opens in the list view that "Show the list" gives today. Controls: one row with the search field and "Near me"; one row with "List" and "Map" chips and, at the right, one menu for the order (A to Z, Nearest) and filters. Choosing "Map" shows the map at full height with the same controls above it. The hint "Press Near me, or type a place" shows only when "Nearest" is chosen and no place is set.
- **Tests that may trip:** `clubs-directory.spec.ts`, `clubs-directory-place.spec.ts`, `clubs-reflow.spec.ts`, `clubs-text-size.spec.ts`.
- **Picture:** `img/07-clubs.webp`, phone option 1.

## Group B

### W20. Preview check of the pages that are built and off

- **No product change.** Build a preview with each of these switches on, one at a time, and take pictures at 390 and 1280, light and dark: `newTournaments`, `newNews`, `newMembership` (Membership and Give), `newScholastic`, `newAbout`, `adminHome`.
- **Deliver:** a short page under `docs/review/` with the pictures and, for each, one of three verdicts for the owner to confirm: "turn on as is", "turn on after these fixes", or "retire and improve the current page".
- **Why first:** W21, W22, W23, W26 and W35 each say what to do under either verdict.

### W21. Tournaments phone: the list is the page

- **Pages:** `/tournaments` below 640 px.
- **If W20 says turn on `newTournaments`:** apply the list below to the new page only where it differs, and skip the new switch.
- **Otherwise, files:** `src/pages/TournamentsPage.tsx`, `src/components/tournaments/OutOfRowFilters.tsx`, `src/components/FilterDropdown.tsx`.
- **Switch:** new, `tournamentsPhoneList`, starts off.
- **Change (below 640 px only):**
  1. The header holds the title and a count line ("12 coming up in Louisiana"). The "State champions" link leaves the header.
  2. One control row: "List", "Calendar", "Map" chips, and a "Filters" button that shows how many filters are set. The button opens a sheet with search, place, date and type.
  3. List view: the list runs the full length of the page with no inner scroll box and no maximum height. The month calendar and the "Selected tournament" panel are not drawn in list view.
  4. Tapping a row opens it in place: venue and town, format and rating line, who runs it, and one button. For a partner event the button reads "Register on organizer's site" with an outside arrow and a line naming the site. Tapping again closes it. Only one row is open at a time. The address keeps the selected event so a shared link opens it.
  5. Calendar view: the month, with the chosen day's events listed under it in the same rows.
  6. No text under 13 px.
- **At 640 px and up:** no change.
- **Tests that may trip:** `tournaments-map.spec.ts`, `tournaments-new.spec.ts`, `smoke.spec.ts`, `cls-guard.spec.ts`, `loading-pattern.spec.ts`.
- **Picture:** `img/02-tournaments-phone.webp`, option 1.

### W22. News: the association's posts lead

- **If W20 says turn on `newNews`:** check it against the list below and fix only the gaps.
- **Otherwise, files:** `src/pages/NewsPage.tsx`, `src/components/SocialFeed.tsx`, `src/components/home/NewsBand.tsx`.
- **Switch:** new, `newsLead`, starts off.
- **Change:** the page opens with "From the association": the newest post from the site's own news as a card (date, title, summary, picture if it has one, "Read the post"), then older ones as rows. Under it, "From our Facebook page" as a compact list: date and first sentence, each opening Facebook in a new tab with an outside arrow. A post with no words reads "Photo post". When there are no association posts, the first block is left out.
- **Depends on:** W08 for the empty post rule.
- **Tests that may trip:** `news-pages.spec.ts`, `news-matrix.spec.ts`, `home-bands.spec.ts`.
- **Picture:** `img/05-news.webp`, option 1.

### W23. Membership: one chooser, one button

- **If W20 says turn on `newMembership`:** check it against the list below and fix only the gaps.
- **Otherwise, files:** `src/pages/MembershipPage.tsx`, `src/pages/JoinPathPage.tsx` (the `/join` route), the join parts it uses.
- **Switch:** new, `membershipChooser`, starts off.
- **Change:**
  1. Below 640 px the four cards are replaced by four selectable rows (a radio group): name, who it is for, price at the right. Adult is chosen at the start. One gold button under them names the choice and price ("Join as Adult, $15").
  2. Under the button: "About 2 minutes. Have your US Chess ID ready if you have one." and "Already a member? Renew".
  3. The button opens step 1 of the join form directly (`/join?tier=<tier>&step=about`). The page in between ("Join as Adult", Start) is no longer in the path from Membership; a direct visit to `/join?tier=adult` goes to step 1 as well. `/join` with no tier keeps its chooser.
  4. At 640 px and up the four cards stay side by side with the description and price, without a button in each card; the same single button sits under them and follows the chosen card.
  5. "Member benefits" and "How membership works" follow, unchanged.
- **Owner decides:** nothing new. Do not add wording about refunds or how dues are used.
- **Tests that may trip:** `give-membership-join-path.spec.ts`, `membership-choice.spec.ts`, `join-path-off.spec.ts`, `give-membership-pages.spec.ts`. Walk the whole path to payment on a preview with a test card.
- **Picture:** `img/10-membership-phone.webp`, option 1.

## Group C

### W24. One event row on Home, Tournaments and Scholastic

- **Depends on:** W21 (it defines the phone row).
- **Files:** a new shared component, for example `src/components/EventRow.tsx`; used by `src/components/home/LighterEvents.tsx` or `UpcomingList.tsx`, `src/pages/TournamentsPage.tsx` (list view), `src/pages/ScholasticPage.tsx`; `src/components/DateBlock.tsx` and `src/components/home/HomeDateBlock.tsx` become one.
- **Switch:** new, `eventRow`, starts off.
- **Change:** one row design: date block (month, day or day range on one line, weekday), name, a text tag where it applies ("Scholastic", "Blitz", "Run by LCA"), one line with the town and who runs it, and one action at the right. Partner event: outline button, "Register" with an outside arrow, and screen reader text "opens the organizer's site in a new tab". LCA event: gold button, "Details" or "Register". The colored dot and its legend are removed; "Run by LCA" is always a text tag. Dates are written one way everywhere: "Sat, Jan 16" and "Sat, Jan 16 to Mon, Jan 18, 2027".
- **Tests that may trip:** `home-events.spec.ts`, `home-v2.spec.ts`, `scholastic-scopes.spec.ts`, `tournaments-map.spec.ts`, `chess-data.spec.ts`.
- **Picture:** `img/03-event-rows.webp`, option 1.

### W25. Buttons and links: three roles

- **Depends on:** W23 and W03 (they settle the gold buttons on those screens).
- **Files:** `src/components/ui/button.tsx`, `src/components/home/MembershipBand.tsx`, `src/pages/SupportPage.tsx`, `src/pages/HouseholdCheckoutPage.tsx`, and each page listed in the "Now" table of `img/11-buttons-and-type.webp`.
- **Change:** name three button roles in the button component and use them: commit (gold: Join, Renew, Register, Give, Pay), do (navy: Search, Send, Log in, Find clubs, Save), other (outline). At most one commit button per screen below the header. Fix the known mismatches: the Home membership band (W17 turns it into a link), Website help's "Log in" becomes navy, the household checkout "Pay" becomes gold and names the amount. Links inside text are underlined. The gold arrow link style is used only for "See all" lines at the end of a list. Write the rule in a short page under `docs/`.
- **Add a test:** on each public page, count visible gold buttons outside the header and footer; fail above one.
- **Tests that may trip:** `components.spec.ts`, `tokens.spec.ts`, `dark-axe.spec.ts`, `household-checkout.spec.ts`, `baseline.json`.

### W26. Admin home: job buttons, guide, labels

- **Depends on:** W14. Assumes W20 says the new admin home should go on.
- **Files:** `src/areas/admin/components/AdminHome.tsx`, `src/areas/admin/components/AdminSidebar.tsx`, `src/pages/AdminPage.tsx`, a new guide page under `src/areas/admin/`.
- **Change:** the five quick links become a grid of buttons with icons (two columns on phones), plus a sixth, "How do I…?", which opens a guide page with one short entry per admin screen: what it is for, when to use it, what to check afterward. Each admin page shows the first sentence of its entry under its title and the rest behind "More about this page". Remove the second title "Admin panel" when "Admin home" is shown. Replace "&" with "and" in sidebar labels. Rename "Automations & health" to "Scheduled jobs".
- **Owner decides:** the guide's words; a draft can be written from the code comments and the fixture pages.
- **Tests that may trip:** `admin-home.spec.ts`, `admin-lists-names.spec.ts`.
- **Picture:** `img/14-admin.webp`, right column.

## Group D: owner decides first

### W27. Serif page titles and section headings

- **Question for the owner:** option 1 (serif titles on every page), option 2 (sans everywhere) or leave as is. See `img/11-buttons-and-type.webp`, right half.
- **If option 1, files:** `src/components/PageHero.tsx`, the heading styles in `src/index.css`, `src/components/home/homeType.ts`.
- **Switch:** new, `serifTitles`, starts off.
- **Change:** page titles and section headings of 20 px and larger use the serif already loaded for Home, at weight 600. Everything else stays sans. Check every page title for wrapping at 390 px.
- **Tests that may trip:** `heritage.spec.ts`, `brand.spec.ts`, `live-fonts.spec.ts`, `cls-guard.spec.ts`, `page-titles.spec.ts`.

### W28. Body text 16 px on phones

- **Question for the owner:** agree to larger text and slightly longer pages on phones.
- **Files:** `src/index.css` and pages that set text sizes directly.
- **Switch:** new, `largerText`, starts off.
- **Change:** below 640 px, paragraph and list text is 16 px, supporting lines 14 px, nothing under 13 px. Tournaments rows follow W21.
- **Tests that may trip:** `clubs-text-size.spec.ts`, `cls-guard.spec.ts`, `clubs-reflow.spec.ts`.

### W29. "No faces" pictures on three pages

- **Question for the owner:** choose the pictures. Suggested subjects: hands on a clock, boards from above, a trophy table, a scoresheet, the outside of a venue. No picture in which a child can be recognized.
- **Files:** `src/pages/AdminSitePhotosPage.tsx` and the site photo places list, `src/components/SitePhotoImage.tsx`, `src/pages/ScholasticPage.tsx`, `src/pages/MembershipPage.tsx`, `src/pages/BecomeSponsorPage.tsx`.
- **Change:** add three named places to Site photos (Scholastic, Membership, Become a sponsor). Each draws one picture as a band 160 px tall on phones and 240 px on desktop under the page header, with no text on it. With no picture chosen, nothing is drawn.
- **Tests that may trip:** `admin-site-photos.spec.ts`, `home-site-photo.spec.ts`, `cls-guard.spec.ts`.

### W30. About LCA: a short history strip

- **Question for the owner:** three or four dated facts and which archive portraits may be used.
- **Files:** `src/pages/AboutPage.tsx`.
- **Change:** under "Who we are" add a strip of three or four items (year, one sentence, optional small portrait from the Champions archive). Move "Get involved" above "US Chess affiliation". Body text uses the same size and color as the Board page's opening paragraph.

### W31. Board cards at one size

- **Question for the owner and the people shown:** whether each person wants a photo or a letter tile.
- **Files:** `src/pages/BoardPage.tsx`.
- **Change:** every officer and representative uses the same card with a 72 px picture or tile. The president's card is first and may span the row, but its picture is the same size.
- **Tests that may trip:** `board-inbox-keys.spec.ts`, `members-pages.spec.ts`.

### W32. Contact address on the association's domain

- **Question for the owner:** which address to publish.
- **Files:** `src/components/layout/SiteFooter.tsx`, `src/pages/ContactPage.tsx`, `src/pages/RunTournamentPage.tsx`.
- **Change:** replace the webmail address shown in those three places with the chosen address.

### W33. Home figures: one club count, member figure

- **Question for the owner:** the member figure to show, or to drop it.
- **Files:** `src/components/home/trustFigures.ts`, `src/components/home/TrustLine.tsx`.
- **Change:** the club figure reads the same number as the Clubs page ("25 clubs"). The member figure follows the owner's answer.

### W34. Header with fewer links and a Donate button

- **Question for the owner:** move News and State champions into the About menu and add an outline Donate button to the bar (see `img/01-header-overlap.webp`, option 2). This changes decisions 113 and 121.
- **Files:** `src/lib/nav.ts`, `src/components/layout/FamilyHeader.tsx`, `src/components/layout/AboutMenu.tsx`.
- **Switch:** new, `headerFive`, starts off.
- **Note:** if chosen, W01's label change is not needed, but its overlap test still is.

### W35. Short on-site page for partner events

- **Question for the owner:** should a partner event have its own page on this site before the visitor leaves for the organizer's site?
- **Files:** `src/pages/PartnerEventPage.tsx` (built, behind `newTournaments`), `src/App.tsx`.
- **Change:** if yes, and W20 does not turn on `newTournaments` as a whole, route the partner event page on its own: date, place, sections if known, who runs it, a map link and one button, "Register on organizer's site". Event rows (W24) then link to this page, and the outside arrow moves to the button on it.
- **Size:** large. Needs its own plan.
