The switch-on itself is one file: `src/lib/features.ts` lines 44 (newLook), 53 (themeHeritage) and 67 (newNav). There is no server constant to set with it. By reading the tests, without running any, it fails at least 78 unit test cases in 16 files, and a few more need a run to settle. The browser suite also has to move, because `a11y-off` becomes the site with the three switches on.

Worktree: <scratchpad>/main-wt at ccf65c3, clean. I ran no test, build or browser. The record found its figure by writing each switch on in a copy and running the unit tests (REDESIGN_STATUS.md line 1000). That run, once the machine is free, is the way to confirm the counts below.

**Per switch, compared with the record**
- **newLook alone:** 41 cases in 10 files by my reading. The record measured 25 in 8 at step 32. Since then `dock-build-edges.test.ts` (WS02 step 7) and `clubs-page-narrow.test.tsx` (WS09) were added, and `prepaint-gate.test.ts` grew.
- **themeHeritage with newLook:** adds 1 case, the `features.test.ts` line. The record also counts two tests of `heritage-layout.test.tsx`. I could not find them in today's code: the base-look wrappers draw only while a form is open (`src/pages/BoardPage.tsx` lines 191 and 364, `GovernanceDocuments.tsx` line 288), and the page-alone cases (`heritage-layout.test.tsx` lines 123 to 135) open no form. A run must settle this.
- **newNav with newLook (the chrome):** adds about 36 cases. `chromeOn()` is `newNav && newLook` (`src/lib/nav.ts` line 35). Where jsdom has no `matchMedia`, `Navbar` draws the app bar (`Navbar.tsx` lines 259 to 262), and `Footer` draws `SiteFooter` (`Footer.tsx` line 137).

## 1. Unit tests (file, lines, cases, mend)

**Certain by reading**
- **test/unit/features.test.ts:** `PHASE_0` lists newLook at line 22, themeHeritage at 23 and newNav at 25. The check at lines 53 to 57 (line 56 expects false) fails 3 cases. Mend: take the three names out of `PHASE_0`, as the file's line 6 says. An "on" list could hold them true.
- **test/unit/feature-overrides.test.ts:** `FLAGS` is `'newLook,themeHeritage'` (line 20).
  - The case at lines 62 to 69 fails at lines 67 and 68.
  - The case at line 71 fails at line 78 (`newNav` false).
  - Mend: point `FLAGS` and line 78 at switches that stay off, for example siteSearch and eventStrip.
- **test/unit/prepaint-gate.test.ts:** 11 cases, at lines 58, 78, 91, 110, 201, 212, 237, 252, 266, 297 and 310.
  - Lines 59 and 92 expect false.
  - Lines 79, 111 and 302 rewrite only `false,` lines, so they do nothing once the file says `true`.
  - The builds at lines 201 to 315 use the real file (`prepaintPlugin(featuresFile = src/lib/features.ts)`, `vite.config.ts` line 109). With newNav written on, the one-page test page has no viewport tag, so the plugin throws (`vite.config.ts` line 61).
  - Mend: flip lines 59 and 92, or keep only the comparisons on lines 60 and 93. Make the rewrites accept `(true|false)`, as `build-date-edges.test.ts` line 72 does. Hand the "switches off" builds a features file written off, through the plugin's file parameter.
- **test/unit/dock-build-edges.test.ts:** 12 cases.
  - 6 of the 9 at line 84 (titled "the switches written off", line 94).
  - All 4 at line 101.
  - The case at line 105: `featuresFile` at line 78 rewrites only `false,`.
  - The case at line 140, which uses `prepaintPlugin()` on the real file.
  - Mend: as for the prepaint gate, give it a features file written off and a `(?:true|false)` rewrite.
- **test/unit/status-badge.test.tsx:** 10 cases.
  - Line 66, the starting state (line 67 expects false).
  - The "today's dot" block, lines 246 to 272 (9 cases). `StatusDot` reads `FEATURES.newLook` (`src/components/StatusBadge.tsx` line 208).
  - Mend: delete or flip line 66. Set newLook false through a `vi.mock` for the dot block while today's dot remains the way back, or delete the block once it is retired.
- **test/unit/status-badge-edges.test.tsx:** 2 cases, line 61 (line 62 expects false) and line 230. Mend as above.
- **test/unit/appearance-control-off.test.tsx:** all 4 cases (lines 26, 30, 44 and 55; line 27 expects false). Mend: delete line 26. Set newLook false through a mock for the other three, which prove that a build without newLook never adds `.dark`.
- **test/unit/news-pinned-off.test.tsx:** all 3 cases (lines 35, 39 and 50). `NewsPage.tsx` line 145 reads the switch. Mend: delete line 35 and mock newLook false for the rest. Or delete the file: `news-pinned-flag.test.tsx` already draws the page both ways through its own mock.
- **test/unit/brand-placements.test.tsx:** at least 4 cases.
  - Line 108 (line 110 expects the real newLook false).
  - The mock controls newLook alone (lines 40 to 52) and spreads the real values, so newNav arrives on. Its newLook-on cases then draw the chrome: lines 131 (line 140), 161 (line 165) and 175 (line 181) fail.
  - Lines 143, 201 and 209 need a run.
  - Mend: delete or flip line 108, and add newNav, held false, to the mock.
- **test/unit/brand-edges.test.tsx:** 2 cases at line 340. The app bar has no "Open menu" button (line 334). Mend: newNav false in the mock (lines 58 to 73).
- **test/unit/chrome-helper.test.tsx:** at least 1 case.
  - The mock holds newLook alone (lines 49 to 61). `drawChrome` (lines 91 to 102) with newLook true draws the app bar and the new footer.
  - Line 336 then fails: Log in, Join LCA, Clubs and More are not in the banner (line 342).
  - Lines 295, 309 and 323 (the newLook true cases), and `drawBar` at line 381 with `Footer`, need a run.
  - Line 139 must move together with the `DRAWN` table (see 2).
  - Mend: newNav false in the mock.
- **test/unit/appearance-control-today.test.tsx:** 3 cases at line 82. It compares the footer's control with today's byte for byte, and the new footer gives the control its own label id and ground. Mend: newNav false in the mock (lines 24 to 27).
- **test/unit/signed-in-header.test.tsx:** 14 cases. It has no mock and draws the real `Navbar`.
  - The 11 signed-in personas at line 200 (Profile and Log out at lines 216 and 217, the More menu at line 179).
  - The cases at lines 228, 251 and 293.
  - Mend: add a mock holding newNav (or newLook) false, since the file tests today's header on purpose.
- **test/unit/clubs-page-narrow.test.tsx:** 1 case, line 100 (fails at lines 105, 107 and 109). `ClubsPage.tsx` line 116, `cardIsButton = !FEATURES.newLook`, makes the name, not the card, the button. Mend: mock newLook false, or rewrite for the new card.
- **test/unit/admin-media-manager.test.tsx:** 5 cases, at lines 341, 352, 360, 381 and 502. They open today's More menu (line 200). Its mock holds only mailLists (line 57), and `App` draws the app bar. Mend: newNav and newLook false in its flags.
- **test/unit/club-confirm-page.test.tsx:** 1 case, the refusals list (lines 176 to 196).
  - The tab bar draws on `/clubs/confirm/:token`: `HIDE_TAB_BAR_ROUTES`, `nav.ts` line 598, does not list it.
  - It carries a signed-out "Log in" link (`nav.ts` line 450), so line 192 finds one where line 193 expects none.
  - Mend: newNav and newLook false in its flags (line 35), or look for Log in inside `main`.

**Pinned to browser files**
- **test/unit/browser-test-wiring.test.ts:**
  - Lines 377 to 408 hold `baseline.json` to today's tokens.
  - Lines 427 and 446 to 450 hold nine `a11y-off` entries in `known-violations.json`, and line 427 needs at least one entry.
  - They move with the baseline and the list (see 2).
- **test/unit/hero-images-edges.test.tsx:** lines 488 to 502 pin the baseline's sha256 and its sample of `/`. They move if the baseline is recorded again.

**Need a run (likely pass)**
- `test/unit/appearance-control.test.tsx`, lines 215 and 228, would read the new footer.
- `test/unit/heritage-app-routes.test.tsx` holds newLook and themeHeritage but not newNav, so `App` draws the chrome. Its header and footer comparisons are made against the home page under the same chrome.
- The governance editor tests (`governanceEditors.test.tsx`, `governanceEditors-board.test.tsx`, `governanceEditors-bylaws.test.tsx`) would also get the heritage rules and seal.
- `App` tests that stub `Navbar` and `Footer` but not the three: `my-region-club-page`, `my-region-page`, `your-club-page-edges`, `your-club-route`, `email-choice-app-routes`. They would gain the skip link and the tab bar (`App.tsx` lines 182 and 268).

**Checked and holding by reading:** `test-setup`, `nav`, `nav-model-edges`, `nav-letter-case-edges`, `chrome-helper-edges` (lines 221 to 230), `scopes-edges`, the club switch tests, `build-date-edges`, `heritage-edges`, `heritage-hooks`, `theme-color`, `reminder-bell`, `tournament-pages-pricing`, `membership-renew`, the manage-page tests and the record tests.

**Wording rules for the edits:** `test-setup.test.ts` lines 96 to 101, 120 to 126 and 306 to 311, and `redesign-status-ws09-step2.test.ts` lines 340 to 348, scan `src/lib/features.ts` and `features.test.ts`. Edits there need no dashes, no tool names, no workflow words and no old initials for US Chess.

## 2. Browser suite
- **The two builds:** `test/a11y/global-setup.ts` lines 75 to 78 and 182 to 198 run `vite build --mode a11y`.
  - `dist-a11y-on` gets `VITE_FLAGS=newLook,themeHeritage,newNav,siteSearch,eventStrip,eventStripLive,liveMarker`.
  - `dist-a11y-off` gets empty flags.
  - The two are served on ports 8801 and 8802 (`playwright.config.ts` lines 135 to 157).
  - `VITE_FLAGS` is read only in a11y mode and can only turn switches on (`features.ts` lines 262 to 281). So after the switch-on, `a11y-off` has the three on, and `a11y-on` differs from it by four switches only.
- **What `builds.spec.ts` checks:** lines 54 to 56 require every switch to be on exactly when the build's flag list names it, and lines 58 to 60 expect the three on only in `a11y-on`. With the three written on, `a11y-off` fails at lines 55 and 58 to 60.
- **The follow-up "Turning a switch on for everyone (WS02 step 2)" (record line 2951):** that check fails whenever a switch is turned on in `features.ts`, since `a11y-off` is the site as visitors see it and the check says which switches that is. The change that turns a switch on for everyone moves the check with it.
- **What `baseline.json` holds:** the `a11y-off` build, light scheme, 1280 by 800, on `/`, `/tournaments`, `/membership` and `/tournaments/fx-t-done`.
  - For each: the body, the first Button, a table header cell and a fixed-width element. Each has its colour, background, border, font and painted pixels.
  - Body text is oklch(0.145 0 0) on white, in "Geist Variable".
  - Buttons are navy rgb(26, 39, 68) on gold rgb(200, 169, 74).
  - The fixed-width figure is oklch(0.556 0 0) in the system monospace stack.
  - Its sha256 is ce04ac06f0b3906739738413ef7aa3a21b0e8b0b9e3fe1c09dbca15f9f4dcbef, matching the record.
- **How it is made again:** `test/a11y/baseline.ts` runs only in the `a11y-off` project (`playwright.config.ts` line 122). It writes the file when the file is missing or with `A11Y_BASELINE=record` (line 153), so the command is `A11Y_BASELINE=record npm run test:a11y` (README line 204). Otherwise it compares: fonts exactly, colours within 2 per channel (lines 159 to 186). Once the switches are on it will fail until it is recorded again or retired.
- **known-violations.json:** its nine `a11y-off` entries go once newLook is on (record line 1922). `smoke.spec.ts` would only report them as fixed (line 82), but the record's rule is to remove them and move the unit pins.
- **The chrome table:** `test/a11y/chrome.ts` lines 209 to 212 say `a11y-off` draws today's chrome at every width. After the switch-on it draws the new one.
- **Specs that lose their subject:**
  - Checks marked "today only" (`onlyToday`/`ifToday`), which would then run on no build: brand (2/7), brand-edges (1/5), home (2/1), nav (4/3), nav-edges (0/1), signed-in (0/10), signed-in-edges (0/11), tokens (0/1).
  - `a11y-off`-only "as today" tests, which would run and fail:
    - brand.spec.ts 198, 253, 335
    - brand-edges.spec.ts 160
    - chess-data.spec.ts 273
    - components.spec.ts 99
    - dock.spec.ts 842 (plus today's viewport tag at line 69)
    - home.spec.ts 146, 208, 298
    - nav.spec.ts 451, 739, 791, 1544, 1886, 2672, 3717, 3765
    - nav-edges.spec.ts 386
    - nav-bars-edges.spec.ts 702
    - print-look.spec.ts 141
    - scopes-edges.spec.ts 405, 485, 536, 584, 684, 771, 833, 847
    - tokens.spec.ts 100, 119, 137, 154
  - The comparison runs in heritage.spec.ts (line 265) and nav.spec.ts (line 569), and the `a11y-off` run in home-edges.spec.ts (record line 1900).

## 3. Scripts and workflows
- **scripts/perf-home.ts:** reads no switch. It builds and measures `a11y-on` (line 74). Its comments at lines 6, 16, 73, 223 and 430 name the switches; record line 2956 says the next change reads them again.
- **.github/workflows:**
  - Nothing reads the switches.
  - `ci.yml` runs the build, `npm test` and the integration tests on pull requests and pushes to main, and `npm run test:a11y` on pull requests only (lines 16 to 21, 46 to 58, 67 to 86).
  - `deploy-worker.yml` (workers/**, functions/utils/**, domain/**) and `migrate-db.yml` (migrations/**) do not start.
- **The pre-paint gate:** `index.html` has no script in its source. `prepaintPlugin` (`vite.config.ts` lines 109 to 128) reads the features file at every build and, when newLook is written on, puts `PREPAINT_SCRIPT` first in the head of every build, Pages included. With newNav as well, it changes the viewport tag to `viewport-fit=cover` and adds a `build-date` meta.
- **First paint in dark mode:** the script (`src/lib/colorScheme.ts` lines 194 to 208) runs before the first paint.
  - It sets `data-look="new"`.
  - It adds `.dark` on `<html>` when Dark is stored, or when System is in force and the device is dark. The first frame is therefore dark, with no flash of the light look.
  - When Light or Dark is stored, it puts a theme-color meta first in the head (#0b1220 or #1a2744). On System the bar follows index.html's two metas.
  - A storage error leaves System. With no `matchMedia` the page stays light unless Dark is stored.
  - `src/main.tsx` lines 21 to 24 set `data-look` again and start following the device.

## 4. Server halves
- **Confirmed:** the brief's list (`REDESIGN_SPEC.md` line 188) names ten constants, none for the three. Their flag rows (lines 214, 215 and 217) name no server half.
- The code has none either. The only mention is a comment at `functions/utils/clubs/pages.ts` line 21.
- **Brief and code disagree on the list itself:**
  - The code has `MAIL_LISTS_ON`, `CLUB_KEEPERS_ON` and `REGION_EVENTS_ON`, which the brief does not name.
  - The brief names six constants not yet in the code.
  - None of this touches the three.
- The link-preview helper (`functions/utils/events/linkPreview.ts` lines 72 to 92) edits the page by element, so the changed head does not affect it.

## 5. index.html, theme colour, fonts and bytes
- **index.html:** the charset is at line 4, today's viewport tag at line 6, and the theme-color metas at lines 11 and 12: #1a2744 for light, #0b1220 for dark. They match `colorScheme.ts` lines 54 and 55. The file links no fonts.
- **Heritage fonts:** loaded only inside the heritage scope, through `src/styles/themes/heritage.css`.
  - Line 101 imports Libre Caslon Display latin 400.
  - Lines 103 to 118 declare Source Serif 4 latin, roman and italic, on the weight axis only.
- **Extra download with the switches on, from the record's figures:**
  - **Every page:** the pre-paint script is 543 characters inline (record line 2076). The covered viewport adds 20 characters and the build-date line about 66 bytes (my count), on a page of 2,212 bytes (line 2485). The chrome's code is already in the main script every visitor loads with the switches off (548,630 bytes at checkpoint F, line 2485).
  - **Logo:** the footer takes a sized copy, 1,818 or 4,596 bytes, in place of today's 16,468-byte logo (lines 2485 and 34).
  - **On a first press:** the Menu sheet's file is 7,322 bytes. Donate's file is 2,305 bytes, with the dialog parts' file of 28,359 bytes (lines 2257 and 2485).
  - **Pages that draw a figure in the fixed-width face:** Geist Mono is 23,128 bytes (line 1542).
  - **Instrument Serif:** declared at `src/index.css` line 9 but drawn by no component, so it is not fetched. The record gives no size. The installed latin roman file is 21,032 bytes.
  - **Home page:** less, not more. One still picture of 43,056 to 175,804 bytes (162,969 on a phone) replaces today's five slide photos, 2,171,020 bytes (lines 31 and 833).
  - **The six heritage pages:**
    - Fonts: Caslon 24,236 plus Source Serif roman 50,824, which is 75,060 bytes; 126,576 with the italic of 51,516 for italic text (lines 1672 and 855).
    - The stylesheet is 2,836 bytes and the layout's file 1,030 bytes (line 916).
    - About, Annual meeting and Champions would also fetch `ThemeScope-*.js`, 2,737 bytes, which Board, Bylaws and Minutes fetch today (line 1917; `HeritageLayout.tsx` line 48).

## Another finding
The media manager's "Group email" menu link exists only in today's header (`src/components/layout/Navbar.tsx` line 107). No file of the new chrome links to `/admin/email`. The record knows this (line 5634) and leaves the row to WS16 step 10 or WS13. Turning newNav on before then leaves the media manager reaching Group email by its address alone.

## Files a switch-on change would touch
1. src/lib/features.ts
2. test/unit/features.test.ts
3. test/unit/feature-overrides.test.ts
4. test/unit/prepaint-gate.test.ts
5. test/unit/dock-build-edges.test.ts
6. test/unit/status-badge.test.tsx
7. test/unit/status-badge-edges.test.tsx
8. test/unit/appearance-control-off.test.tsx
9. test/unit/news-pinned-off.test.tsx
10. test/unit/brand-placements.test.tsx
11. test/unit/brand-edges.test.tsx
12. test/unit/chrome-helper.test.tsx
13. test/unit/appearance-control-today.test.tsx
14. test/unit/signed-in-header.test.tsx
15. test/unit/clubs-page-narrow.test.tsx
16. test/unit/admin-media-manager.test.tsx
17. test/unit/club-confirm-page.test.tsx
18. test/unit/browser-test-wiring.test.ts
19. test/unit/hero-images-edges.test.tsx
20. test/a11y/builds.spec.ts
21. test/a11y/chrome.ts
22. test/a11y/baseline.json
23. test/a11y/baseline.ts
24. test/a11y/known-violations.json
25. test/a11y/smoke.spec.ts (comment)
26. test/a11y/brand.spec.ts
27. test/a11y/brand-edges.spec.ts
28. test/a11y/home.spec.ts
29. test/a11y/home-edges.spec.ts
30. test/a11y/nav.spec.ts
31. test/a11y/nav-edges.spec.ts
32. test/a11y/nav-bars-edges.spec.ts
33. test/a11y/dock.spec.ts
34. test/a11y/signed-in.spec.ts
35. test/a11y/signed-in-edges.spec.ts
36. test/a11y/tokens.spec.ts
37. test/a11y/chess-data.spec.ts
38. test/a11y/components.spec.ts
39. test/a11y/print-look.spec.ts
40. test/a11y/scopes-edges.spec.ts
41. test/a11y/heritage.spec.ts
42. test/a11y/global-setup.ts (comments, lines 5 to 10)
43. playwright.config.ts (comments, lines 6 to 11 and 120 to 122)
44. scripts/perf-home.ts (comments)
45. README.md (lines 202 to 204)
46. REDESIGN_STATUS.md, with a record test for the step, as each step has
47. Only if a run shows they fail: test/unit/appearance-control.test.tsx, test/unit/heritage-layout.test.tsx, test/unit/heritage-app-routes.test.tsx, the three governance editor tests, and the five App tests named in part 1
48. Only if the media manager keeps a menu link under the new chrome: src/lib/nav.ts and the My LCA menu

These need no change: index.html, vite.config.ts, src/lib/colorScheme.ts, functions/**, workers/** and .github/workflows/**.