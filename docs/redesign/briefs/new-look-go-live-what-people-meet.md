Summary: at ccf65c3 the new chrome works for signed-out and signed-in visitors, using today's role rows. Search and the event strip are not drawn at all, so nothing in the chrome does nothing when pressed. The real go-live gaps are four:
- the media manager's Group email link is missing from the new menus;
- the step 32 checks are not recorded as done, and the brief makes them the condition for `newLook` and `themeHeritage`;
- Donate becomes a live payment path for the first time;
- the signed-in and real-phone checks were not covered by Monday's signed-out look.

All paths are absolute, in the clean copy of main at commit ccf65c3. I only read and searched files: no build, test or browser run, and nothing was changed.

## 1. What a signed-in person meets under newNav today

"The chrome on" means `newNav` and `newLook` both on. With `newNav` on alone, the site keeps today's header and footer. Every switch is off at ccf65c3: 45 of them, including `mailLists`, `clubKeepers` and `regionEvents`, which were added after WS02.

**The same for everyone signed in, by width**
- **1024 pixels and up.** The right side reads: Donate, My LCA ▾, then the gold join slot (Join LCA, Renew, or nothing).
  - When the row is tight, Donate moves to the About menu's last row first, then the two-line name hides.
  - The slot is empty while the member is still loading.
- **768 to 1023 pixels.** Tournaments, Clubs, Donate, My LCA ▾ (the same menu), then a bordered Menu button that opens a 400-pixel drawer. Join LCA and Renew are in the drawer, not the bar.
- **Below 768 pixels.**
  - The app bar shows the rook and the name, plus the section's name on the Scholastic, News, Membership and About pages. It has no Menu button while the tab bar shows.
  - The tab bar is the same four tabs for every role: Tournaments, Clubs, My LCA (to /dashboard), and Menu (which reads Close while the sheet is open). There is no to-do count.
- **The Menu sheet (phone) and drawer (tablet).**
  - The six sections, with the current one open.
  - A row of buttons: Donate, My LCA, then Join LCA or Renew.
  - The account group: the menu's role rows and Admin row, then Log out.
  - LCA on Facebook ↗, Contact and Website help, then the Appearance switch.

**By role** (My LCA menu rows; the sheet's account group is the same list without My LCA)

| Person | My LCA menu | Sheet account group |
|---|---|---|
| Member, active or with no membership | My LCA, Log out | Log out |
| Expired member | My LCA, Log out | Log out |
| Club representative | My LCA, Workspace, Log out; Board inbox too if they hold a seat | Workspace, Log out |
| Tournament director (the role, or anyone directing an event) | My LCA, Workspace, Log out | Workspace, Log out |
| Board member (holds a seat, plain member role) | My LCA, Board inbox, Log out; My region's clubs too for a regional seat that covers clubs | Board inbox, Log out |
| President (`lca_observer`) | My LCA, Board inbox, Admin (view only), Log out | Board inbox, Admin (view only), Log out |
| LCA officer (`lca_officer`) | same as the president | same |
| LCA admin | My LCA, Board inbox, Admin, Log out | Board inbox, Admin, Log out |

**Where each link leads**
- My LCA: /dashboard, a page headed "My Profile".
- Workspace: /workspace, for the workspace roles and anyone directing an event.
- Board inbox: /board/inbox, for anyone signed in. The page shows its own empty state when there is no seat.
- My region's clubs: also /dashboard. With `clubKeepers` on, that page carries an "Open My region" link.
- Admin and Admin (view only): /admin, headed "Admin panel". The president's row says "view only" although the president can send Group email and edit governance documents.
- Log out: signs the person out, then opens the home page.
- Join LCA and Renew: /membership.
- Donate: today's donation dialog, then Stripe in the same tab. After paying the donor returns to /donate/success; after cancelling, to the home page.

**What today's header reaches that the new chrome does not**
- **Group email (/admin/email) for the media manager, with `mailLists` on.** Today's header adds it. The new menu and sheet have no such row. The record already knows this and hands the fix to WS16 step 10 or WS13, on the premise that the chrome stays off when the newsletter goes on.
  - An LCA officer who is the media manager can still get there through Admin (view only) (record line 5633).
  - A media manager whose role Admin does not let in has no link anywhere; the dashboard draws its Admin button by role (record line 5578).
- **Scanner.** Today it is a link in the desktop bar. In the new desktop header it appears only in the footer's Play column; on tablets and phones it is under Tournaments in the sheet.
- **Support.** Today it is in the More menu. Now it is "Website help", in the footer and the sheet only. The confirmation that this is acceptable is still open (record line 2953).
- **Today's footer** links Log in, My profile and Find a tournament; the new footer drops them.
- **Kept, under new names:** Admin panel (now Admin), Profile (now My LCA), Workspace, Board inbox, My region's clubs, Governance (now the About rows), Membership, State champions, Facebook.

**Expired membership**
- Renew appears only when the status reads expired.
- Where it shows: the desktop bar after My LCA, the drawer's and the sheet's button row, and the footer's brand block. The tablet bar has no Renew.
- An active membership within 30 days of its end gets nothing; the to-do count that would cover it is WS02 step 17, not built.
- Today's header shows an expired member only Profile and Log out.

**Code**
- <scratchpad>/main-wt/src/lib/nav.ts
  - lines 34 to 36: the chrome condition.
  - lines 175 to 183: the account entries.
  - lines 386 to 390: the Admin row.
  - lines 398 to 404: today's role rows.
  - lines 412 to 425: `myLcaRows`.
  - lines 446 to 466: the tabs.
  - lines 545 to 563: the sheet.
- <scratchpad>/main-wt/src/components/layout/headerParts.ts
  - lines 44 to 50: the join slot.
  - lines 57 to 65: the person; `hasChildren: false` is at line 63.
- <scratchpad>/main-wt/src/components/layout/SiteHeader.tsx
  - line 260: the join slot is desktop only.
  - line 268: the tablet form's two sections.
  - lines 308 to 349: the utilities and the Menu button.
- <scratchpad>/main-wt/src/components/layout/MyLcaMenu.tsx lines 42 to 94.
- <scratchpad>/main-wt/src/components/layout/MobileMenu.tsx lines 134 to 139 and 292 to 384.
- <scratchpad>/main-wt/src/components/layout/BottomTabs.tsx lines 72 to 125.
- <scratchpad>/main-wt/src/components/layout/MobileAppBar.tsx lines 80 to 138.
- <scratchpad>/main-wt/src/components/layout/Navbar.tsx
  - line 43: Scanner.
  - line 58: Support.
  - lines 83 to 114: today's account links; Group email is at lines 85 to 108.
  - lines 248 to 263: which header is drawn.
- <scratchpad>/main-wt/src/components/layout/Footer.tsx lines 36, 37 and 84.
- <scratchpad>/main-wt/src/contexts/AuthContext.tsx line 445: board member means a current seat, an LCA admin, or a view-only admin.
- <scratchpad>/main-wt/src/areas/admin/roles.ts
  - lines 57 to 75: the president is `lca_observer`, and the view-only roles.
  - lines 77 to 85: the mailing and governance rights.
  - line 119: the workspace roles.
- <scratchpad>/main-wt/src/App.tsx
  - line 231: /dashboard.
  - line 245: /board/inbox.
  - line 247: /workspace.
  - lines 257 to 258: /admin.
- <scratchpad>/main-wt/src/pages/DashboardPage.tsx
  - line 269: "My Profile".
  - lines 343 to 346: Open My region.
- <scratchpad>/main-wt/src/pages/AdminPage.tsx line 152: "Admin panel".
- <scratchpad>/main-wt/functions/api/donations/checkout.ts line 49: a cancelled donation returns to the home page.

## 2. What the new header and footer name that is not built

Everything unbuilt is left out of the page rather than drawn as a control that does nothing.

**Search**
- The model has the entry (nav.ts line 166, waiting for `siteSearch`).
- No bar draws a Search button: SiteHeader.tsx and MobileAppBar.tsx have none, so there is nothing to press.
- No component outside nav.ts reads `searchOn`, `eventStripOn`, `eventStripLiveOn`, `liveMarkerOn`, or the five early switches.
- App.tsx has no /search route and no catch-all route, so typing /search shows the frame with an empty main.
- `GET /api/search` has been live and public since Tuesday, November 3, 2026 (record line 2515), but no page calls it.

**The My LCA menu**
- Pressing My LCA ▾ opens the short list in section 1. It opens on a click or the keyboard, never on hover.
- Not built yet:
  - the to-do group and the event line (nav.ts lines 410 to 411; MyLcaMenu.tsx lines 13 to 15);
  - Family, which needs children in the sign-in context (headerParts.ts line 63);
  - the Membership card (nav.ts line 177, waiting for `newMembership`; its address /dashboard/you is not a route);
  - the Admin row's count (record line 2745);
  - the tab's to-do count (record line 2998).

**Links that wait on the early switches** (nav.ts)
- Left out while their switch is off:
  - This weekend (line 137) and Calendar (line 138), waiting for `newTournaments`;
  - Results (line 139), waiting for `newNews`;
  - Suggest a club (line 145), waiting for `newClubs`; /clubs/suggest is not a route;
  - Membership card (line 177);
  - Hide event bar (line 188), waiting for `eventStrip`.
- Drawn now, opening today's pages: Board & regions, Bylaws & rules and Minutes open /governance/board, /governance/bylaws and /governance/minutes (lines 151 to 153). They move to /about/... only with `newAbout`.
- State champions opens /champions (line 155) until `newNews`.
- Donate opens the dialog (line 167); /give with `newMembership` has no route yet.
- `myLcaRail` would remove the three role rows (lines 178 to 180) and needs /workspace/lookup (lines 265 to 267).
- The guard in test/unit/nav.test.ts fails any pull request that turns one of the five on while a page it needs has no route (record line 2029).
- The footer filters by the same rule (nav.ts lines 573 to 583).

**The event strip, phone event bar, banner and Live tag:** not built (WS02 steps 12 to 16). The gates exist (nav.ts lines 38 to 60), but nothing draws from them.

## 3. The list before newLook and newNav go on

**The Monday look.** The record at ccf65c3 has no entry for the look on Monday, November 16, 2026. The preview branch it ran on is `preview-switches` at cae2fc3, a commit of 8:56 PM UTC that day, sitting directly on ccf65c3.
- It turns on `newLook`, `themeHeritage` and `newNav`, plus `clubEmailHidden` and `rosterShortNames` (I read this with git show only).
- `mailLists` and `clubKeepers` were off.
- So that look covered the go-live mix, signed out, with the newsletter switch off.

**The condition.** The brief makes "The checks before the switches go on" the condition for `newLook` and `themeHeritage` (REDESIGN_SPEC.md line 3286). None is recorded as done anywhere in the record.

Marks used below:
- **[covered]**: Monday's signed-out look on a computer and a phone covers it.
- **[lead]**: the lead can do it with tools.
- **[K device]** / **[K account]**: needs the own device or account.
- **[K reads]**: a reading only K can do; no look covers it.

All line numbers are in <scratchpad>/main-wt/REDESIGN_STATUS.md.

**A. "The checks before the switches go on (step 32)", line 1920**

1. **AC9 live check** (lines 33 and 1736). K opens a branch deploy in the Cloudflare Pages dashboard, confirms its D1 binding shows lca-db-preview, and writes the result in the follow-up. **[K account]**
   - The config half is already in place: wrangler.toml line 60.
   - Related, before any Donate test on a preview: K checks the Preview secrets hold no live Stripe or Resend key and do hold Stripe test keys (line 1738). **[K account]**

2. **Lab run on a preview** (AC7, lines 31 and 1898). Lighthouse's mobile check on / of a deployed preview with `newLook` on.
   - Record the score, the runs and the largest element beside the local medians of 79 and 78.
   - Record whether the Facebook band showed posts or "Couldn't load posts right now."
   - **[lead]**, against the preview-switches deploy with the pinned Lighthouse 13.5.0. The look does not cover it.

3. **The Georgia run** (lines 1905, 1907 and 1913). Run test/a11y/heritage.spec.ts where Georgia is installed, or with Gelasio (a face built to Georgia's measurements), and record the layout-shift figures. **[lead]** with Gelasio once the machine is free, or **[K device]** on a Mac or Windows computer.

4. **Judgement calls of steps 23 to 32.** Every step has a reading half, **[K reads]** all ten, and a look half:
   - **Step 23** (line 1838). Public pages **[covered]**. The member strip on /membership, the manage page's finished-event panel, the workspace logos, the admin support buttons and the two-step sign-in code **[K account]**.
   - **Step 24** (line 1854). Navy heroes and dots **[covered]**. Audit log and support badges, banner colours and their editor swatches, the check-in toggle, and the scanner's marks **[K account]**.
   - **Step 25** (line 1863). Public gold uses **[covered]**. Every one of the 116 changed lines in 42 files plus the four hand-edited pages **[K reads]**. The lead can remake the review tables with the commands at line 1863.
   - **Step 26** (line 1871). The fixture page `/__fixtures/base` exists only in the test build (App.tsx lines 262 to 264). **[lead]** pictures.
   - **Step 27** (line 1879). A pairings page on the preview **[covered]** if K opened one. The print page **[K device]** or **[lead]** pictures. The live-look crosstable **[lead]**.
   - **Step 28** (line 1888). Header, footer and /about in light, dark and on a phone **[covered]**, now with the new chrome. Forced colours **[K device]** (a Windows contrast theme) or **[lead]** emulation. The LCA tag **[lead]**. The footer logo without a plate, judged by eye: The call.
   - **Step 29** (line 1897): the home page, phone and wide screen, light and dark **[covered]**.
   - **Step 30** (line 1904): a heritage page **[covered]**.
   - **Step 31** (line 1911): the six heritage pages **[covered]**. An admin's forms on them in the base look **[K account]**.
   - **Step 32** (line 1919): /tournaments, an event page with pairings, /clubs and a club page **[covered]**.

5. **A look at each switch on a preview** (line 1000).
   - `newLook`: **[covered]**, except the focus ring (only if K used the keyboard) and printing.
   - `themeHeritage`: **[covered]**, except an admin's forms **[K account]**.
   - `themeScholastic` and `membershipRequirementSwitch`: nothing to see, and both stay off.

**B. WS02 follow-ups addressed to K**

6. **K reads search's words once** (line 2946): `SEARCH_SYNONYMS` and `REGION_ALIASES` (nav.ts lines 625 to 650). **[K reads]**. Not needed for this go-live, since search stays off.

7. **K looks at what newLook alone brings** (lines 2961 and 2957).
   - The browser bar colour after picking Light or Dark, on a phone: **[K device]**. Covered only if K picked a look on the phone on Monday.
   - The navy ring on the gold banners: needs a gold announcement on the preview, or viewing as another person. **[K account]**

8. **K looks at today's chrome under newLook** (line 2965). This applies only if `newLook` goes on before `newNav`. If all three switches go on together, today's header and footer are never drawn under the new look, so the item falls away. Monday's preview did not cover it. The older branch `preview-new-look` (676b987, Thursday, October 22, 2026) had that state, but it predates WS02.

9. **K looks at the new header** (lines 2975 and 2264).
   - Widths 1024, 1280 and 1440, squeezed and not; the About menu by mouse and keyboard; dark mode: **[covered]** signed out, if done.
   - Signed in, and with an expired membership: **[K account]**. On a preview, a first sign-in makes a plain member in the preview database (functions/utils/admin/members.ts lines 41 to 47) and copies that role into the account's sign-in metadata (lines 54 to 61). So role menus need those roles set in the preview database.
   - Donate's hand-off to Stripe: **[K account]**, with test keys on the preview.
   - "Today's header below 1024" no longer applies.

10. **K looks at the tablet header, the app bar and the sheet** (line 2985).
    - Signed out on the phone: **[covered]**.
    - Tablet widths: a computer window between 768 and 1023 pixels can stand in.
    - Touch and keyboard on a real tablet and phone: **[K device]**.
    - Signed in, and Log out below 768 pixels: **[K account]**.

11. **K looks at the tab bar on a phone** (line 3002): the safe areas on a phone with a notch, the dock hiding while typing, the phone on its side and at high zoom, the Stripe hand-off, Log in from the tab, and a tap on another tab beside the open sheet. **[K device]**. Monday covered only the plain signed-out tabs and sheet.

12. **K looks at the new footer** (lines 3011 and 2492).
    - Its widths, folds, the logo without a plate, the brand block's words, the build date, the theme switch, Donate's dialog, the contact links, Club map, and dark mode: **[covered]** signed out, if done.
    - Larger and smaller default fonts: **[lead]**; the spec already reads three font sizes.
    - The failure notice coming into view: **[lead]**, by failing a file in the test browser.
    - Donate's row while a member loads: **[K account]**.
    - The dock against the admin's members export panel and seats menu on a phone: **[K account]** on **[K device]**.
    - The judgement calls of WS02 steps 6 to 8: **[K reads]**.

**Also open, not "K looks" items**
- the go-ahead on Support (line 2953) and on the site's description in index.html (line 2941).
- The recorded default that `newNav`, `siteSearch` and `eventStrip` stay off until checkpoint I has merged and K has looked (lines 2555 and 2939). Checkpoint I is WS02 steps 17 to 19, which are not built (line 1929).
- Smaller K calls are open at lines 1857, 1881, 1889 and 1890.

**Bottom line for part 3**
- The Monday look covers most "look" halves for signed-out pages.
- The lead can do the lab run, the Georgia run with Gelasio, pictures of the fixture pages, forced colours, the font sizes, the step 25 tables, and pictures of every role's menus. The test build already draws twelve made-up people (test/a11y/signedIn.ts with test/unit/fixtures/navPersonas.ts).
- K alone can do AC9 and the preview secrets, the real-phone and tablet checks, real-account checks for each role and an expired member, the Stripe hand-off, and every reading.

## 4. Admin and workspace pages under the new look

**No admin or workspace page was rebuilt with the design system.** Steps 23 and 24's colour scripts reached every page, admin screens included (record line 577, and line 597 onward, which lists the manage page's tab bar and the admin support screen). So under `newLook` they follow dark mode and take the new ring, but keep today's layout and components inside the new header and footer.

**Pages that keep today's look inside the new frame:**
- /admin and every section of it, /admin/clubs/:id, /admin/tournaments/:id;
- /workspace, /dashboard, /board/inbox, /account/security, /manage/club;
- with `clubKeepers` on, /my/club/:slug and /workspace/region.

**The only design-system parts on the signed-in side:**
- the gold button in FeeNotice, on the manage page and in the wizard (src/areas/admin/components/FeeNotice.tsx line 134);
- ScrollPanel in the club editor (src/areas/clubs/components/ClubEditor.tsx line 84);
- the gold button on the two email-link pages (src/pages/EmailPreferencesPage.tsx line 140, src/pages/EmailUnsubscribePage.tsx line 80).

**What the record names as not yet right under the new look** (line numbers in REDESIGN_STATUS.md)
- Selected-state fills that are nearly invisible in dark mode (1.17:1 on the card): the setup wizard and manage page, the admin's members and support screens, Group email's three menus, the results entry's round tabs, the board inbox, and the US Chess ID search on /dashboard and /register (line 1842).
- Category colours drawn in a status's colour, so blue and purple both show as the partner navy: the audit log and the support badges (line 1860).
- The US Chess report total on the manage page still reads 2.5, not 2½ (line 1880).
- Header cells with no scope on the admin lists and manage tables (line 1885).
- A second main landmark on /admin (src/pages/AdminPage.tsx line 212; record line 1896).
- On phones, the dock covers the end of the members export panel, and a tap on a tab while the seats menu is open follows the tab (line 2382).
- The minutes page's unnamed edit and delete buttons for admins, the LCA Observer or an LCA Officer (line 25). These are critical and serious accessibility findings, there with every switch off too.
- Signed-in pages are not in the accessibility matrix (lines 1923 and 2945).
- The email preview draws the 2.4 MB logo (line 1890).

## 5. What stays off, and what a visitor would notice half-done

**Off after the change:** the other 42 switches, including `siteSearch`, `eventStrip`, `eventStripLive`, `liveMarker` and the five early switches, and all the page rebuilds (`newHome`, `newTournaments`, `newEventPage`, `newDashboard` and the rest). `mailLists` is off at ccf65c3.

**What a visitor would notice half-done:**
- No Search anywhere, though the decided header has one.
- New menus over today's pages, which keep their own layouts; only colours, dark mode and formats change.
- The About rows open today's governance pages, which keep their own side column (GovLayout.tsx lines 87 to 94), so two navigations show at once.
- "My LCA" opens "My Profile".
- No Family row for parents.
- No renewal prompt until a membership has expired.
- Selected filters and tabs hard to see in dark mode on /tournaments, the bye rounds, the club region pills and /champions (line 1842).
- /about still prints the old initials of US Chess (src/pages/AboutPage.tsx lines 27, 36, 40, 44 and 45) and dashes (lines 31, 38 and 50), now on a heritage page.
- Post dates and the home page's partner dates without a weekday (lines 1851 and 1760); the home page's own status dot says "Coming soon" for a closed registration (line 1873).
- The Champions toggles are not FilterChips (line 1915).
- The Appearance buttons are 32 pixels on phones (line 2459).
- A phone on its side gets the tablet header, 64 of 390 pixels (line 2394).
- A short heritage page shifts by 0.3188 when its data fails (line 2960).

## Risks for a go-live, most serious first

1. **The media manager loses Group email.**
   - The lead's task list says the menus go live after the newsletter (task 47, decision 69, not in this tree), so `mailLists` will be on.
   - A media manager whose role Admin does not let in is then left with no link at all.
   - The record's premise that this cannot happen (line 5634) breaks. Add the row before `newNav`, or keep `newNav` off.
   - No browser test build turns on `mailLists` or `clubKeepers` (test/a11y/global-setup.ts lines 76 to 77), so the tests will not catch it.

2. **Recorded conditions are unmet or not waived on record.**
   - None of the step 32 checks is done (line 1920), though the brief makes them the condition (REDESIGN_SPEC.md line 3286).
   - The recorded default holds `newNav` until checkpoint I (line 2555), which is unbuilt.
   - WS02 step 18's sweep is unbuilt.
   - the go-ahead belongs in the record before the switches go on.

3. **Donate goes live for the first time.**
   - No page drew the dialog before (line 2841).
   - With the chrome on, every visitor sees it, backed by live Stripe.
   - It was proved only in integration tests and against preview keys. A small real donation after go-live, then a check that the payment row turns completed (functions/api/stripe/webhook.ts lines 57 to 64), would close this.

4. **Signed-in states have never been seen on a deploy.** They were proved only with planted sessions and in jsdom. On a preview, roles come from the preview database (members.ts lines 41 to 61).

5. **The switch-on change must move many tests.**
   - test/unit/features.test.ts lines 21 to 39.
   - test/a11y/builds.spec.ts lines 54 to 60.
   - test/a11y/baseline.json, which is today's site with every switch off.
   - The 25 unit tests in 8 files, and `themeHeritage`'s three (line 1000; line 2951).
   - A hurried rewrite can empty these checks of meaning.

6. **The real-phone checks** (line 3002) are not covered by a signed-out look.

7. **Stale tabs.** The once-only reload lasts a tab's life (line 3024). A long-open tab that already reloaded once will show the error screen after the deploy until the visitor presses Refresh.

8. **Scanner and Support leave the desktop header**, and K's Support answer is open (line 2953).

9. **Half-done look items in dark mode and on About** (section 5).

10. **Admin screens on phones under the dock** (line 2382).

11. **Unmeasured on a deploy:** the lab score, the Georgia shift, and the home page's shift of 0.145 to 0.164 (line 3001).

12. **A code change is planned after the approved preview.** From the lead's task list, not the tree: Donate into the About menu at every width, the seal with one ring, and the Champions changes. What goes live would then differ from what K approved, so it needs its own look.

## What I could not find

- Decisions 66 and 69 are not in this tree.
- There is no record entry for Monday's look.
- I could not tell whether the preview holds Stripe test keys, a Facebook token, or accounts with each role; checking needs access outside this copy.