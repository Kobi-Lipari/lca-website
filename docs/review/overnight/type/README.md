# Before and after pictures: serif titles (W27) and larger text on phones (W28)

The changes are on the code branch `claude/ov-type`. Both are new switches, `serifTitles` and `largerText`, and both are **off** on that branch. The "after" pictures are from a build with both turned on; the "before" pictures are the same build with both off, so only these two changes show.

Pages: Home, About, Membership, Tournaments, Clubs, a club page (a made up club) and Scholastic. Widths: 390 (a phone) and 1280 (a desktop). Light and dark. Everything on the pages is made up test data.

File names: `before-<page>-<width>-<light or dark>.webp` and `after-<page>-<width>-<light or dark>.webp`. Pages are whole pages, footer included, with the phone's bottom tab bar hidden so it does not float in the middle. `side-by-side-<page>-390-<light or dark>.webp` puts before (left) and after (right) in one picture for the phone.

## What changed, in plain words

**Serif titles (`serifTitles`).** Every page title and section heading that is 20 pixels or larger is drawn in the serif the home page already uses (Fraunces), at weight 600. Text under 20 pixels, body text, labels, cards and buttons stay in the sans. Left as they are: the home page's big hero headline (a heavy sans on purpose), the live pages and the Scholastic look (each has its own heading face), and the staff pages (Admin, the workspace, Manage). A title written at 18 pixels on a phone and 24 on a desktop is sans on the phone and serif from 640 pixels.

**Larger text on a phone (`largerText`).** Below 640 pixels, in the page body only: paragraph and list text that was 14 pixels is 16, supporting lines that were 12 or 13 pixels are 14, and pills, tags and small capital labels are 13 at the least. Headings, buttons, tabs, form fields and their labels, tables, the navy page header, the site header, the tab bar and the footer are not changed. One line strips that cut their words with "..." are left alone, because a bigger size would only cut more. The Tournaments rows are buttons or links, so they are left as they are; the phone list built for Tournaments sets its own sizes (names 16, supporting lines 14) and this change does not touch it. From 640 pixels up nothing changes (the 1280 pictures differ only in the titles).

One side effect handled: the status tag (for example "Registration open") may now wrap onto two lines if a phone shows text at twice its size, instead of pushing the page wider than the window.

## Page height at 390 (phone), light

One screen is taken as 844 pixels. Dark is within a few pixels of light; Membership is 270 px taller in dark and Clubs 536 px.

| Page | Before | After | More | In screens |
|---|---|---|---|---|
| Home | 4056 px | 4182 px | 126 px | 0.15 |
| About LCA | 2042 px | 2216 px | 174 px | 0.21 |
| Membership | 3397 px | 3643 px | 246 px | 0.29 |
| Tournaments | 2269 px | 2297 px | 28 px | 0.03 |
| Clubs | 4263 px | 4727 px | 464 px | 0.55 |
| A club page | 3578 px | 3696 px | 118 px | 0.14 |
| Scholastic | 2817 px | 2996 px | 179 px | 0.21 |

At 1280 every page has exactly the same height before and after.

## Titles and wrapping at 390

The page title (h1) of 27 pages and one tournament page was read at 390 and 320 pixels with the serif on and off. None is cut off, none runs past the window, and none breaks inside a word at 390 or 320. The serif keeps the tracking the title already had; at 320 pixels the one word title "Tournaments" would have been 0.7 pixel too wide for its column, so below 360 pixels a 30 pixel page title is 28.

Line counts that changed with the serif on:

- Become a sponsor, at 390: two lines before, one after.
- Which membership? (Join), at 320: two lines before, one after.

Titles that take more than one line at 390 (the same number of lines before and after): the home page headline (3), the two club page titles (2), Scoresheet scanner (2) and the tournament page title (2). Nothing wraps badly.

Not changed by this work and found while looking: at 320 pixels the Scholastic page scrolls sideways a little, with the switches on and off.

## Smallest text left in the body at 390

With `largerText` on, text blocks in the body are 14 pixels or more, and pills and capital labels 13 or more. What is still under 13 pixels is in the parts the entry leaves alone: buttons (the Tournaments filter buttons at 11 pixels, "Register now" at 12), the rows of the current Tournaments list (11.5 and 12 pixels), the club page's small section headings such as "Cost" and "Who is welcome" (12 pixels, they are headings), and the "Since 1915" mark in the page header (12 pixels).

## Checks

Browser checks run with both switches on, and with both off, on the two builds that hold them: the page title checks, the heritage page checks, the brand checks, the live fonts check, the layout shift guard (all pages under the 0.1 budget at phone and desktop), and, on the clubs build, the 200 percent text and reflow checks for the club pages. A new check reads every heading of 22 pages at 390 and 1280 and the body text of 10 pages at 390.

## Not verified

- Nothing was looked at on a real phone; the 390 pictures are a phone sized window.
- The Tournaments phone list (W21) is on another branch. The text rules were written to leave its rows alone, but the two were not built together.
- Dark mode was looked at in the pictures only. The type switches change no color, so no contrast value moves, but the contrast checks were not run on a build with the switches on.
- The serif font loads on every page when `serifTitles` is on (a small file the home page already loads). The layout shift guard stayed under budget, but a very slow connection may briefly show a similar serif before the real one.
