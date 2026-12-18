# Measurements

Taken 2026-12-18 05:15 UTC (start of the run; the whole run took about 40 minutes) against https://www.louisianachess.org with Playwright (Chromium) at 1280, 820 and 390 pixels wide, in light and dark. Raw data: `measure/m-<width>-<mode>.json` (one entry per page, with the worst items named).

## How each number was taken

- **Contrast** comes from axe-core's color-contrast rule (version in the repo), run on the rendered page. It gives a ratio for each text that sits on a flat color. "Lowest body" is the lowest ratio among texts inside paragraphs, list items, table cells and similar; "lowest heading" is the lowest among h1 to h6; "lowest of all" includes links, buttons and navigation. Text on photographs, gradients or overlapping boxes cannot be rated by axe. Those texts are counted in "Unrated texts" and are not in any ratio (the home hero headline and the hero card are in this group). A "-" means no rated text of that kind. A WCAG AA pass is 4.5 for normal text and 3 for large text; the tables list the lowest ratio found, not a verdict. The "Axe failures" column counts rated texts that axe marked as failing.
- **Smallest tap target**: width and height of the visible links, buttons, fields, tabs and other focusable controls. The table shows the control with the smallest short side among those that are not inline links inside a sentence. "Targets under 24" and "under 44" count the same set. A skip link that is a 1 by 1 pixel box until focused is left out. Inline link detection is a rule of thumb (a link whose parent holds more than 8 other characters of text), so a few small links in footers and forms are in the count.
- **Sideways scroll**: whether the page is wider than the window (`scrollWidth` greater than the window width plus 1).
- **Page height**: `document.documentElement.scrollHeight` after the page loaded and was scrolled once top to bottom.
- Pages that never reach "network idle" (Contact, Contact (club), Suggest a club) were measured after the load event plus 1.2 seconds.
- The browser ran with the page's content security policy bypassed so the measuring script could run. The site's policy is report only.

## Lighthouse

Lighthouse 13.5.0, mobile form factor, simulated slow 4G and 4x CPU slowdown (Lighthouse default "simulated" throttling), headless Chromium, one run per page, run from a cloud container. Scores move a few points from run to run.

| Page | Address | Performance | Accessibility | Best practices | SEO | FCP | LCP | TBT | CLS | Speed Index |
|---|---|---|---|---|---|---|---|---|---|---|
| Home | / | 89 | 100 | 96 | 100 | 2.5 s | 3.2 s | 120 ms | 0.002 | 2.5 s |
| Tournaments | /tournaments | 86 | 100 | 96 | 100 | 2.4 s | 3.7 s | 60 ms | 0.001 | 2.4 s |
| Clubs | /clubs | 88 | 100 | 96 | 100 | 2.1 s | 3.6 s | 80 ms | 0 | 2.4 s |
| Membership | /membership | 86 | 100 | 96 | 100 | 2.4 s | 3.6 s | 100 ms | 0 | 2.4 s |
| Join (pick a membership) | /join | 89 | 100 | 96 | 100 | 2.2 s | 3.3 s | 90 ms | 0 | 2.2 s |
| /give (answers "Page not found"; see note) | /give | 90 | 100 | 96 | 100 | 2.1 s | 3.3 s | 80 ms | 0 | 2.2 s |

Note on "Give": the site has no Give page at the live address. `/give` draws the "Page not found" page. Giving is a dialog opened from the footer Donate button, the About menu on Home and the phone Menu sheet. The row above measures the not found page, so it says nothing about giving. Audits scoring under 0.9 are listed per page in `measure/lighthouse.json`.

## Summary of the lowest values (from the tables below)

- Pages with sideways scroll: 0 of 210 page and size and mode combinations.
- Lowest contrast ratios of all rated texts (page, width, mode, ratio): membership 390 dark 4.68; membership 820 dark 4.68; membership 1280 dark 4.68; home 390 light 4.82; home 820 light 4.82; home 1280 light 4.82; membership 390 light 5.24; membership 820 light 5.24.
- Axe color-contrast failures: 0 page combinations have at least one.
- Pages that have at least one non-inline control under 24 px on the short side: club-page 1280, club-page 390, club-page 820, club-page-2 1280, club-page-2 390, club-page-2 820, clubs 1280, clubs 820, contact 1280, contact 390, contact 820, contact-club 1280, contact-club 390, contact-club 820, join 1280, join 390, join 820, scholastic 1280, scholastic 390, scholastic 820.

## Tables

Each row is one page at one width in one mode. Page names match `screens/<page>-<width>-<mode>.webp`.


### Width 390

| Page | Mode | Height px | Sideways scroll | Lowest body | Lowest heading | Lowest of all | Axe failures | Unrated texts | Smallest tap target (not inline) | Targets under 24 | Targets under 44 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| home | light | 4319 | no | 4.82 | 13.94 | 4.82 | 0 | 26 | 292x36 (Search tournaments and) | 0 | 1 |
| home | dark | 4350 | no | 6.47 | 11.36 | 6.47 | 0 | 26 | 292x36 (Search tournaments and) | 0 | 1 |
| tournaments | light | 2432 | no | 5.78 | 14.66 | 5.57 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| tournaments | dark | 2450 | no | 6.84 | 12.20 | 6.47 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| tournaments-map | light | 2890 | no | 5.93 | 5.93 | 5.57 | 0 | 14 | 44x44 (Search) | 0 | 0 |
| tournaments-map | dark | 2909 | no | 7.04 | 7.04 | 6.51 | 0 | 15 | 44x44 (Search) | 0 | 0 |
| tournaments-weekend | light | 1935 | no | 5.93 | 14.66 | 5.57 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| tournaments-weekend | dark | 1953 | no | 7.04 | 12.20 | 6.51 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| tournament-event | light | 964 | no | 9.97 | 14.81 | 6.51 | 0 | 0 | 181.9x32 (Back to tournaments) | 0 | 1 |
| tournament-event | dark | 971 | no | 9.97 | 13.82 | 6.51 | 0 | 0 | 183.9x32 (Back to tournaments) | 0 | 1 |
| clubs | light | 1926 | no | 5.93 | 14.81 | 5.93 | 0 | 1 | 24x24 (Help: City, ZIP or clu) | 0 | 1 |
| clubs | dark | 1931 | no | 7.87 | 12.37 | 6.51 | 0 | 1 | 24x24 (Help: City, ZIP or clu) | 0 | 1 |
| club-page | light | 3574 | no | 5.58 | 13.94 | 5.58 | 0 | 2 | 28.1x11 (Terms (opens in new ta) | 2 | 6 |
| club-page | dark | 3587 | no | 6.47 | 11.36 | 6.47 | 0 | 2 | 28.1x11 (Terms (opens in new ta) | 2 | 6 |
| club-page-2 | light | 3246 | no | 6.27 | 14.81 | 6.27 | 0 | 1 | 28.1x11 (Terms (opens in new ta) | 2 | 6 |
| club-page-2 | dark | 3257 | no | 9.20 | 13.82 | 6.51 | 0 | 1 | 28.1x11 (Terms (opens in new ta) | 2 | 6 |
| clubs-suggest | light | 1681 | no | 9.97 | 14.81 | 6.38 | 0 | 0 | 24x24 (Help: Suggest a club o) | 0 | 1 |
| clubs-suggest | dark | 1690 | no | 9.97 | 14.81 | 6.51 | 0 | 0 | 24x24 (Help: Suggest a club o) | 0 | 1 |
| scholastic | light | 3873 | no | 5.93 | 5.93 | 5.93 | 0 | 0 | 120x18 (See memberships) | 2 | 2 |
| scholastic | dark | 3930 | no | 7.04 | 7.04 | 6.51 | 0 | 0 | 120x18 (See memberships) | 2 | 2 |
| news | light | 1968 | no | 6.27 | 5.93 | 5.93 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| news | dark | 1991 | no | 9.20 | 7.87 | 6.51 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| news-post | light | 1343 | no | 7.95 | 14.81 | 6.51 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| news-post | dark | 1351 | no | 7.95 | 14.81 | 6.51 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| membership | light | 3518 | no | 5.24 | 13.08 | 5.24 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| membership | dark | 3543 | no | 4.68 | 8.23 | 4.68 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| join | light | 1304 | no | 5.93 | 14.81 | 5.93 | 0 | 0 | 20x20 () | 4 | 4 |
| join | dark | 1339 | no | 7.04 | 13.82 | 6.51 | 0 | 0 | 20x20 () | 4 | 4 |
| join-adult | light | 1276 | no | 5.93 | 14.81 | 5.93 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| join-adult | dark | 1283 | no | 7.87 | 13.82 | 6.51 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| about | light | 2163 | no | 5.93 | 14.81 | 5.93 | 0 | 0 | 91.7x38 (Join LCA) | 0 | 2 |
| about | dark | 2172 | no | 7.87 | 13.82 | 6.51 | 0 | 0 | 91.7x40 (Join LCA) | 0 | 2 |
| board | light | 3683 | no | 5.93 | 14.81 | 5.93 | 0 | 4 | 44x44 (Search) | 0 | 0 |
| board | dark | 3732 | no | 7.87 | 13.82 | 6.51 | 0 | 4 | 44x44 (Search) | 0 | 0 |
| bylaws | light | 9823 | no | 5.93 | 14.81 | 5.93 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| bylaws | dark | 9900 | no | 7.04 | 12.37 | 6.51 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| minutes | light | 3282 | no | 6.27 | 14.81 | 5.93 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| minutes | dark | 3325 | no | 7.95 | 12.37 | 6.51 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| meeting | light | 1728 | no | 6.27 | 14.81 | 5.93 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| meeting | dark | 1735 | no | 7.95 | 12.37 | 6.51 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| champions | light | 8067 | no | 5.93 | 14.81 | 5.93 | 0 | 1 | 44x44 (Search) | 0 | 0 |
| champions | dark | 8137 | no | 7.87 | 13.82 | 6.51 | 0 | 1 | 44x44 (Search) | 0 | 0 |
| contact | light | 2021 | no | 5.93 | 14.81 | 5.93 | 0 | 0 | 178.8x18 (footer email link) | 1 | 2 |
| contact | dark | 2030 | no | 7.87 | 13.82 | 6.51 | 0 | 0 | 178.8x18 (footer email link) | 1 | 2 |
| contact-club | light | 2021 | no | 5.93 | 14.81 | 5.93 | 0 | 0 | 178.8x18 (footer email link) | 1 | 2 |
| contact-club | dark | 2030 | no | 7.87 | 13.82 | 6.51 | 0 | 0 | 178.8x18 (footer email link) | 1 | 2 |
| support | light | 1846 | no | 5.93 | 14.81 | 5.93 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| support | dark | 1863 | no | 7.04 | 12.37 | 6.51 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| glossary | light | 2828 | no | 5.93 | 14.81 | 5.93 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| glossary | dark | 2847 | no | 7.87 | 14.81 | 6.51 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| search | light | 1357 | no | 5.93 | 14.81 | 5.93 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| search | dark | 1364 | no | 7.87 | 13.82 | 6.51 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| search-results | light | 1480 | no | 5.93 | 5.93 | 5.93 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| search-results | dark | 1498 | no | 7.87 | 7.87 | 6.51 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| sponsor | light | 4316 | no | 5.93 | 14.81 | 5.93 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| sponsor | dark | 4347 | no | 7.04 | 12.37 | 6.51 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| login | light | 1475 | no | 5.93 | 14.81 | 5.93 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| login | dark | 1484 | no | 7.04 | 14.81 | 6.51 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| register | light | 1937 | no | 5.93 | 14.81 | 5.93 | 0 | 0 | 142x40 () | 0 | 2 |
| register | dark | 1948 | no | 7.04 | 14.81 | 6.51 | 0 | 0 | 141x40 () | 0 | 2 |
| forgot-password | light | 1288 | no | 5.93 | 14.81 | 5.93 | 0 | 0 | 292x32 (Send reset link) | 0 | 2 |
| forgot-password | dark | 1297 | no | 7.04 | 14.81 | 6.51 | 0 | 0 | 290x32 (Send reset link) | 0 | 2 |
| scanner | light | 1738 | no | 5.93 | 14.81 | 5.93 | 0 | 0 | 115.3x32 (Log in to scan) | 0 | 2 |
| scanner | dark | 1749 | no | 7.04 | 12.37 | 6.51 | 0 | 0 | 117.3x32 (Log in to scan) | 0 | 2 |
| run-a-tournament | light | 2118 | no | 5.93 | 13.94 | 5.93 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| run-a-tournament | dark | 2127 | no | 7.87 | 11.36 | 6.51 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| notfound | light | 1119 | no | 9.97 | 14.81 | 6.51 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| notfound | dark | 1126 | no | 9.97 | 14.81 | 6.51 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| give-address | light | 1119 | no | 9.97 | 14.81 | 6.51 | 0 | 0 | 44x44 (Search) | 0 | 0 |
| give-address | dark | 1126 | no | 9.97 | 14.81 | 6.51 | 0 | 0 | 44x44 (Search) | 0 | 0 |

### Width 1280

| Page | Mode | Height px | Sideways scroll | Lowest body | Lowest heading | Lowest of all | Axe failures | Unrated texts | Smallest tap target (not inline) | Targets under 24 | Targets under 44 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| home | light | 2819 | no | 4.82 | 6.51 | 4.82 | 0 | 37 | 85.8x34 (Tournaments) | 0 | 25 |
| home | dark | 2846 | no | 6.47 | 6.51 | 6.47 | 0 | 37 | 85.8x34 (Tournaments) | 0 | 25 |
| tournaments | light | 1556 | no | 5.78 | 6.51 | 5.57 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| tournaments | dark | 1564 | no | 6.84 | 6.51 | 6.47 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| tournaments-map | light | 1553 | no | 5.93 | 5.93 | 5.57 | 0 | 27 | 85.8x34 (Tournaments) | 0 | 25 |
| tournaments-map | dark | 1558 | no | 7.04 | 6.51 | 6.51 | 0 | 26 | 85.8x34 (Tournaments) | 0 | 25 |
| tournaments-weekend | light | 1249 | no | 5.93 | 6.51 | 5.57 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| tournaments-weekend | dark | 1259 | no | 7.04 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| tournament-event | light | 900 | no | 6.27 | 6.51 | 6.27 | 0 | 0 | 181.9x32 (Back to tournaments) | 0 | 25 |
| tournament-event | dark | 900 | no | 9.20 | 6.51 | 6.51 | 0 | 0 | 183.9x32 (Back to tournaments) | 0 | 25 |
| clubs | light | 3598 | no | 5.93 | 6.51 | 5.93 | 0 | 10 | 28.1x11 (Terms (opens in new ta) | 3 | 33 |
| clubs | dark | 3652 | no | 7.87 | 6.51 | 6.51 | 0 | 10 | 28.1x11 (Terms (opens in new ta) | 3 | 33 |
| club-page | light | 2614 | no | 5.58 | 6.51 | 5.58 | 0 | 2 | 14.4x9 (Keyboard shortcuts) | 3 | 33 |
| club-page | dark | 2620 | no | 6.47 | 6.51 | 6.47 | 0 | 2 | 14.4x9 (Keyboard shortcuts) | 3 | 33 |
| club-page-2 | light | 2596 | no | 6.27 | 6.51 | 6.27 | 0 | 0 | 14.4x9 (Keyboard shortcuts) | 3 | 33 |
| club-page-2 | dark | 2602 | no | 9.20 | 6.51 | 6.51 | 0 | 0 | 14.4x9 (Keyboard shortcuts) | 3 | 33 |
| clubs-suggest | light | 1480 | no | 6.27 | 6.51 | 6.27 | 0 | 0 | 24x24 (Help: Suggest a club o) | 0 | 27 |
| clubs-suggest | dark | 1484 | no | 9.20 | 6.51 | 6.51 | 0 | 0 | 24x24 (Help: Suggest a club o) | 0 | 27 |
| scholastic | light | 2156 | no | 5.93 | 5.93 | 5.93 | 0 | 0 | 120x18 (See memberships) | 2 | 27 |
| scholastic | dark | 2178 | no | 7.04 | 6.51 | 6.51 | 0 | 0 | 120x18 (See memberships) | 2 | 27 |
| news | light | 1434 | no | 6.27 | 5.93 | 5.93 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| news | dark | 1444 | no | 9.20 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| news-post | light | 980 | no | 6.27 | 6.51 | 6.27 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 26 |
| news-post | dark | 983 | no | 7.95 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 26 |
| membership | light | 1946 | no | 5.24 | 6.51 | 5.24 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| membership | dark | 1976 | no | 4.68 | 6.51 | 4.68 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| join | light | 1071 | no | 5.93 | 6.51 | 5.93 | 0 | 0 | 20x20 () | 4 | 28 |
| join | dark | 1081 | no | 7.04 | 6.51 | 6.51 | 0 | 0 | 20x20 () | 4 | 28 |
| join-adult | light | 1019 | no | 5.93 | 6.51 | 5.93 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 24 |
| join-adult | dark | 1021 | no | 7.87 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 24 |
| about | light | 1510 | no | 5.93 | 6.51 | 5.93 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 27 |
| about | dark | 1514 | no | 7.87 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 27 |
| board | light | 2417 | no | 5.93 | 6.51 | 5.93 | 0 | 4 | 85.8x34 (Tournaments) | 0 | 25 |
| board | dark | 2433 | no | 7.87 | 6.51 | 6.51 | 0 | 4 | 85.8x34 (Tournaments) | 0 | 25 |
| bylaws | light | 5473 | no | 5.93 | 6.51 | 5.93 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| bylaws | dark | 5497 | no | 7.04 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| minutes | light | 2945 | no | 6.27 | 6.51 | 5.93 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| minutes | dark | 2983 | no | 7.95 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| meeting | light | 1411 | no | 6.27 | 6.51 | 5.93 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| meeting | dark | 1413 | no | 7.95 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| champions | light | 7214 | no | 5.93 | 6.51 | 5.93 | 0 | 1 | 85.8x34 (Tournaments) | 0 | 25 |
| champions | dark | 7279 | no | 7.87 | 6.51 | 6.51 | 0 | 1 | 85.8x34 (Tournaments) | 0 | 25 |
| contact | light | 1366 | no | 5.93 | 6.51 | 5.93 | 0 | 0 | 178.8x18 (footer email link) | 2 | 27 |
| contact | dark | 1370 | no | 7.87 | 6.51 | 6.51 | 0 | 0 | 178.8x18 (footer email link) | 2 | 27 |
| contact-club | light | 1366 | no | 5.93 | 6.51 | 5.93 | 0 | 0 | 178.8x18 (footer email link) | 2 | 27 |
| contact-club | dark | 1370 | no | 7.87 | 6.51 | 6.51 | 0 | 0 | 178.8x18 (footer email link) | 2 | 27 |
| support | light | 1396 | no | 5.93 | 6.51 | 5.93 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| support | dark | 1408 | no | 7.04 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| glossary | light | 2076 | no | 5.93 | 6.51 | 5.93 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| glossary | dark | 2090 | no | 7.87 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| search | light | 998 | no | 5.93 | 6.51 | 5.93 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| search | dark | 1000 | no | 7.87 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| search-results | light | 1191 | no | 5.93 | 5.93 | 5.93 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| search-results | dark | 1202 | no | 7.87 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| sponsor | light | 2649 | no | 5.93 | 6.51 | 5.93 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| sponsor | dark | 2665 | no | 7.04 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| login | light | 1182 | no | 5.93 | 6.51 | 5.93 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 24 |
| login | dark | 1186 | no | 7.04 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 24 |
| register | light | 1580 | no | 5.93 | 6.51 | 5.93 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 26 |
| register | dark | 1586 | no | 7.04 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 26 |
| forgot-password | light | 1019 | no | 5.93 | 6.51 | 5.93 | 0 | 0 | 398x32 (Send reset link) | 0 | 26 |
| forgot-password | dark | 1023 | no | 7.04 | 6.51 | 6.51 | 0 | 0 | 396x32 (Send reset link) | 0 | 26 |
| scanner | light | 1147 | no | 5.93 | 6.51 | 5.93 | 0 | 0 | 115.3x32 (Log in to scan) | 0 | 27 |
| scanner | dark | 1151 | no | 7.04 | 6.51 | 6.51 | 0 | 0 | 117.3x32 (Log in to scan) | 0 | 27 |
| run-a-tournament | light | 1644 | no | 5.93 | 6.51 | 5.93 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| run-a-tournament | dark | 1648 | no | 7.87 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| notfound | light | 926 | no | 6.27 | 6.51 | 6.27 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 24 |
| notfound | dark | 928 | no | 9.20 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 24 |
| give-address | light | 926 | no | 6.27 | 6.51 | 6.27 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 24 |
| give-address | dark | 928 | no | 9.20 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 24 |

### Width 820

| Page | Mode | Height px | Sideways scroll | Lowest body | Lowest heading | Lowest of all | Axe failures | Unrated texts | Smallest tap target (not inline) | Targets under 24 | Targets under 44 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| home | light | 3935 | no | 4.82 | 6.51 | 4.82 | 0 | 35 | 85.8x34 (Tournaments) | 0 | 25 |
| home | dark | 3966 | no | 6.47 | 6.51 | 6.47 | 0 | 35 | 85.8x34 (Tournaments) | 0 | 25 |
| tournaments | light | 2199 | no | 5.78 | 6.51 | 5.57 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| tournaments | dark | 2209 | no | 6.84 | 6.51 | 6.47 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| tournaments-map | light | 2809 | no | 5.93 | 5.93 | 5.93 | 0 | 26 | 85.8x34 (Tournaments) | 0 | 25 |
| tournaments-map | dark | 2823 | no | 7.04 | 6.51 | 6.51 | 0 | 17 | 85.8x34 (Tournaments) | 0 | 25 |
| tournaments-weekend | light | 1967 | no | 5.93 | 6.51 | 5.57 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| tournaments-weekend | dark | 1977 | no | 7.04 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| tournament-event | light | 1221 | no | 9.97 | 6.51 | 6.51 | 0 | 0 | 181.9x32 (Back to tournaments) | 0 | 25 |
| tournament-event | dark | 1223 | no | 9.97 | 6.51 | 6.51 | 0 | 0 | 183.9x32 (Back to tournaments) | 0 | 25 |
| clubs | light | 2371 | no | 6.27 | 6.51 | 5.93 | 0 | 16 | 28.1x11 (Terms (opens in new ta) | 3 | 33 |
| clubs | dark | 2372 | no | 9.20 | 6.51 | 6.51 | 0 | 16 | 28.1x11 (Terms (opens in new ta) | 3 | 33 |
| club-page | light | 3166 | no | 5.58 | 6.51 | 5.58 | 0 | 2 | 14.4x9 (Keyboard shortcuts) | 3 | 33 |
| club-page | dark | 3172 | no | 6.47 | 6.51 | 6.47 | 0 | 2 | 14.4x9 (Keyboard shortcuts) | 3 | 33 |
| club-page-2 | light | 3102 | no | 6.27 | 6.51 | 6.27 | 0 | 1 | 14.4x9 (Keyboard shortcuts) | 3 | 33 |
| club-page-2 | dark | 3108 | no | 9.20 | 6.51 | 6.51 | 0 | 1 | 14.4x9 (Keyboard shortcuts) | 3 | 33 |
| clubs-suggest | light | 1986 | no | 9.97 | 6.51 | 6.38 | 0 | 0 | 24x24 (Help: Suggest a club o) | 0 | 27 |
| clubs-suggest | dark | 1990 | no | 9.97 | 6.51 | 6.51 | 0 | 0 | 24x24 (Help: Suggest a club o) | 0 | 27 |
| scholastic | light | 3359 | no | 5.93 | 5.93 | 5.93 | 0 | 0 | 120x18 (See memberships) | 2 | 27 |
| scholastic | dark | 3387 | no | 7.04 | 6.51 | 6.51 | 0 | 0 | 120x18 (See memberships) | 2 | 27 |
| news | light | 1800 | no | 6.27 | 5.93 | 5.93 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| news | dark | 1810 | no | 9.20 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| news-post | light | 1514 | no | 7.95 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 26 |
| news-post | dark | 1517 | no | 7.95 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 26 |
| membership | light | 3210 | no | 5.24 | 6.51 | 5.24 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| membership | dark | 3226 | no | 4.68 | 6.51 | 4.68 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| join | light | 1577 | no | 5.93 | 6.51 | 5.93 | 0 | 0 | 20x20 () | 4 | 28 |
| join | dark | 1587 | no | 7.04 | 6.51 | 6.51 | 0 | 0 | 20x20 () | 4 | 28 |
| join-adult | light | 1525 | no | 5.93 | 6.51 | 5.93 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 24 |
| join-adult | dark | 1527 | no | 7.87 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 24 |
| about | light | 2084 | no | 5.93 | 6.51 | 5.93 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 27 |
| about | dark | 2088 | no | 7.87 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 27 |
| board | light | 2991 | no | 5.93 | 6.51 | 5.93 | 0 | 4 | 85.8x34 (Tournaments) | 0 | 25 |
| board | dark | 3007 | no | 7.87 | 6.51 | 6.51 | 0 | 4 | 85.8x34 (Tournaments) | 0 | 25 |
| bylaws | light | 6287 | no | 5.93 | 6.51 | 5.93 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| bylaws | dark | 6311 | no | 7.04 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| minutes | light | 3519 | no | 6.27 | 6.51 | 5.93 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| minutes | dark | 3557 | no | 7.95 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| meeting | light | 1985 | no | 6.27 | 6.51 | 5.93 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| meeting | dark | 1987 | no | 7.95 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| champions | light | 7788 | no | 5.93 | 6.51 | 5.93 | 0 | 1 | 85.8x34 (Tournaments) | 0 | 25 |
| champions | dark | 7853 | no | 7.87 | 6.51 | 6.51 | 0 | 1 | 85.8x34 (Tournaments) | 0 | 25 |
| contact | light | 2108 | no | 5.93 | 6.51 | 5.93 | 0 | 0 | 178.8x18 (footer email link) | 2 | 27 |
| contact | dark | 2112 | no | 7.87 | 6.51 | 6.51 | 0 | 0 | 178.8x18 (footer email link) | 2 | 27 |
| contact-club | light | 2108 | no | 5.93 | 6.51 | 5.93 | 0 | 0 | 178.8x18 (footer email link) | 2 | 27 |
| contact-club | dark | 2112 | no | 7.87 | 6.51 | 6.51 | 0 | 0 | 178.8x18 (footer email link) | 2 | 27 |
| support | light | 1902 | no | 5.93 | 6.51 | 5.93 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| support | dark | 1914 | no | 7.04 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| glossary | light | 2582 | no | 5.93 | 6.51 | 5.93 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| glossary | dark | 2596 | no | 7.87 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| search | light | 1504 | no | 5.93 | 6.51 | 5.93 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| search | dark | 1506 | no | 7.87 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| search-results | light | 1697 | no | 5.93 | 5.93 | 5.93 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| search-results | dark | 1708 | no | 7.87 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| sponsor | light | 3285 | no | 5.93 | 6.51 | 5.93 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| sponsor | dark | 3301 | no | 7.04 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| login | light | 1688 | no | 5.93 | 6.51 | 5.93 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 24 |
| login | dark | 1692 | no | 7.04 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 24 |
| register | light | 2086 | no | 5.93 | 6.51 | 5.93 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 26 |
| register | dark | 2092 | no | 7.04 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 26 |
| forgot-password | light | 1525 | no | 5.93 | 6.51 | 5.93 | 0 | 0 | 398x32 (Send reset link) | 0 | 26 |
| forgot-password | dark | 1529 | no | 7.04 | 6.51 | 6.51 | 0 | 0 | 396x32 (Send reset link) | 0 | 26 |
| scanner | light | 1851 | no | 5.93 | 6.51 | 5.93 | 0 | 0 | 115.3x32 (Log in to scan) | 0 | 27 |
| scanner | dark | 1857 | no | 7.04 | 6.51 | 6.51 | 0 | 0 | 117.3x32 (Log in to scan) | 0 | 27 |
| run-a-tournament | light | 2150 | no | 5.93 | 6.51 | 5.93 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| run-a-tournament | dark | 2154 | no | 7.87 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 25 |
| notfound | light | 1432 | no | 9.97 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 24 |
| notfound | dark | 1434 | no | 9.97 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 24 |
| give-address | light | 1432 | no | 9.97 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 24 |
| give-address | dark | 1434 | no | 9.97 | 6.51 | 6.51 | 0 | 0 | 85.8x34 (Tournaments) | 0 | 24 |