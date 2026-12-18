# Preview check of the pages that are built and switched off

Work list entry W20. This is a check and report. No product code was changed.

Checked on December 18, 2026, against `main` at `600da36`. The branch was cut from that code and holds only this page and its pictures.

## What was done

- The site was built once as it runs today and once with each switch on. Every build used the repo's own browser test build (`vite build --mode a11y`, with a `VITE_FLAGS` list). Each started from the switches that are on in production, so "today" is the live site's behavior, then added only the switch under test. One more build had all of them on together, to look for clashes.
- Every build ran with the repo's local database and the repo's fixture data (`scripts/seed/fixtures.sql` and `scripts/seed/news-fixtures.sql`). No data was invented and none was added to the repo. The fake Facebook posts and the seeded random numbers are the same ones the repo's browser tests use.
- Each page was photographed at 1280, 820 and 390 wide, light and dark. In the pictures the phone tab bar is hidden, because a fixed bar lands in the middle of a tall page picture.
- Every internal link in the header, menus, footer and landing pages was followed in each build, to find links that end on "Page not found".
- For each switch, the unit tests that name it, or the page it turns on, were run with the switch set to on. Every test that failed was then run again with the switch off, and each passed, so the failures come from turning the switch on.
- The repo's per switch browser specs were not run. They already have their own builds. They are listed below.

### What could not be seen

- The fixture data has three Louisiana events, not the twelve live ones. A list that scrolls inside a box only shows when there are many events, so that part of today's Tournaments page cannot be reproduced here. The code was read instead.
- Nobody can sign in here (the test sign in service refuses every token). Today's Admin shows its frame with an error where the data would be. The new admin home was drawn from the repo's own made up admin pictures (`/__fixtures/admin-home`, `/__fixtures/admin-queue`). The two sides in the Admin pictures therefore show different data states, and the report says so.
- The live pages need an event under way with published rounds. The only fixture is a finished event, where they look the same as today.
- Servers here run with every server side constant as written in the tree, so anything that needs a server constant turned on (the membership email check, the Facebook mirror) did not run. Those are named under each switch.
- Real payments, real email and real Facebook were not touched.

## The short version

| Switch | What it turns on | Verdict |
|---|---|---|
| `newTournaments` | New Tournaments page and partner event pages | Needs these named fixes (small), then turn on |
| `newAbout` with `aboutChampions` | Tabbed About page, governance addresses move under `/about` | Ready to turn on, after its old page tests are retired |
| `newNews` | New News page, Results index, State champions moves | Needs these named fixes (one is a blocker) |
| `newMembership` | New Membership page, Give pages, Donate becomes a page | Needs these named fixes (medium); does not do what W23 asks |
| `newScholastic` with `themeScholastic` | New Scholastic page for parents | Needs these named fixes, plus an owner read of its policy wording |
| `adminHome` | New admin home, grouped sidebar, Needs attention queue | Needs these named fixes (one is a blocker) |
| `newLive` | Live pairings, standings, hall TV, print kit | Not worth turning on for this review; wait for the real event dry run |
| `newDashboard`, `seasonSchedule` | Nothing. No code reads either one | Retire the names |
| `myLcaRail` | Two menu rows only | No visible change to any page; leave as is |

Recommended order is at the end.

## Switch clashes found

- `newNews` alone breaks State champions. It moves the State champions link to `/about/champions`, and that address exists only when `newAbout` and `aboutChampions` are on. With only `newNews` on, the header, menu and footer link ends on "Page not found".
- `newMembership` alone breaks one link. The Give page's "treasurer's report" links go to `/about/minutes`, which exists only with `newAbout`.
- With all the switches on together, no link ended on "Page not found", and `/champions` redirects to `/about/champions`.
- `newLive` has a unit test that fails unless `publishRounds` is on first.
- Five switches each have a server half that must change in the same change: `newMembership` with `NEW_MEMBERSHIP_ON`, `newNews` with `NEWS_MIRROR_ON`, `adminHome` with `ADMIN_HOME_ON`, `newLive` with `NEW_LIVE_ON`. A unit test holds each pair equal, so turning on only one fails it. `newTournaments`, `newAbout` and `newScholastic` have no server constant to move.

Every build also fails the two `status-page.test.ts` checks until the On and Off lists in `REDESIGN_STATUS.md` are edited. That is expected and is not repeated below.

---

## 1. `newTournaments`

**What it turns on.** The new `/tournaments` page: List, Calendar, Map and Table views, a search and filter line (one Filters button on a phone), a preview pane (a sheet on a phone), calendar feed card, and partner event pages at `/tournaments/p/:slug`. It also adds "This weekend" and "Calendar" rows to the menus and footer. The server half is already live: the partner page's link preview and event data in `functions/tournaments/p/[slug].ts`, and the Results button setting (`TOURNAMENT_RESULTS_ON` is already true).

**Pictures** (left today, right switched on):

- List: `img/tournaments-1280-light.webp`, `img/tournaments-820-light.webp`, `img/tournaments-390-light.webp`, and the three dark ones with `dark` in place of `light`
- Every state, as live data would show partner events: `img/tournaments-allstates-390-light.webp`
- A tapped row: `img/tournaments-preview-1280-light.webp`, `img/tournaments-preview-390-light.webp`
- Calendar view: `img/tournaments-calendar-1280-light.webp`, `img/tournaments-calendar-390-light.webp`
- Map view: `img/tournaments-map-1280-light.webp`, `img/tournaments-map-390-light.webp`
- Partner page (today shows "Page not found"): `img/tournaments-partner-1280-light.webp`, `img/tournaments-partner-390-light.webp`

![Tournaments on a phone, today and switched on](img/tournaments-390-light.webp)

**Does it fix what the review named (R1, R3)?**

- The list is the page: yes. On a phone the list runs the full length of the page. There is no calendar block and no "Selected tournament" panel under it. Calendar, Map and Table are views.
- Filters: yes. One search field and one Filters button that shows how many are set, instead of three rows of controls.
- Small text: yes. Measured at 390, today has 67 text items under 13 px (10 px, 11 px, 11.5 px and 12 px). The new page has none.
- Say when a link leaves the site: yes. A partner row says "Registers on the organizer's site" and carries an "Outside organizer" tag with an outside arrow. LCA events carry a text tag "LCA event". The colored dot is gone. This is the W24 idea already built.
- Partner pages: yes, and they match W35 closely (date, organizer, city, venue, a map link, "Register on the organizer's site" with an outside arrow, "Add to calendar", and "Tell the LCA" for wrong listings).
- Dates are written one way ("Mon, Jan 11 to Tue, Jan 12, 2027").
- Not fixed: the first event still starts about 450 px down on a phone (today 438 px), so the "first screen" complaint stands. A tapped row opens a sheet below the list, not in place (the review's second option, not its first). A row has no Register button of its own; the button is in the sheet.

**Named fixes before turning on**

1. Phone view buttons show only icons. The word is hidden below 640 px (`src/areas/events/components/discovery/ViewSwitcher.tsx`, `hidden sm:inline`). Show the words, or at least List and Calendar.
2. The date block is too narrow for a range on a phone: the "MON to TUE, 11 to 12" label overflows its box at 390.
3. The search placeholder is cut off at 390 ("Search tournament"). Today's page has the same cut off.

**What would break or change if turned on**

- Unit tests that fail (33 tests in 7 files, all passing with the switch off): `a11y-tournaments-build.test.ts` (holds the switch off in the app), `finish-profile-first-buttons.test.tsx`, `sweep-fixes.test.tsx`, `tournaments-filter-chips.test.tsx`, `tournaments-map-view.test.tsx` (these four test today's page and would be retired or ported), and `status-page.test.ts`.
- Unit tests that name the switch and pass either way: `nav.test.ts`, `nav-model-edges.test.ts`, `footer.test.tsx`, `footer-edges.test.tsx`, `mobile-menu.test.tsx`, `menu-sheet-edges.test.tsx`, `scopes-edges.test.ts`, `base-components-scope.test.ts`, `test-setup.test.ts`, `redesign-status-ws02-step1-edges.test.ts`, `redesign-status-ws02-step8.test.ts`.
- Browser: its own spec files are `tournaments-new.spec.ts` and `manual-event-page.spec.ts` on the `a11y-tournaments` build. Today's page is read by `tournaments-map.spec.ts`, `smoke.spec.ts`, `cls-guard.spec.ts`, `loading-pattern.spec.ts`, and by many wide specs on the main build (`scopes.spec.ts`, `nav.spec.ts`, `dark-axe.spec.ts`, `tokens.spec.ts`, `components.spec.ts` and others that open `/tournaments`). Those, and the `baseline.json` and `known-violations.json` files, would need new answers.
- Other switches it needs: none. It works with the new look on, as it is.
- Links: all 66 internal links in the build resolved. The old query addresses (`?when=weekend`, `?type=scholastic`) still work. Nothing in `functions/` links to the old page.
- Data: the partner rows and pages read the Gulf South listings that are already live. Nothing new is needed.
- W21: skip the new `tournamentsPhoneList` switch and apply only the gaps above. W35: satisfied by this switch. W24: the event row is already built here, but Home and Scholastic still draw their own.

---

## 2. `newAbout` and `aboutChampions`

**What it turns on.** The About page with tabs (About, Board and regions, Bylaws and rules, Minutes, State champions), a "Last updated" line, and an "Our records" list. `/governance/...` addresses redirect to `/about/...`. With `aboutChampions`, `/champions` redirects to `/about/champions`. The header, menus and footer read it for their governance rows.

**Pictures:** `img/about-1280-light.webp`, `img/about-820-light.webp`, `img/about-390-light.webp`, and the dark ones.

![About, today and switched on](img/about-1280-light.webp)

**Does it fix the review?** Little, and the review did not ask for much here. It does not add history or faces (R14). It replaces the side menu with tabs, adds the records list and a dated line. It is a clean, small change, and the two switches above depend on its addresses.

**Named fixes:** none needed to turn it on. Optional: the "Annual meeting" page is not a tab (it stays at `/meeting`), and the review's "first row of the About menu opens About LCA" is not part of it.

**What would break or change if turned on**

- Unit tests that fail (53 tests in 8 files, passing with the switch off): `brand-placements.test.tsx`, `gov-menu-names.test.tsx`, `governance-tidy.test.tsx`, `heritage-app-routes.test.tsx`, `heritage-hooks.test.tsx`, `heritage-layout.test.tsx` (36 of the 53), and `status-page.test.ts`. All of these hold today's markup and addresses.
- Browser: `about-tabs.spec.ts`, `about-champions.spec.ts`, `governance-tidy.spec.ts` (the a11y-on build already turns on `newAbout`, `aboutChampions` and `governanceTidy` for these), `heritage.spec.ts`, `nav.spec.ts`, `builds.spec.ts`, `scopes.spec.ts`.
- Links: all 66 internal links resolved.
- Needed by: `newNews` (State champions) and `newMembership` (Minutes and the treasurer's report).

---

## 3. `newNews`

**What it turns on.** A new News page: one dated list (site posts first, with the mirrored Facebook posts as rows marked "From our Facebook page" with an outside arrow), one pinned post, category and source chips, "Browse by year", Recent tournaments, From the clubs, and a Follow rail. A `/results` index page. A "Results" row in the menus. State champions moves to `/about/champions`. A News mirror panel in Admin (hide or promote a mirrored post).

**Pictures:** `img/news-1280-light.webp`, `img/news-820-light.webp`, `img/news-390-light.webp`, the dark ones, and the results page `img/news-results-1280-light.webp`, `img/news-results-390-light.webp`.

![News, today and switched on](img/news-390-light.webp)

**Does it fix the review (R5)?** Mostly yes. The empty cards are gone, the unlabeled gold dot is gone, and the association's own posts (including "LCA website now live") are in the list. Facebook posts become short rows that open Facebook. The page is a list, not a stack of tall cards, and it gains a way to find older posts.

**Named fixes**

1. **Blocker: the Facebook mirror has no caller.** The new page reads Facebook posts that were copied into the site's own database by `syncFacebookPosts` (`functions/utils/news/sync.ts`). Nothing in `functions/` or `workers/` calls it. Only its tests do. Today's page reads Facebook live. With `newNews` on and no job, the Facebook half of the page would be empty. A scheduled job has to be written and `NEWS_MIRROR_ON` turned on in the same change.
2. `newAbout` and `aboutChampions` must be on first (see Switch clashes).
3. A Facebook post with no words gets the title "Post from our Facebook page" (the mirror code), not the "Photo post" wording W22 asks for.
4. The Recent tournaments card shows a flat navy tile where a picture would be, when an event has no photo. Check with real events.

**What would break or change if turned on**

- Unit tests that fail (5 tests in 3 files): `app-frame.test.tsx`, `news-mirror-switch.test.ts` (the pair test), `status-page.test.ts`.
- Unit tests that name it and pass either way include `nav.test.ts`, `news-page.test.tsx`, `news-app-routes.test.tsx`, `a11y-news-build.test.ts`, `site-header*.test.tsx`, `footer*.test.tsx`, `mobile-menu.test.tsx`.
- Browser: `news-pages.spec.ts`, `news-matrix.spec.ts` on the `a11y-news` build (which loads `news-fixtures.sql`), `home-bands.spec.ts` and `cls-guard.spec.ts` read the same feed, plus `nav.spec.ts` and the wide specs that open `/news`.
- Anything that links to the old page: the State champions link (see clash). The home page news band reads the same posts, so check it after the mirror is on.
- Other switches it needs: `newAbout`, `aboutChampions`; server `NEWS_MIRROR_ON`.
- W22: use this switch, fix the gaps above. W08 (hide empty cards) becomes unnecessary on this page.

---

## 4. `newMembership`

**What it turns on.** A new Membership page, the Give pages (`/give`, `/give/thanks`), and `/donate` redirects to `/give`. Donate in the header, menus and footer becomes a link to `/give` instead of a dialog. A "Membership card" row in the My LCA menu. The server half, `NEW_MEMBERSHIP_ON`, makes the donation checkout return to `/give/thanks` and turns on the "Am I a member?" email check (`/api/membership/status-email` answers 404 until it is on).

**Pictures:** `img/membership-1280-light.webp`, `img/membership-820-light.webp`, `img/membership-390-light.webp`, the dark ones, and Give: `img/give-1280-light.webp`, `img/give-820-light.webp`, `img/give-390-light.webp`, with dark. The `/join` pages are the same on both sides (the join path is already on), so no picture.

![Membership on a phone, today and switched on](img/membership-390-light.webp)

![Give on a phone, today and switched on](img/give-390-light.webp)

**Does it fix the review (R7, R8)?**

- Give (R8, option 2): yes in substance. `/give` and `/donate` work, the four amounts are one set of buttons with a clear "Continue to Stripe, $25", and a line says Stripe takes the card. Two layout flaws at 390: a blank band between the amounts and the button, and the "Volunteer at a scholastic event: write to" line is misaligned with its address.
- Membership (R7 and W23): no. It is the opposite of one chooser and one button. Each of the four cards carries its own gold "Join" button (so four gold buttons plus four Renew links), the page is about 80 percent longer on a phone (6,353 px against 3,518 px), and the path to payment still goes through the "Join as Adult / Start" page. It adds an "Am I a member?" email box, a "What your dues do" block, a Questions list and a "How membership works" block.
- Wording the review said the owner must decide: the page already carries dues wording ("Dues and entry fees pay for nearly everything a volunteer board and 300+ members do", "What your dues do") and the "300+" figure. The owner should read these before it goes public.

**Named fixes**

1. For W23: below 640 px, four selectable rows and one gold button that names the choice and price. Drop the per card buttons. Send the button straight to step 1 of the join form.
2. `newAbout` must be on first, or the treasurer's report links end on "Page not found".
3. Fix the two Give layout flaws above.
4. Owner reads the dues, "300+" and "no fees on top" wording.
5. `NEW_MEMBERSHIP_ON` is turned on in the same change; the "Am I a member?" box does not work until then.

It may be cheaper to apply W23 to this page than to the old one, since Give is attached to the same switch. Another route is to split the switch so that Give can go first.

**What would break or change if turned on**

- Unit tests that fail (7 tests in 4 files): `app-frame-edges.test.tsx`, `membership-switch.test.ts` (the pair test), `nav.test.ts` (the My LCA menu rows), `status-page.test.ts`.
- Unit tests that name it and pass either way: `give-routes.test.tsx`, `membership-copy.test.ts`, `a11y-membership-build.test.ts`, `site-header*.test.tsx`, `footer*.test.tsx`, `bottom-dock*.test.tsx`, `mobile-*.test.tsx`, `on-demand*.test.tsx`, `your-tools-nav.test.tsx`, `rail-address.test.ts`.
- Browser: `give-membership-pages.spec.ts` and `give-membership-join-path.spec.ts` on the `a11y-membership` build (it also turns on `joinPath`). `membership-choice.spec.ts`, `join-path-off.spec.ts`, `masthead-donate.spec.ts`, `signed-in.spec.ts`, `home-bands.spec.ts`, `home-v2.spec.ts`, `nav.spec.ts`, `scopes.spec.ts` read today's page or the Donate dialog.
- Anything that linked to the old page: the Donate dialog (replaced by `/give`), `/donate/success` (redirects to `/give/thanks`), `/membership` itself. All 71 internal links resolved except the Minutes link above.
- Other switches it needs: `newAbout`; server `NEW_MEMBERSHIP_ON`.

---

## 5. `newScholastic` with `themeScholastic`

**What it turns on.** A new Scholastic page for parents, in the cream "Bright Scholastic" look. `themeScholastic` is the look and only shows with the new look on. The notation kit line also needs `scanner2`.

**Pictures:** `img/scholastic-1280-light.webp`, `img/scholastic-820-light.webp`, `img/scholastic-390-light.webp`, and the dark ones.

![Scholastic on a phone, today and switched on](img/scholastic-390-light.webp)

**Does it fix the review?** It is more helpful to a new parent: a sample tournament day with times, what to bring with tick boxes, plain English chess words, grade bands, what it costs, safety, what LCA keeps about a child, Before your first event questions, upcoming events, clubs near you, an honor roll and a contact form. But:

- It is three times longer (5,821 px against 1,835 px at 1280; 7,531 px against 2,938 px on a phone).
- It still has no pictures (R17).
- It drops today's navy page header and, in dark mode, stays cream while the rest of the site goes dark.
- It drops today's "Get involved" card (schools, scholastic clubs, sponsors) and the "Scholastic programs" cards.
- The season schedule section only says "The 2026 to 2027 scholastic schedule is being set."

**Named fixes**

1. Decide what to do about dark mode (follow the site, or say it is light only).
2. Put the "Get involved" content back.
3. Shorten for a phone (fold the sample day and the checklist behind headings).
4. The owner reads the safety statement and "What LCA keeps about your child" before this is public. They are statements of policy.

**What would break or change if turned on**

- Unit tests that fail: only `status-page.test.ts` (2 tests). Others that name it pass: `scholastic-look-wiring.test.ts`, `scholastic-kit-line.test.tsx`, `parent-questions.test.tsx`, `theme-scope-wiring.test.ts`, `scopes-edges.test.ts`, `features.test.ts`.
- Browser: `scholastic-fonts.spec.ts`, `scholastic-scopes.spec.ts` on the `a11y-scholastic` build; `scopes.spec.ts`, `brand-edges.spec.ts`.
- Anything that linked to the old page: nothing. It is the same address.
- Other switches it needs: `themeScholastic` for the look, `scanner2` for the kit line. `seasonSchedule` is not needed (see below).

---

## 6. `adminHome`

**What it turns on.** The admin home (what needs me today, automations, latest changes, the five common jobs as links), a grouped sidebar, the Needs attention queue page, and the Automations and health page. Server half `ADMIN_HOME_ON`: notices that today go by email or to the support list (the D22 notice, a payout request, a representative's club event to approve, a club report at 14 days, a representative request while a seat is open) become queue rows instead.

**Pictures:** `img/admin-1280-light.webp`, `img/admin-820-light.webp`, `img/admin-390-light.webp`, the dark ones, and the queue on a phone `img/admin-queue-390-light.webp`. The left side is today's Admin, signed in as a fixture admin; its data cannot load here, so only the frame shows. The right side is the new admin home on the repo's fixture data.

![The admin home, today and switched on](img/admin-1280-light.webp)

**Does it fix the review (R18, R19)?** Partly.

- The home answers "what needs me today" on one screen. The sidebar is grouped by job (Overview, Members, Tournaments, Clubs, Content, Board, Email, Site, Audit) and shows a count on Needs attention. This is better than the sidebar page that is live.
- The queue on a phone is still the unreadable three column table with words one per line and "Open" cut off (R18, W14). Do W14 first.
- The five common jobs are still small underlined links (R19), not large buttons.

**Named fixes**

1. **Blocker: "Annual meeting" has no row and its address is lost.** With the switch on, `/admin/meeting` redirects to `/admin` (checked while signed in as a fixture admin). Today it opens the editor for the join details on the public Annual meeting page. Add a row in `src/areas/admin/adminGroups.ts`.
2. The Newsletter has no sidebar row either. Its address still works (it redirects to `/admin/mail/newsletter`), but it is no longer a row.
3. W14: the queue as cards on phones.
4. Someone must watch the queue. The email notices listed above stop being sent once `ADMIN_HOME_ON` is on, so an admin who only reads mail would miss them. This is an association decision.

**What would break or change if turned on**

- Unit tests that fail (18 tests in 5 files): `admin-home-switch.test.ts` (the pair test), `admin-media-manager.test.tsx` (12, they draw today's page beside a frozen copy of it), `admin-president-new-tournament.test.tsx`, `wizard-refresh.test.tsx`, `status-page.test.ts`.
- Integration test that names it: `test/integration/contracts/admin-home.test.ts`.
- Browser: `admin-home.spec.ts` (reads the new pages from the fixture addresses), `admin-lists-names.spec.ts`, `admin-sponsors.spec.ts`.
- Other switches it needs: none. Server `ADMIN_HOME_ON` in the same change. It is skipped for the media manager and for a president outside the admin list, who keep the old page.
- Anything that linked to the old page: `/admin/newsletter` and `/admin/site-settings` still open as before. `/admin/meeting` does not (above).
- W26 says "Assumes W20 says the new admin home should go on". This verdict is yes, after the fixes.

---

## 7. `newLive`

**What it turns on.** `/tournaments/:id/standings` and `/tv` (today they draw "Page not found"), the live version of pairings, My board, Find your board, and the print kit.

**Pictures:** `img/live-standings-1280-light.webp`, `img/live-standings-390-light.webp`. The pairings page is identical on both sides for the fixture event (a finished one), and the hall TV page scrolls sideways on a 390 phone (363 px wider than the screen), which is expected for a screen meant for a wall.

**Does it fix the review?** It does not address anything the review named.

**Verdict:** not worth turning on for the review. The status page says it waits for a real event dry run. The code is firm about order: `publishRounds` on first, every event under way with its rounds already published, `NEW_LIVE_ON` in the same change. A unit test fails if `newLive` is on and `publishRounds` is not.

**What would break or change if turned on.** Unit tests that fail (10 tests in 4 files): `features.test.ts`, `new-live-switch.test.ts` (3), `standings-format.test.tsx` (4), `status-page.test.ts`. Browser: `live-pages.spec.ts` on the `a11y-live` build.

---

## 8. `newDashboard`, `seasonSchedule`, `myLcaRail`

- **`newDashboard`:** no code anywhere reads it. The one page My LCA with tabs already shipped under `dashboardTabs` and `dashboardRail`, which are on. Turning `newDashboard` on changes nothing. Remove it from `src/lib/features.ts` and the status lists.
- **`seasonSchedule`:** also read by nothing. The "This season's schedule" block on the new Scholastic page does not use it. Remove it, or build what its comment describes.
- **`myLcaRail`:** only changes menu rows. The My LCA menu drops the "Workspace" and "Board inbox" rows and moves one more. The dashboard page photographed identically with it on (checked by pixel comparison at 1280 and 390). Leave it alone until the rail is wanted.

---

## Recommended order for turning things on

1. **`newTournaments`**, after the three small fixes. It is the page most visitors come for, it already meets most of R1, R3 and W35, and its server half is live. It needs no other switch.
2. **`adminHome`**, after the Annual meeting row and W14. It only shows to admins, so a visitor sees no change. Plan who watches the queue before `ADMIN_HOME_ON` goes on.
3. **`newAbout` with `aboutChampions`**, any time after step 1. Low risk and low change, but `newNews` and `newMembership` need its addresses. Retire its 53 old page tests in the same pull request.
4. **`newNews`**, after the Facebook mirror has a scheduled job and `NEWS_MIRROR_ON` goes on in the same change. Never before step 3.
5. **`newMembership`** (and so Give), after W23's gaps are closed on the new page and the owner has read the dues wording. Never before step 3. If the Give page is wanted sooner, split it from the Membership page.
6. **`newScholastic` with `themeScholastic`**, last of the pages. It needs the dark mode decision, the "Get involved" content back, a shorter phone page and an owner read.
7. **`newLive`** stays off until the real dry run, with `publishRounds` first.

Retire `newDashboard` and `seasonSchedule` now. They are a cost with no page behind them.

Work list effects: W21 is mostly done by step 1 (apply only the gaps). W35 is met by step 1. W22 and W23 apply their gaps to steps 4 and 5. W26 follows step 2. W24 can start from the row on the new Tournaments page.

## How to reproduce

The builds, the database and the screenshots are not committed. To build one: `VITE_FLAGS=homeV2,homeLighter,navyFamily,joinPath,parentGuide,siteSettings,governanceTidy,<switch>` with `vite build --mode a11y`, then serve it with the repo's `wrangler pages dev` arguments from `test/a11y/global-setup.ts`. The first seven names on that list are the switches the accessibility builds hold off unless named, and that production has on.
