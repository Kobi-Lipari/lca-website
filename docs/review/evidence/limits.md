# Limits: what could not be seen or measured, and why

## Not seen
- **Admin and signed in screens.** No sign in was available. Account, family, My LCA, My registrations, workspace, region, board inbox, club keeper, newsletter, mail, payments, household orders and the rest of `/admin/*` were not seen on the live site. The pages `/dashboard`, `/renew` and the like redirect a signed out visitor to Log in.
- **Admin screens seen only as fixtures** (`screens-admin-fixtures/`, drawn by the `/__fixtures/<name>` pages from a local build, with made up data): base, heritage, scholastic, live, scanner, admin-home, admin-queue, admin-sponsors, admin-sponsors-page, admin-site-photos, admin-site-settings (two states), admin-mail-archive (four states), series-admin, result-reports, self-serve, household checkout, order and review, console, console-closeout, setup, publish-round, console-offline, home-bands, home-doors, home-news, home-news-empty, home-top (quiet and sponsors), home-events-weekend, become-sponsor. Three of them could not load their data and show an error line instead of the screen: admin-sponsors-page, admin-site-photos and console-offline ("Fixture not found"). Admin screens that have no fixture (for example the tournament admin, club admin, member lists, email composer, payments) were not seen at all.
- **The fixture build draws a different header and footer from the live site.** It was built with the switch set that the repo's accessibility tests use, so it shows the rook mark footer and a "More" menu. Fixture screens show the admin content correctly but not the live chrome.
- **An event page with real data.** The live site lists only clearinghouse events and `/api/tournaments` returns no tournaments, so every `/tournaments/<id>` answers "Tournament not found". The on-site event page, registration pages, pairings, standings, results and print pages were not seen. `/results` and `/give` are switched off on the live site and answer "Page not found".
- **A Give page.** There is none at the live address. Giving is the Donate dialog (seen). The final "Give $25" button was not pressed.
- **Join steps 2 and 3, payment, create account and log in submitted**, form submissions of any kind. No data was sent to the site. Forms were only submitted empty to show their error states, and those submissions were stopped by the page's own checks.
- **News pictures.** The News cards show no pictures. It cannot be told from this run whether the posts have none or whether this container cannot reach Facebook's picture servers.
- **Pages not captured at all:** reset password, email preference pages, club confirm and reply pages, membership success, donation thanks, scanner kit and game pages, the print pages, the glossary anchors.
- **Loading states.** Not forced (the data answers quickly). One loading pattern per page was not compared.
- **Hover** was captured at 1280 only. Focus was captured at 1280 and 390. Tablet (820) has full page pictures and measures but no state pictures.

## Not measured, or measured with a caveat
- **Contrast of text on photographs, gradients and overlapping boxes** cannot be rated by the method used (axe color-contrast). Those texts are counted as "Unrated texts" in `measurements.md` and are in no ratio. The Home hero headline, the hero card, the hero strip and some chips sit on the photo. 26 such texts on Home at 390; 13 on Home at 1280.
- **Contrast ratios** are lowest values found per page, not a pass or fail verdict. Hover, focus and disabled colors were not measured.
- **Tap targets** are the visible size of the control's box. The padding that browsers add around a touch are not counted. Inline links inside sentences are detected by a rule of thumb.
- **Lighthouse:** one run per page, from a cloud container with headless Chromium, mobile form factor with Lighthouse's simulated slow 4G and 4x CPU slowdown. Not a real phone. Scores move by a few points between runs. The "Give" row measures the "Page not found" page because no Give page exists.
- **Layout shift on club pages and the Board page** (numbers in the December 12 review) was not re-measured.
- **Pages that never reach "network idle"** (Contact, Contact for a club, Suggest a club; probably the spam check widget, which draws a "Verifying" box here) were captured after the load event plus about a second. The widget's box in those pictures may differ from what a visitor sees.
- **Date and time.** The site draws "this weekend", "in 4 weeks" and the calendar relative to the day of capture (2026-12-18).
- **Date of the code.** Component and token facts are from `main` at commit `600da367` (2026-12-17 evening, Central time). The live build's own switch values were not read. In every place compared the live pages matched what the code at those switch values draws.
- **Rendered token counts** (`tokens-rendered.md`) count elements on the public pages captured, not code. Values used by a hidden state (an open menu, a dialog) are not in them.
- **Comparison sites** were not loaded (see `comparison-sites.md`).
- **Old screenshots** (100 files on `origin/claude/review-final-shots`, 37 MB) were not copied. They are on that branch.

## Pictures
- Full page pictures are WebP at quality 60. Small type may look softer than on the site. A page taller than 12000 pixels would be split into parts (`-p1`, `-p2`); none was.
- Fixed headers and bars appear once at the top of a full page picture. Pictures were taken after scrolling the page once so that lazy pictures had loaded.
- Pictures of the Board, Champions, Contact, News, Clubs and club pages show names, photos and organizer names that are already public on those pages. No name, personal address or phone number was written into any text file in this folder. The shared webmail address of the association is shown in pictures of the footer and Contact page and is not written in text.
- The animation and transition styles were turned off before the pictures so that nothing is caught mid change. Carets were hidden.
