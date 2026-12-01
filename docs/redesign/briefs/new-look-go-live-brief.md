# Plan: the new look and the new menus on for every visitor

Read only, nothing run or changed. Sources: the clean copy of main at ccf65c3 (<scratchpad>/main-wt), the newsletter switch-on commit 26f0520 (pull request 133, not merged), the preview branch cae2fc3, and the docs branch copy at 0116d40 (<scratchpad>/docs-wt).

## Summary

- **The switch itself.** Three values in src/lib/features.ts (lines 44, 53 and 67). No server constant, migration, worker or workflow changes.
- **The change around it is large.** By reading, it moves:
  - 78 unit cases in 16 files, plus 2 unit files pinned to browser files;
  - about 50 browser cases in about 22 files;
  - the browser baseline, which is recorded again;
  - the record, which gains a block and its own record test.
- **Build one thing first.** The media manager's Group email row in the new menus (record line 5634). The newsletter list will be on by then.
- **Recommended day.** Monday, November 23, 2026 at 2:00 PM Central (8:00 PM UTC), after the newsletter. Never Wednesday, November 25 to Sunday, November 29: Thanksgiving is Thursday, November 26.
- **Size.** 13 steps. The lead needs about 3.5 days of work over the week. One needs about 2 hours, in five short sittings.

**The words so far** (docs branch, docs/redesign/ws16-decisions.md):
- **Decision 68, line 120.** Monday, November 16, 2026, about 8:50 PM to 9:25 PM UTC: "yes all that looks and works great, good job". With it came the one-ring seal and Donate as the About menu's last row "at every width", leaving the bar but staying in the footer and the phone's sheet.
- **Decision 69, line 122.** About 9:24 PM UTC: "yes new llook and everything you say there". The lead's message it answers put the look after the newsletter and named "the two fixes of decision 68, a walk through the signed-in and admin screens under the new menus, and a larger switch-on change with the full checks". It also says the look is shown on the preview at Thursday's meeting.
- **Not written down anywhere.** The eight things checked on Monday are in neither tree.

## 1. Steps in order

### What still has to be looked at (a checklist for a phone and a computer)

- **When.** Once the lead says the fixes are on the preview (step 4).
- **How long.** About 40 minutes.
- **What it adds to Monday's look.** Monday's look was signed out. This list covers the signed-in half, a real phone, Donate's hand-off, dark mode and the two fixes.

On the computer, signed in with its own admin account:
1. Open About, then About LCA. The seal has one thin gold ring.
2. Open the About menu. Donate is its last row and is gone from the top bar. Narrow the window to half the screen: still no Donate in the bar.
3. Press My LCA. It lists My LCA, Board inbox, Admin and Log out. Press Admin: the Admin panel opens.
4. In Admin, open Group email. The newsletter tab opens inside the new header and footer. (This needs pull request 133 on the preview.)
5. Open About, then Board & regions, and press Add a board seat. The form looks like the site's other forms. Close it without saving.
6. Set Appearance in the footer to Dark.
   - On Tournaments, press Past: is it plain which tab is picked?
   - Open Admin, then Members: is everything readable?
   - Set Appearance back to System.
7. Open About, then Donate, pick an amount and go on. Stripe's page must say test mode. Do not pay; go back.
8. Press My LCA, then Log out. The home page shows, signed out.

On the phone, with a second address (a first sign-in on the preview makes a plain member):
9. The bottom row reads Tournaments, Clubs, Log in, Menu. Nothing sits under the notch or the bottom bar.
10. Press Log in and sign in. The third tab now reads My LCA.
11. Press Menu. It shows Donate, My LCA, Join LCA, Log out, LCA on Facebook, Contact, Website help and Appearance. Press Close.
12. Open Contact and tap into a box. The tabs hide while the keyboard is up.
13. Turn the phone on its side and back. Nothing overlaps, and the page scrolls.
14. In Menu, set Appearance to Dark.
    - The browser's top bar turns dark.
    - On Tournaments, press Past: is it plain which tab is picked?
    - Set it back to System.
15. In Menu, press Donate and go on to Stripe (test mode). Go back without paying.
16. In Menu, press Log out.

Once, in Cloudflare on the computer (10 minutes, any day this week):
17. The preview deploy's database binding reads lca-db-preview (AC9, record line 1736).
18. The Preview environment's secrets hold Stripe test keys, and no live Stripe or Resend key (README lines 155 to 161).
19. For louisianachess.org, Rocket Loader is off (Speed, Optimization). This item is my reasoning, not the scouts':
    - The preview's pages.dev address carries no zone settings; the live domain may.
    - Rocket Loader would rewrite the inline pre-paint script.

Send the lead anything that looked wrong, with the page and the device. The other roles come as pictures from the lead (step 5): club representative, director, board member, the president, an LCA officer, an expired member and the media manager.

### The steps

1. **By hand: checklist items 17 to 19.** 10 minutes, any day before step 6.
2. **By hand: answers decisions 1 to 12 (part 6).** 20 minutes, by Wednesday, November 18, 2026.
3. **Lead: the Group email row (decision 3).** Half a day, one gate.
   - A small change of its own, cut from main after the fixes change merges, since both edit src/lib/nav.ts.
   - Then a draft pull request, the go-ahead and the merge.
4. **Lead: bring the preview up to date.** 20 minutes, before Thursday, November 19, 2026, since the meeting shows the preview.
   - Once pull request 133, the fixes change and step 3 are on main, merge main into preview-switches. The preview is live 1 to 3 minutes later (record, the 0059 notes).
   - Read the role in the preview database. Set the account to LCA admin there only on the yes by name (decision 12).
5. **Lead: figures, pictures and a summary.** Half a day, on the machine once it is free.
   - The lab run on the preview: Lighthouse 13.5.0, mobile, on /, as record line 1898 asks.
   - The Georgia run with Gelasio, through test/a11y/heritage.spec.ts (record line 1913).
   - Pictures of the My LCA menu and the Menu sheet for each made-up person of the test build (test/a11y/signedIn.ts with test/unit/fixtures/navPersonas.ts), at 1280 and 390 pixels.
   - A one-page plain summary of the judgement calls of steps 23 to 32 (decision 6).
6. **By hand: checklist items 1 to 16.** 40 minutes, Friday, November 20, 2026 or that weekend.
7. **Lead: a scratch run.** About 1 hour of machine time. In a throwaway copy with the three switches written on, run the unit suite and the browser suite to get the full list of failures. This is the record's own method (line 1000).
8. **Lead: the switch-on change (part 2).** About 1.5 days, Friday, November 20 to Sunday, November 22, 2026.
   - Cut it from main after the merges above.
   - Then the gates, a review round, and a draft pull request with its text and pictures.
9. **By hand: reads the summary and the pull request's text.** Says go and names the time. 30 minutes.
10. **Lead: the merge.** 1 hour.
    - First tell the open branches (the newsletter page, the clubs work) that the switches arrive with main's next merge.
    - Merge with a merge commit, then watch Pages go live and CI run on main.
    - Do the live check with tools (part 3).
11. **By hand: a short look on the live site.** 20 minutes, right after step 10. Signed in as admin, repeat checklist items 3, 4 and 8, then make the test donation (decision 10).
12. **Lead: record it.** 30 minutes. Record the merge and the live check, and delete preview-switches on the yes.
13. **Lead and by hand: watch for two days.** Hold other merges, and revert if needed (decision 11).

## 2. The switch-on change

**What it is cut from.** Main, after pull request 133, pull request 134 (the clubs checkpoint V, which waits behind the mail switch-on per the docs branch), the fixes change and the Group email row. Found in this pass: 26f0520 already edits src/lib/features.ts, test/unit/features.test.ts, test/a11y/builds.spec.ts (it adds `SHIPPED_ON = ['mailLists']`) and test/unit/signed-in-header.test.tsx. The fixes change will edit the first three again for clubEmailHidden and rosterShortNames.

### The switch
- **src/lib/features.ts.** Set lines 44, 53 and 67 to true.
- **Its comment.** Rewrite the comment at lines 33 to 36 and keep its opening words "// Redesign, Phase 0"; test/unit/test-setup.test.ts line 121 slices the file from there.
- **Word rules for the edit.** No dashes, no tool names and no old initials of US Chess (test-setup.test.ts lines 120 to 126 and 306 to 311, and redesign-status-ws09-step2.test.ts lines 340 to 348, which lists this file).

### Unit tests (78 cases in 16 files by reading)

I re-read features, feature-overrides, prepaint-gate, dock-build-edges, status-badge and heritage-layout, and the scouts' counts held.

**Rewrite to the new values:**
- **test/unit/features.test.ts** (3 cases, lines 53 to 57).
  - Take the three out of PHASE_0 (lines 22, 23, 25).
  - Add a list of switches the site ships on, held true, and include it in the subset check at line 85.
  - Line 6 says so.
- **test/unit/feature-overrides.test.ts** (cases at lines 62 and 71). Point `FLAGS` (line 20) and line 78 at switches that stay off, for example siteSearch, eventStrip and liveMarker.
- **test/unit/prepaint-gate.test.ts** (11 cases: 58, 78, 91, 110, 201, 212, 237, 252, 266, 297, 310).
  - Flip lines 59 and 92.
  - The rewrites at lines 79, 111, 114, 242 and 302 accept true or false.
  - The builds meant to have the switches off get a features file written off, through `prepaintPlugin(featuresFile)` (vite.config.ts line 109). With newNav on, the one-page test page has no viewport tag and the plugin throws (vite.config.ts line 61).
- **test/unit/dock-build-edges.test.ts** (12 cases: six at line 84, four at 101, one at 105, one at 140). The same two mends: `featuresFile` at line 78, and the builds that read the real file.

**Hold today's look off with a mock.** Today's code stays the way back until it is deleted. Delete each case that asserts the shipped value is off:
- status-badge.test.tsx (10): delete line 66; mock newLook off for lines 246 to 272.
- status-badge-edges.test.tsx (2): lines 61 and 230.
- appearance-control-off.test.tsx (4): delete line 26; mock the other three.
- brand-placements.test.tsx (4 or more): delete line 108; add newNav held off to the mock at lines 40 to 52.
- brand-edges.test.tsx (2): newNav off in the mock at lines 58 to 73.
- chrome-helper.test.tsx (1 or more): newNav off in the mock at lines 49 to 61. Line 139 moves with `DRAWN`.
- appearance-control-today.test.tsx (3): newNav off in the mock at lines 24 to 27.
- signed-in-header.test.tsx (14): a new mock holding newNav off, keeping pull request 133's media-manager answer.
- clubs-page-narrow.test.tsx (1): newLook off, or rewrite line 100 for the new card.
- admin-media-manager.test.tsx (5): newNav and newLook off in its flags (line 57).
- club-confirm-page.test.tsx (1): the same at line 35, or look for Log in inside main.

**Delete:**
- test/unit/news-pinned-off.test.tsx (3 cases). test/unit/news-pinned-flag.test.tsx already draws the page both ways.

**Move with the browser files:**
- **test/unit/browser-test-wiring.test.ts.**
  - Lines 377 to 408 read the new look's tokens.
  - Lines 420 to 450 take an empty known list. Line 427 wants more than none, and the title and counts at lines 444 to 450 change.
- **test/unit/hero-images-edges.test.tsx.** Lines 486 to 502 take the new sha256 and the new sample of `/`.

**Need a run (likely pass):**
- appearance-control (lines 215 and 228).
- heritage-layout. The record's two cases from step 32 cannot be found in today's code by the scout or by me: the base-look wrappers draw only while a form is open (BoardPage.tsx lines 191 and 364 to 366, GovernanceDocuments.tsx line 288).
- heritage-app-routes and the three governanceEditors files.
- my-region-club-page, my-region-page, your-club-page-edges, your-club-route and email-choice-app-routes.
- Found in this pass:
  - app-frame, chrome-bars-app and chrome-helper-app hold newNav and newLook but let themeHeritage arrive on.
  - Checkpoint V's region-events-pages and region-events-steps stub the header and footer but spread the real switches, so they gain the skip link and the dock (App.tsx lines 182 and 268).

### Browser suite

**Builds, table, baseline and known list:**
- **test/a11y/builds.spec.ts.**
  - `SHIPPED_ON` gains the three.
  - Lines 58 to 60 expect true in both builds.
  - The comment at lines 6 to 11 changes.
  - `a11y-off` keeps an empty flag list (global-setup.ts line 77). redesign-status-ws02-step2.test.ts line 365 pins that, and nav-model-edges.test.ts lines 300 to 302 hold as written.
- **test/a11y/chrome.ts.** `DRAWN` for `a11y-off` becomes new for header and footer (lines 209 to 212).
- **test/a11y/baseline.ts.** The header (lines 3 to 6) and the comment string at line 144, which is written into the file, now say "the switches as the site ships them".
- **test/a11y/known-violations.json.**
  - The nine `a11y-off` entries come out. Three colour findings go with newLook. The six slideshow dots go too, since newLook draws the still hero (features.ts lines 41 to 42).
  - Its comment keeps "step 32" and "nothing new may be added" (browser-test-wiring lines 422 to 423).
- **test/a11y/smoke.spec.ts.** Only its line 4 comment changes.

**Delete, since their subject has left the site.** These are the scouts' list; I checked a sample.
- brand.spec.ts 198, 253, 335; brand-edges.spec.ts 160.
- chess-data.spec.ts 273; components.spec.ts 99.
- dock.spec.ts 842, plus today's viewport tag at line 69.
- home.spec.ts 146, 208, 298.
- nav.spec.ts 451, 739, 791, 1544, 1886, 2672, 3717, 3765; nav-edges.spec.ts 386; nav-bars-edges.spec.ts 702.
- print-look.spec.ts 141.
- scopes-edges.spec.ts 405, 485, 536, 584, 684, 771, 833, 847.
- tokens.spec.ts 100, 119, 137, 154.
- Where one has no twin on `a11y-on`, re-point it instead.

**Give `a11y-off` the `a11y-on` expectations, or drop its half.** Found in this pass; the scouts did not list these:
- scope-switch.spec.ts, the test at line 114. Its `a11y-off` half (lines 170 to 173) says the looks change no colour, but their colours sit under `:root[data-look="new"]` (heritage.css line 163, index.css line 404).
- scope-switch-edges.spec.ts, lines 125 to 126.
- chess-data-edges.spec.ts:
  - line 123, four fixtures, which expect today's white ground;
  - lines 271 to 281, which expect no Geist Mono;
  - line 300, which expects "2.5".
- components-edges.spec.ts, lines 152, 411 to 412 and 452 to 455.
- dark-grounds.spec.ts, lines 233 to 236.
- heritage.spec.ts, lines 214 to 215 and 666 to 667.

**Comparison runs.** Drop the `a11y-off` half of heritage.spec.ts line 264, nav.spec.ts line 569 and the home-edges run (record line 1900).

**Leave as they are.** The checks marked onlyToday and ifToday (brand, brand-edges, home, nav, nav-edges, signed-in, signed-in-edges, tokens) then run on no build. WS02 step 8 left today's footer checks that way (record line 2966), and the block lists them.

**Comments only.** global-setup.ts lines 5 to 10, and playwright.config.ts lines 6 to 11 and 120 to 122.

**After the switch-on the two builds draw the same pages (by reading).**
- Nothing passes `eventMode` to the sheet (MobileMenu.tsx lines 134 to 139).
- No list holds the search entry (nav.ts line 166).
- Nothing outside nav.ts reads the four gates.
- Trimming the double run is for later.

**An approach I recommend against.** Keeping a third build of today's site. `VITE_FLAGS` can only turn switches on (features.ts lines 262 to 272), so it would need a change there and a third server. A revert brings the deleted checks back together with today's site.

### The baseline, made again
1. Make every other mend first, with the three written on and line 144's string changed.
2. Run `A11Y_BASELINE=record npm run test:a11y` (README line 204; baseline.ts line 153).
   - baseline.ts runs on `a11y-off` alone (playwright.config.ts line 122) and writes test/a11y/baseline.json.
   - A narrower run with the same effect, by my reading of package.json line 30: `node --no-warnings --experimental-strip-types test/a11y/global-setup.ts && A11Y_BASELINE=record npx playwright test --project=a11y-off test/a11y/baseline.ts`.
3. Read the new file. On the four pages, the body, the Button, the table header and the fixed-width figure carry the new look's tokens, and the figure uses Geist Mono.
4. Run the suite again without the variable. It must print "Baseline matches: no colour or font changed." and pass.
5. Write the old sha256 (ce04ac06f0b3906739738413ef7aa3a21b0e8b0b9e3fe1c09dbca15f9f4dcbef) and the new one in the block and at hero-images-edges.test.tsx line 489.

### Docs and scripts
- README.md lines 196 to 204.
- The comments in scripts/perf-home.ts (lines 6, 16, 73, 223, 430), which record line 2956 asks for.

### The record
- **A new section at the end** of REDESIGN_STATUS.md, "## Phase 0: the new look and the new menus turned on", with Status, Branch and PR lines. The end is quiet: 14 WS02 record tests read the WS02 section up to "## WS03".
- **Its block**, "### The switch-on: newLook, themeHeritage and newNav turned on", in the form of 26f0520's block:
  - The opening: what the change is, the words with decision numbers and days, the base, and that the merge waits for a go-ahead.
  - What it carries.
  - the checks:
    - each of WS01's five in record line 1920, with its result or the waiver;
    - the WS02 "Looks at" items at lines 2961, 2965, 2975, 2985, 3002 and 3011;
    - the go-ahead on the checkpoint I default (lines 2555 and 2939).
  - What the merge does to production, by person: signed out on a computer, a tablet and a phone; dark mode; the six heritage pages; the home page; each role; the media manager; a donor; a tab left open.
  - What stays off, and what a visitor may notice half-done.
  - What it meets from other work.
  - The rollback.
  - Files, with test counts.
  - Pins moved.
  - The browser suite and the baseline's two sha256 values.
  - The build and the lint.
  - The pull request's text: What this is, What the merge does to production, What one does before and after, Checks, What comes after.
  - The Checks line.
  - The follow-ups it closes: lines 1920, 1921, 1922, 2951, 2956 and 5634.
- **One line at the end of the WS02 follow-ups, plus the WS02 Status line's tail**, as 26f0520 did for WS16.
- **A new record test**, test/unit/redesign-status-new-look-switch-on.test.ts, in the form of 26f0520's redesign-status-ws16-switch-on.test.ts.
- **Pins moved.** A run names them. The newsletter change moved five.

### Not touched
index.html, vite.config.ts, src/lib/colorScheme.ts, functions/**, workers/**, migrations/**, wrangler.toml and .github/workflows/**. deploy-worker.yml and migrate-db.yml do not start.

## 3. The day

### What could go wrong, and what to do
- **The Pages build fails.** Pages keeps the last good site, so visitors see no change. Fix forward or revert. The pull request's CI build should catch it first.
- **A page breaks for some people.** Signed-in and admin pages are not in the browser matrix (record lines 1923 and 2945).
  - They meet "Something went wrong" with a Refresh button.
  - No page error reaches anyone: ErrorBoundary.tsx lines 21 to 23 only write to the browser's console. So reports come from people.
  - If signing in, registering or paying breaks, revert at once. Otherwise fix forward that day.
- **A dark phone shows a light first frame.** This happens only if a zone setting rewrites the pre-paint script (my reasoning). src/main.tsx lines 21 to 24 set the look again, so it is a flash. Turn the setting off; no code change.
- **Donate fails on live Stripe.** The dialog shows "Could not start the payment process. Please try again in a moment." (checkout.ts line 59). Check the keys and the webhook (webhook.ts lines 47 to 63). A revert takes Donate away again.
- **The media manager finds no Group email link.** This happens only if decision 3 is (b). Give them /admin/email.
- **Tabs left open across the deploy.**
  - Each reloads once (reloadOnStaleChunk.ts lines 83 to 94).
  - A tab that already used its one reload shows the error screen until Refresh (record line 3024).
  - Nothing to undo.
- **People look for Profile, Support or Scanner in the top bar.** Profile is now My LCA. Support is now Website help, in the footer and the Menu. Scanner is under Tournaments, and in the footer.
- **Admins on a phone.** The dock may cover the end of the members export panel, and a tap on a tab while the seats menu is open follows the tab (record line 2382, read from the classes, not measured). Use a computer.
- **Open branches fail their own tests after merging main.** Visitors see nothing. Those branches hold the switches in their tests.
- **Dark mode's picked tabs and filters are hard to see.** 1.17 to 1 (record line 1842). See decision 9.

### The revert
- **How.** `git revert -m 1 <merge sha>` on main, then push. This is the record's own rollback (lines 511, 999 and 2263).
- **Timing.** Pages is live 1 to 3 minutes later.
- **CI.** CI runs the build and the tests on the push (ci.yml lines 16 to 21). The browser job runs on pull requests only (line 70). It does not need to run, since the revert brings back the old tests and baseline with the old site.
- **Nothing else to undo.** No database, worker or secret changes.

### What a visitor who kept the old files meets
There is no service worker, and public/_headers holds only the clubs confirm page's headers. So "old files" means a tab left open.
- **A fresh load.** Today's site: today's header and footer, the light look only, and the slideshow.
- **A tab open on the new look.**
  - It keeps the new look on what is already drawn.
  - The first page it opens whose file the revert renamed triggers the one reload, and it comes back as today's site.
  - A tab that already used its reload, for example one open across the switch-on too, shows "Something went wrong" (ErrorBoundary.tsx lines 33 and 40 to 41). Refresh brings today's site.
- **A saved Light or Dark choice.** It stays in the browser (colorScheme.ts line 41, `lca-appearance`). Today's site ignores it and draws light. The choice returns if the look goes on again.
- **Sign-ins.** They stay.
- **A donor at Stripe.** They return to /donate/success, which both builds have, and the webhook marks the payment either way.
- **The media manager.** Today's header gives them Group email back (Navbar.tsx lines 106 to 108).

### The live check by the lead
- **The page head.** Fetch the live / and confirm:
  - the head starts with the pre-paint script unchanged;
  - the viewport tag carries `viewport-fit=cover`;
  - there is one build-date meta;
  - the description is unchanged.
- **The switches chunk.** It reads the three true.
- **The pages, at 1280 and 390 pixels, light and dark.**
  - /, /tournaments, a tournament page, /clubs, a club page and the six heritage pages.
  - Donate's dialog, up to Stripe's live page, without paying.

## 4. Fix or build first, and what can wait

**Build first.**
- The Group email row (decision 3).
- Today's header has it (Navbar.tsx lines 85 to 108). The new menus build their rows in nav.ts lines 412 to 425 and have none.
- The fix is small:
  - an entry for /admin/email, gone with myLcaRail;
  - a mediaManager field on the person (headerParts.ts lines 57 to 65);
  - one `useMediaManager` call in the bars, under the same condition as Navbar.tsx line 89;
  - tests.
- It is drawn only with the chrome on, so it ships with every switch off and shows nothing until the switch-on.

**Already in hand, and the switch-on waits for them.**
- The fixes change: the one-ring seal, Donate in the About menu, the Champions changes and the two privacy switches.
- Pull request 133, the newsletter list.
- The merge of main into preview-switches.

**The choice, not required.** Decision 7 (b), decision 8 (b) and decision 9 (b).

**Can honestly wait behind the switches that stay off.** Each of these draws nothing, or keeps today's page:
- Search, the event strip, the event bar and the Live tag.
- The My LCA menu's to-do group, event line, Family row and Membership card; the Admin row's count; the tab's count (WS02 step 17).
- The rows of the five early switches.
- WS02 step 18's sweep:
  - the 32-pixel Appearance buttons;
  - the tablet header on a phone on its side (64 of 390 pixels);
  - the short heritage page's shift;
  - one reload per deploy. That last item ships with every switch off, so it needs the yes (REDESIGN_SPEC.md line 187), and the error screen has Refresh meanwhile.
- The page rebuilds, including the governance pages' own side column.
- The admin screens' old layout inside the new frame.
- The minutes page's unnamed buttons. They are present with every switch off too.
- The About page's old initials of US Chess and its dashes (AboutPage.tsx lines 27 to 45). They are live today.

## 5. Estimate

- **Steps.** 13: 8 for the lead and 5 by hand.
- **The lead, about 3.5 days of work:**
  - the Group email row: half a day;
  - the preview and its database check: 20 minutes;
  - the lab run, the Georgia run, the pictures and the summary: half a day;
  - the scratch run: 1 hour of machine time;
  - the switch-on change: 1.5 days, of which unit mends about 3 hours, browser mends about 4 to 5 hours, the baseline 1 hour, the record and its test 2 to 3 hours, and gates and review 3 to 4 hours;
  - go-live and the record: 1.5 hours;
  - watching: about an hour a day for two days.
- **By hand, about 2 hours in all:**
  - decisions: 20 minutes;
  - Cloudflare: 10 minutes;
  - the checklist: 40 minutes;
  - the summary and the pull request: 30 minutes;
  - the live look and the donation: 20 minutes.
- **Machine.** About 3 to 4 hours.
  - The last recorded browser run took 18.6 minutes at 859 tests; the suite now holds 995.
  - The unit run's length is not in the record.
  - The machine is shared with the newsletter page's work.
- **Calendar.**
  - Tuesday, November 17 to Monday, November 23, 2026, if the fixes change merges by Thursday, November 19 and the newsletter is out by Friday, November 20.
  - The critical path is that merge, plus the machine's free hours.

## 6. Decisions (recommended option first)

1. **The day.**
   - (a) Recommended: Monday, November 23, 2026 at 2:00 PM Central (8:00 PM UTC), with no LCA event that day. Tuesday, November 24 at the same time is the fallback.
   - (b) Tuesday, November 24.
   - (c) Monday, November 30, 2026, after Thanksgiving.
   - Never Wednesday, November 25 to Sunday, November 29.
2. **If the newsletter is not out by Friday, November 20, 2026.**
   - (a) Recommended: the look waits, as decision 69 says, and goes on the first weekday after the newsletter, outside the holiday days.
   - (b) It goes on Monday, November 23 anyway.
   - (c) It waits for the newsletter whatever its day.
3. **The media manager's Group email link in the new menus.**
   - (a) Recommended: a small change of its own before the switch-on (half a day).
   - (b) Wait for WS16 step 10, in checkpoint N, planned for about Monday, November 23, 2026 (docs branch HANDOFF.md line 671), and switch on after it.
   - (c) Switch on without it. The seat's holder uses /admin/email. That is fine if nobody holds the seat yet, or if the holder is an LCA officer with Admin (view only).
4. **The three switches.**
   - (a) Recommended: together, as they were approved. Today's header under the new look was never looked at (record line 2965).
   - (b) newLook and themeHeritage first, newNav later.
5. **The default that newNav waits for checkpoint I** (WS02 steps 17 to 19, not built; record lines 2555 and 2939).
   - (a) Recommended: waive it for newNav. Search and the event strip stay off.
   - (b) Wait for checkpoint I (weeks).
6. **The judgement calls of steps 23 to 32, the lab run and the Georgia run.**
   - (a) Recommended: Reads the lead's one-page summary with both figures (about 20 minutes) and says yes.
   - (b) one reads all ten lists first (several hours).
   - (c) They are waived on the strength of Monday's look and the checklist.
7. **Support's place.**
   - (a) Recommended: Website help in the footer and the Menu is enough (record line 2953).
   - (b) A Support row in the menus too, as a small change first.
8. **The site's description in index.html, line 9, with its dash.**
   - (a) Recommended: leave it for now.
   - (b) one gives the words, and the switch-on carries them.
9. **Dark mode's hard-to-see picked tabs and filters** on /tournaments, /clubs, /champions and the event page's byes.
   - (a) Recommended: go live after they are seen in the checklist. WS04, WS05, WS06, WS09 and WS10 mend them as they rebuild (record line 1842).
   - (b) A small rule first that marks a picked control in dark mode (about half a day).
   - (c) Everyone starts in Light, with dark only when picked.
10. **A test donation.**
    - (a) Recommended: Gives $1 with their own card on the live site after the merge and refunds it in Stripe. The lead checks the payment row reads completed.
    - (b) No test.
11. **After the merge.**
    - (a) Recommended:
      - Hold every other merge for two days unless it mends the switch-on, so a revert stays clean. Checkpoint N then waits for Wednesday, November 25 at the earliest, or Monday, November 30.
      - The lead may revert at once if signing in, registering or paying breaks, and says so after.
    - (b) Merges go on as usual, and every revert waits for a decision.
12. **The role on the preview database.**
    - (a) Recommended: the lead reads it and, on the yes by name, sets the account to LCA admin there. Previews share the live sign-in project (wrangler.toml lines 22 and 65; README lines 153 to 154). A preview sign-in copies the preview's role into the account's sign-in metadata (members.ts lines 54 to 61). The server reads the role from the database (auth.ts line 126), so the copy only affects a page's first draw (roles.ts lines 48 to 55).
    - (b) The admin half is skipped and the lead's pictures are read.

## Beyond the scouts, and what I could not find

**Found in this pass:**
- Decisions 68 and 69, on the docs branch.
- 26f0520 as the model for a switch-on change, and as a source of edit conflicts.
- Checkpoint N's planned day.
- The browser failures in scope-switch, scope-switch-edges, chess-data-edges, components-edges, dark-grounds and heritage.
- Five more unit files that need a run.
- Line 144's string, which is written into baseline.json.
- The shared sign-in project between previews and the live site.
- No service worker, and no page error reports.
- CI's browser job runs on pull requests only.
- The safe-area padding (index.css lines 972 to 975).

**My reasoning only:**
- Rocket Loader and the live domain's zone settings.
- Thanksgiving's effect on the day.
- The two-day hold on other merges.
- The time estimates.

**Not found:**
- The eight things checked on Monday.
- Whether the preview holds Stripe test keys, and whether one is an admin in the preview database.
- Whether anyone holds the Media manager seat.
- The unit run's length.
- WS02 step 19's contents.
- The cutover's branch: none is in the branch list.
- Whether an LCA event falls on the day.

### Critical Files for Implementation
- <scratchpad>/main-wt/src/lib/features.ts
- <scratchpad>/main-wt/src/lib/nav.ts
- <scratchpad>/main-wt/test/a11y/builds.spec.ts
- <scratchpad>/main-wt/test/a11y/baseline.ts
- <scratchpad>/main-wt/test/unit/prepaint-gate.test.ts
## Added Tuesday, November 17, 2026 (from the preview notes change and the clubs stream)

- **The build that is rehearsed must be the build that goes live.** The browser tests' new-look build (a11y-on) has seven switches on: newLook, themeHeritage, newNav, siteSearch, eventStrip, eventStripLive and liveMarker. The go-live set is the first three plus whatever is shipped on by then (mailLists and clubEmailHidden once pull requests 133 and 135 merge; clubKeepers once the clubs switch-on merges). The go-live change needs a rehearsal build with exactly that set, and its own browser run.
- **The old club page in the new look.** `newClubs` is not switched on in production before Tuesday, November 24, 2026 (the clubs stream's word), so between the go-live and that day a visitor meets the old club page in the new look. Its one browser check is pull request 135's test at line 902 of `test/a11y/scopes-edges.spec.ts` (two contact links, no address, 4.5:1, light and dark), which runs on a11y-on. The clubs stream keeps `newClubs` out of a11y-on (it gives the clubs pages a third build), so that check stays. The rehearsal build must run it too.
- **The footer's System, Light, Dark switch at 320 pixels.** In the new look, with WCAG text spacing turned up, the switch makes the page scroll sideways (342 of 320 pixels), on /champions and /about alike. Found by the Champions page review of pull request 136; the footer is not part of that change. Mend it and hold it with a browser test before the go-live (task 52).
- **Pull request 136 ships with it.** The seal with one ring and Donate in the About menu are code behind the same three switches, so they are first seen at the go-live. The six choices on 136 must be settled before it.

## Added Wednesday, November 18, 2026, 1:14 AM UTC: the Newsletter row in the new menus
The newsletter page's review (the mend's item M14) built the way in for TODAY'S menu only (Navbar.tsx, beside Group email, with mailPage on). The same row in the new menus (src/lib/nav.ts, ENTRIES and myLcaRows) was LEFT: it moves the navigation model's count from 41 to 42 and the record tests that pin it. A ready attempt is kept at ws16-p2/checkpoint/mend/m14-attempt-nav.patch. It must be in before the new look and menus go live (decision 69), or the page loses its way in on that day. Also left with it: Newsletter in Admin's own sections, and the media manager's rows in the new menus.

## Added Wednesday, November 18, 2026, 1:35 PM UTC: the dock swallows a first press made straight from a text field (from the clubs work's lead; not mended)
With the new menus on, below 768 pixels wide and with no on-screen keyboard open (a narrow desktop window, or a tablet with a keyboard of its own), a pointer's first press on a button, made straight from a text field, is lost. The dock hides while a text field has the focus (the fallback rule keyboardOpenNow in src/components/layout/dockParts.ts); as the press begins the focus leaves the field, the dock comes back under the pointer before the press ends, and the press ends on the dock: mousedown on the form's button, mouseup on the dock's link, the click delivered to their common ancestor, so nothing is sent and nothing navigates; the second press works. It meets every form whose button can sit where the dock comes back (sign in, contact, any editor, the newsletter's own page's bar on a narrow window). On a real phone the on-screen keyboard keeps the dock hidden through the tap, so it is mostly a narrow-window fault; nobody has tried it on a device. A mend belongs in the dock's own files: do not bring the dock back while a pointer is down, or until the press has ended. It must be mended, with a browser test that makes the press, BEFORE the new look and menus go live (decision 69). The clubs lead has a trace script.
How the clubs lead traced it (peer data, Wednesday, November 18, 2026, 1:37 PM UTC): a Playwright script of about twenty lines in ITS scratch space (ws09-26/look/ris/rig/debug-click.mjs; not on this machine), run at 390 by 844 with reduced motion against a local build of redesign/ws09-clubs-x with the new look, the new menus and the club pages on, at /clubs/example-chess-club: fill "Your name", "Your email" and the message box (focus left in the message box); listen for mousedown, mouseup, click and submit on the document; press "Send message" with the pointer. Trace: mousedown on the button, mouseup on the dock's "Tournaments" link, click on their common ancestor, no submit; a second press sends. Not traced at 320. Any page with a text field straight above a button where the dock comes back shows it. Its own form keeps a focused control clear of the bars with keepFocusClearOfBars in src/areas/clubs/clubPage.ts on that branch (reads --bottom-chrome-h and the stuck row's bottom).
