# Evidence pack for the visual review of the Louisiana Chess Association website

Part 1 (facts only). No opinions, ratings or recommendations are in this folder. Everything was gathered from https://www.louisianachess.org on **2026-12-18** (screenshots started 05:15 UTC, run took about 45 minutes) and from the code in this repository at commit `600da367` (`main`, 2026-12-17). Read `limits.md` before using any number.

How to read this folder: start with the table of contents, then `findings-status.md` (what earlier reviews said and what is true today), `measurements.md` (numbers), `inventory.md` and `tokens-*.md` (parts and values), `paths.md` (how a visitor gets things done).

## Table of contents

| File or folder | What it shows |
|---|---|
| `INDEX.md` | This page. |
| `limits.md` | What could not be seen or measured, and why. Read first. |
| `findings-status.md` | Every finding in the earlier reviews (final pass, site checklist, UI and UX review), with its status today and a picture. 87 rows. |
| `measurements.md` | Per page, at 390, 820 and 1280, light and dark: lowest text contrast (body, heading, all), smallest tap target, sideways scroll, page height; plus Lighthouse scores (mobile, simulated slow connection) for Home, Tournaments, Clubs, Membership, Join, and the missing Give address. How each number was taken is at the top. |
| `measure/` | Raw data: `m-<width>-<mode>.json` (one entry per page, with the worst items named), `lighthouse.json` (scores, timings and failed audits), `facts.json` (per page: status code, title, description, breadcrumb, h1, footer text, counts of words such as "USCF"), `walk-raw.md` (raw click log), `captured-at.txt`. |
| `inventory.md` | Shared parts (header, tab bar, footer, page header, buttons, links, fields, cards, chips, dialogs, tabs, states, icons) with one picture per variant. |
| `inventory-code.md` | The same parts from the code: file path, variants, how many files import each, where used, and "places where two components do the same job differently" with counts. |
| `tokens-code.md` | Colors (light and dark), fonts, type sizes, spacing, radii, shadows, breakpoints, hard coded colors, focus, motion and z-index as written in the code, with counts. |
| `tokens-rendered.md` | The same kinds of values counted on the rendered public pages (what is actually drawn), at 1280 and 390, light and dark, with how many pages show each value. |
| `paths.md` | Click by click routes from Home to: a club near me, a first tournament and registering, joining or renewing, giving, becoming a sponsor, contacting someone, the bylaws. Counts at 390 and 1280; dead ends, repeated links, confusing labels. |
| `comparison-sites.md` | Five sites to compare (US Chess, two state associations, two large nonprofit or sports federation sites). A list only; nothing from them is stored. |
| `screens/` | 210 full page pictures: `<page>-<width>-<mode>.webp`, width 1280, 820 or 390, mode light or dark. Page names are in the list below. |
| `states/` | 76 single state pictures (viewport size unless the name says otherwise): Donate dialog, About menu, phone Menu sheet and tab bar, first Tab and fifth Tab focus, form focus, hover on a gold button, a link and a nav item (1280 only), empty states (Tournaments, Clubs, Search), error pages (missing club, tournament, news post), form errors (Contact, Log in, Create account), Tournaments with a selected event, map view and an open filter. `_log.txt` lists each with a note. |
| `components/` | 96 crops of shared parts at 1280, light and dark. `_log.txt` lists each with a note. Used by `inventory.md`. |
| `screens-admin-fixtures/` | 108 full page pictures of fixture pages from a local build (made up data): admin home and queue, sponsors, site photos, site settings, mail archive, series admin, result reports, self serve admin, household checkout, tournament console, scanner, the base controls page and others. 1280 light and dark, and 390 light. `_log.txt` lists each. Different header and footer from the live site (see `limits.md`). |

## Pages in `screens/`

File names are `<page>-<width>-<mode>.webp`. All pages exist at widths 1280, 820 and 390 in light and dark.

| Page name | Address on the live site |
|---|---|
| home | / |
| tournaments | /tournaments |
| tournaments-map | /tournaments?view=map |
| tournaments-weekend | /tournaments?when=weekend |
| tournament-event | /tournaments/louisiana-pro-am-2027-03-13 |
| clubs | /clubs |
| club-page | /clubs/baton-rouge-chess-club |
| club-page-2 | /clubs/casa-de-ajedrez |
| clubs-suggest | /clubs/suggest |
| scholastic | /scholastic |
| news | /news |
| news-post | /news/lca-website-now-live |
| membership | /membership |
| join | /join |
| join-adult | /join?tier=adult |
| about | /about |
| board | /governance/board |
| bylaws | /governance/bylaws |
| minutes | /governance/minutes |
| meeting | /meeting |
| champions | /champions |
| contact | /contact |
| contact-club | /contact?subject=club |
| support | /support |
| glossary | /glossary |
| search | /search |
| search-results | /search?q=baton%20rouge |
| sponsor | /sponsor |
| login | /login |
| register | /register |
| forgot-password | /forgot-password |
| scanner | /scanner |
| run-a-tournament | /run-a-tournament |
| notfound | /this-page-does-not-exist |
| give-address | /give |

Notes on addresses: `tournament-event` is an event address that answers "Tournament not found" (no on-site event page exists for the listed events). `give-address` and `notfound` both draw the "Page not found" page. `renew` and the account pages redirect to Log in and are not in the list. `/results` and `/give` are switched off on the live site.

## Pointers to the earlier reviews (not copied here)

- `docs/review/final-pass.md` on branch `claude/review-final-pass` (2026-12-15).
- 100 screenshots under `docs/review/final-shots/` and `docs/review/lighter-home/` on branch `claude/review-final-shots` (37 MB).
- `docs/review/site-checklist.md` on `claude/review-checklist`; `docs/review/uiux-2026-12-12.md` on `claude/review-uiux`; option and plan papers on `claude/tournaments-options`, `claude/photo-options`, `claude/site-photos-plan`.

## How the pictures were made

Playwright with Chromium, device scale factor 1, signed out. Light or dark was set with the site's own appearance setting (`lca-appearance` in local storage) and the matching browser setting. Animations were switched off. Full pages were scrolled once first so lazy pictures had loaded. Phone pictures at 390 use a phone style window (touch on). The 820 pictures use a plain window with no touch.
