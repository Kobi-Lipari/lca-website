# Visual review of the Louisiana Chess Association website: judgment and recommendations

Looked at on Friday, December 18, 2026. Live site: https://www.louisianachess.org. Code: `main` at `600da36`.

This is the second half of a two part review. The first half is the evidence pack (`docs/review/evidence/` on the branch `claude/review-evidence`): pictures, measurements and the status of earlier findings. This half is the judgment: what is weak, why it matters, and what to do, with options and pictures.

The work list for builders is in [`worklist.md`](worklist.md). Pictures are in [`img/`](img/).

## How to read this page

- Each recommendation has a number (R1, R2 and so on), a picture, and two or three options. The first option is the one recommended.
- In the pictures, a red "Now" tag marks the site as it is today. A green "Recommended" tag marks the recommended option.
- "Now" pictures are real pictures of the public site. Everything in an option picture is a drawing with made up names, events and clubs.
- Size is small (under a day), medium (one to three days) or large (more than that).

## The short version

The site is in good shape. The colors, contrast, tap sizes and plain words are better than on most state chess sites, and the phone layout is clearly cared for. The work left is less about looks and more about four habits: saying the same thing more than once, sending people off the site without saying so, long phone pages that hide the main action, and a few pages that are nearly empty.

Score today, out of 5 (the last whole site review gave about 3.2):

| Area | Score | One line |
|---|---|---|
| Look and feel | 3.8 | Calm navy and gold. Two type voices and a shifting button rule hold it back. |
| Phone layout | 3.5 | Home, Join and the menu are good. Tournaments, Clubs and Membership are long. |
| Finding a game (tournaments and clubs) | 3.3 | The facts are there. The path leaves the site and jumps around on a phone. |
| Joining, giving, sponsoring | 3.4 | Join is short once started. Giving and sponsoring are hard to find. |
| Trust and "about" pages | 3.0 | Board and bylaws improved. News, Annual meeting and About are thin. |
| Accessibility as a visitor feels it | 4.2 | Strong. Three small things: one header overlap, chips on the photo, light map in dark mode. |
| Admin (from fixtures and code only) | 3.5 | The new admin home is clear. Tables break on phones. Little help for a new volunteer. |
| Overall | 3.6 | |

### The ten changes that would help most, in order

| # | Change | Size | Picture |
|---|---|---|---|
| 1 | Tournaments on a phone: make the list the page, open an event in place (R1) | Medium | [02](img/02-tournaments-phone.webp) |
| 2 | Fix the header: About and Search sit on top of each other on every desktop page (R2) | Small | [01](img/01-header-overlap.webp) |
| 3 | One event row everywhere, and always say when a link leaves the site (R3) | Medium | [03](img/03-event-rows.webp) |
| 4 | Home: say each thing once (R4) | Small to medium | [04](img/04-home-repeats.webp) |
| 5 | News: lead with the association's own posts, drop empty cards (R5) | Small to medium | [05](img/05-news.webp) |
| 6 | Clubs: keep the map in view on desktop, open on the list on phones (R6) | Medium | [07](img/07-clubs.webp) |
| 7 | Membership on a phone: one chooser, one button, one less page before the form (R7) | Small to medium | [10](img/10-membership-phone.webp) |
| 8 | Giving and sponsoring: a working /donate address, a tidy sheet, and a sponsor ladder with the button in reach (R8, R9) | Small each | [08](img/08-donate.webp), [09](img/09-sponsor-levels.webp) |
| 9 | Phone chrome: shorter page headers and a Home tab (R10, R11) | Small each | [06](img/06-phone-page-header.webp), [13](img/13-tab-bar.webp) |
| 10 | One button rule and one type voice (R12, R13) | Medium | [11](img/11-buttons-and-type.webp) |

## What was checked, and what could not be

- Read the evidence pack first, then looked at about 90 of its pictures at 1280, 820 and 390 wide, light and dark.
- Opened the live site in a real browser at 390 and 1280 to see first screens, tap an event, open the menu and the Donate sheet, and walk Join to the first form step. Nothing was submitted.
- Measured two things the pack could not: the header controls' positions at six desktop widths, and the contrast of hero text against the photo behind it.
- Read the switches, the navigation table, the page header and the decisions list to learn what was chosen on purpose and what is already built but switched off.

Not seen:

- **Any signed in screen on the live site** (My LCA, account, family, renew, the live Admin). No sign in was available.
- **Admin** was judged from fixture pictures with made up data (admin home, queue, site settings, mail archive, event console, event setup, household checkout, sponsors) and from the code. The live Admin today is the older sidebar page (People, Events, Communications, System), because the new admin home is switched off. Not seen at all: members list, tournament admin, club admin, the email composer, payments, board inbox, club keeper pages.
- **An event page with data, results, pairings, registration.** Every listed event is a partner event that opens the organizer's site, so no on-site event page could be opened.
- **Pages built but switched off** (the new Tournaments, News, Scholastic, Membership and Give, and About pages). They were not drawn. Where one of them may already solve a problem, the recommendation says so.
- **The Clubs map on a phone.** In the test phone window the map area stayed blank; at 820 and 1280 it drew. This may be the test browser. It needs one look on a real phone (see R6).
- **Comparison sites** were not loaded in a browser here. Remarks about what visitors expect draw on general knowledge of US Chess, state association sites, lichess and chess.com, the GOV.UK and US Web design systems, and Nielsen Norman Group and Baymard guidance on navigation, forms and checkout.

### Where the evidence pack or the brief needed a correction

- **The logo plate in the page header is a decision, not a leftover.** The pack lists it as an old finding that is "still there". Decision 127 chose it. This review treats it as decided and only asks about phones (R10).
- **The header overlap was missed.** It is visible in the pack's own desktop pictures ("About" touching the magnifier) but is not in its tables (R2).
- **Contrast "0 failures" does not cover the photo.** The pack says so in its limits. Measured here: the headline and the line under it pass with room to spare. The three chips on the desktop photo do not always pass (R16).
- **Several fixes are already built behind switches.** A Give page, a new Tournaments page with partner event pages, a new News page and a new admin home exist in the code. The pack notes the switches but not what they mean for the findings.

## Pages

### R1. Tournaments on a phone: make the list the page

![Tournaments on a phone, now and two options](img/02-tournaments-phone.webp)

**What is weak.** On a phone the first screen is the page header plus three rows of filters. The first event starts 440 px down. The list is a 480 px box that scrolls inside the page, then a full month calendar, then a "Selected tournament" panel. Tapping an event jumps the page 1,272 px down to that panel (measured). Row text is 11 to 12 px in places.

**Why it matters.** This is the page most visitors come for, mostly on phones. A parent wants "what is on, where, how do I sign up". Today that takes a scroll inside a scroll and a jump, and the way back to the list is a long scroll up.

**Options**

1. **The list is the page; a tapped row opens in place (recommended).** One filter row: List, Calendar, Map as views, and one Filters button that shows how many are set. The list runs the full length of the page. Tapping a row opens its facts and the Register button right there. Calendar becomes a view, not a block under the list. Desktop keeps today's two column layout.
2. **Keep today's page; show the tapped event in a bottom sheet.** No jump and little layout change. The three filter rows and the scroll box stay.
3. **Turn on the new Tournaments page that is already built** (`newTournaments`: list, calendar, map and table views, a preview pane, partner event pages). It could not be seen here. Before choosing option 1, look at it on a preview. If it already does what option 1 shows, it is the cheaper path.

Size: medium. Risk: medium (the page has many states). Tests likely to need updating: `tournaments-map.spec.ts`, `smoke.spec.ts`, `cls-guard.spec.ts`, `loading-pattern.spec.ts`.

### R3. One event row everywhere, and say when a link leaves the site

![Event rows today and two options](img/03-event-rows.webp)

**What is weak.** Home, Tournaments and Scholastic each draw an event in a different way. "Run by LCA" and "run by another group" is a small colored dot. On Home, "Details" opens another site in a new tab with no visible sign; on Scholastic the same action has an arrow icon; on Tournaments it is a gold "Register / Details" button. Dates are written three ways.

**Why it matters.** All 12 events listed today end on someone else's site. A visitor who is surprised by a new tab on a different looking site wonders if they are in the right place. A color only dot fails anyone who does not see the color.

**Options**

1. **One event row, used on Home, Tournaments (list view) and Scholastic (recommended).** Date block, name, town, who runs it, and one action. A partner event's action is an outline button with an arrow ("Register" plus the arrow, and the words "opens the organizer's site" for screen readers). An LCA event's action is gold. "Run by LCA" is a text tag, not a dot.
2. **Keep the dense Tournaments row and only add the two signals**: a text tag in place of the dot and an arrow on every outside link, on all three pages.

Size: medium for 1, small for 2. Risk: low. Tests: `home-events.spec.ts`, `home-v2.spec.ts`, `scholastic-scopes.spec.ts`, `tournaments-map.spec.ts`.

**A larger question behind this (owner decides).** Should a partner event have a short page on this site before the visitor leaves? It would hold the date, place, sections, who runs it and one "Register on the organizer's site" button, and it would give search engines and shared links a home on louisianachess.org. The code has partner event pages behind `newTournaments`. Recommended: yes, when that switch is reviewed.

### R4. Home: say each thing once

![Home page repeats and two options](img/04-home-repeats.webp)

**What is weak.** The new hero works: the headline is strong, the photo shows through and the measured contrast is good. Below it the page repeats itself. The next event is in the hero card, then is the first row of "Coming up", then is named again in the "This weekend" card. There are three ways to search for a club (hero search, the "Near me" chip, and a "Find a club near you" bar). "Join LCA" appears four times. On desktop the lower third of the hero card is empty.

**Why it matters.** The owner has said the same thing shown twice close together reads as clutter. It also makes the phone page 5 screens long, which pushes State champions and Membership far down.

**Options**

1. **Say each thing once (recommended).** The hero card owns the next event and lists its side events in the space that is empty today. "Coming up" becomes "After that" and starts with the following event. The club finder bar moves inside the "This weekend" card, which already talks about clubs, and the separate bar goes. The "Near me" chip is renamed "Clubs near me" so its target is clear. The strip under the hero keeps its Join button; the membership band keeps the prices and a "See membership" link in place of a second Join button.
2. **Smaller: keep every band.** Only hide the first "Coming up" row when it is the hero card's event, drop the "Next tournament" line from the weekend card, and fill the hero card with the side events.

Size: small for 2, medium for 1. Risk: low. Tests: `home-v2.spec.ts`, `home-top.spec.ts`, `home-events.spec.ts`, `home-bands.spec.ts`, `home-sponsors.spec.ts` (the hero card also rotates sponsors) and the `test/home-lighter` set.

Other Home notes, no picture:

- **Wordmark on phones** wraps to two lines beside the Join button. It reads fine. Leave it.
- **State champions band**: four portraits in mixed styles, all turned gray. It is the one place on Home with faces and history, and it works. On phones the photos are large (two per row, 210 px tall); three per row would save a screen.
- **"300+ members, 25+ clubs"**: the Clubs page says "25 clubs". Use one number. If the member figure cannot be checked, drop it (owner decides).

### R5. News: lead with the association's own posts

![News page now and two options](img/05-news.webp)

**What is weak.** The News page shows only "Latest from Facebook". Two of the four cards are a short title over an empty box. One reads like a private caption. A gold dot sits beside "See all posts on Facebook" with no meaning a visitor can read. The association's own post about the new website has a page (`/news/lca-website-now-live`) but is not on the News page.

**Why it matters.** "News" is a top level item in the header. A visitor who taps it and finds empty cards learns that the association has nothing to say, which is not true.

**Options**

1. **The association's posts lead; Facebook is a short list under them (recommended).** A "From the association" block with the newest post as a card and older ones as rows, then "From our Facebook page" as a compact list. A Facebook post with no words becomes one line ("Photo post") that opens Facebook, never a card.
2. **No layout change; only hide what is empty.** Leave out any card with fewer than about 12 words, remove the dot or give it a label, and let each card be as tall as its words.
3. **Turn on the new News page** (`newNews`, built, with a results index). Not seen here. Look at it on a preview first; it may already do option 1.

If there will be fewer than one association post a month, also consider moving News out of the header and into the About menu (see R2, option 2).

Size: small for 2, medium for 1. Risk: low. Tests: `news-pages.spec.ts`, `news-matrix.spec.ts`, `home-bands.spec.ts` (the home news band reads the same feed).

### R6. Clubs: keep the map in view; on phones, open on the list

![Clubs page now and options](img/07-clubs.webp)

**What is weak.**

- **Desktop.** The list is a 290 px column beside a map. The map scrolls away after the first screen, and the list runs on for about 2,300 px with two thirds of the page blank beside it. The page also starts 24 px from the window edge while every other page is centered.
- **Phone.** The first screen is the header, a search field, an Order row, a hint, a Filters button, a sliver of map and one club. The list sits in a sheet over the map. A clean list view already exists, but only after pressing "Show the list".
- **List rows.** Seven of 25 rows say "Schedule not listed · Know when they meet? Suggest an update". Repeated seven times, it reads as a broken page.
- The search field has no hint text inside it.

**Why it matters.** The owner dislikes empty space beside a strip of text, and this is the largest case on the site. For a parent on a phone, "which club is near me and when does it meet" should be the first thing on screen.

**Options (desktop)**

1. **The map stays in view while the list scrolls (recommended).** Center the page like the others. The list column gets a little wider. Hovering or focusing a club lights its pin, and choosing a pin scrolls the list to the club.
2. **A short map on top and the clubs in two or three columns under it.** Nothing sticky. Uses the width, but map and list are never seen together.

**Options (phone)**

1. **Open on the list (recommended).** One search row with "Near me", then List and Map as two chips, with the sort order as one small menu. The map is one tap away and fills the screen when chosen.
2. **Keep the sheet, but start it higher** so three clubs show, and move Order and Filters into one row.

For the rows, both options: write "Meeting times not listed yet" once per row in gray, and move "Know when they meet? Suggest an update" to the club's own page and to one line above the list.

Please check the map on a real phone before building. If the map really does not draw at phone width, that is a fault to fix first.

Size: medium. Risk: medium (map code, focus order). Tests: `clubs-directory.spec.ts`, `clubs-directory-keys.spec.ts`, `clubs-directory-place.spec.ts`, `clubs-reflow.spec.ts`, `clubs-matrix.spec.ts`, `clubs-text-size.spec.ts`.

### R7. Membership on a phone: one chooser, one button, one less page

![Membership on a phone, now and two options](img/10-membership-phone.webp)

**What is weak.** On a phone the four membership cards are stacked, each about 300 px tall with its own "Join now" button. Only one fits on a screen, so prices cannot be compared. After "Join now" comes a page that repeats the choice ("Join as Adult, $15 a year") with a Start button, and only then the first form field. "Renew" opens the Log in page with no word on why.

**Why it matters.** Every extra page before the first field loses some people (Baymard's checkout research is consistent on this). The Join page and the Home page already draw the four memberships as short rows that fit one screen. The Membership page is the odd one out.

**Options**

1. **One chooser, one button (recommended).** Four selectable rows with the price on the right and one gold button that names the choice ("Join as Adult, $15"). Under it, one line on what to have ready, then "Already a member? Renew". Benefits follow. The button goes straight to step 1 of the form; the "Join as Adult / Start" page is removed, and its three facts (who it is for, what to have ready, how long it takes) move under the button and onto step 1. On desktop the four cards can stay side by side, shorter, with the same single button under them.
2. **Keep the cards; on phones make each a one line row with its own Join button.** No new behavior. Still drop the page in between.

Also, for both: on the Log in page reached from "Renew", show one line above the form: "Log in to renew your membership."

Wording about how dues are used and about refunds is for the owner to decide. Do not add either without that decision.

Size: small to medium. Risk: low to medium (payment path; test the whole path on a preview). Tests: `give-membership-join-path.spec.ts`, `membership-choice.spec.ts`, `join-path-off.spec.ts`, `give-membership-pages.spec.ts`.

### R8. Donate: a working address and a tidy sheet

![Donate sheet now and two options](img/08-donate.webp)

**What is weak.** Giving is a dialog opened from the footer, the About menu or the phone Menu. Typing `/donate` or `/give` shows "Page not found". On a phone the close button touches the title, there is a blank band above the button, and nothing says how payment is taken. A business that might sponsor gets no pointer from here.

**Why it matters.** A gift is the one action a supporter with no interest in playing can take. It should have an address that can be put in an email, on a flyer or in a Facebook post.

**Options**

1. **Tidy the sheet and make the addresses work (recommended).** `/donate` and `/give` open Home with the sheet already up. The four amounts sit in one row. The close button is a 44 px square clear of the title. One line under the button says the card payment is handled by Stripe. A last line links to Become a sponsor.
2. **Turn on the Give page** that is built behind `newMembership`. A real page is better for sharing and search, but that switch also replaces the Membership page, so both need a look on a preview first. If R7 is built on the current Membership page, check what the new one does before doing both.

Size: small for 1. Risk: low. Tests: `masthead-donate.spec.ts`, `give-membership-pages.spec.ts`, `signed-in.spec.ts`.

### R9. Become a sponsor: a ladder, with the action in reach

![Sponsor levels now and two options](img/09-sponsor-levels.webp)

**What is weak.** The page is honest and plain, which is right. But the seven levels are seven boxes that look the same, ordered from $10,000 down. Most say "everything in the level below, plus", so to learn what $2,500 buys a reader opens four boxes. The only button is at the end of a page that is 4,300 px long on a phone. The page is linked only from the footer and Website help.

**Why it matters.** A sponsor decides in a minute whether to write. The page should let them see the range, find their level and press one button.

**Options**

1. **A ladder (recommended).** One list, lowest price first, each row saying only what that level adds, in the package's own words and nothing more. A band at the top with "Contact LCA" and the package PDF link (when one is set in Admin). The High School Chess Package gets a tag because it is a different kind of gift.
2. **Keep the boxes; add the action.** "Contact LCA" under the page header and after the levels, and on phones a bar fixed at the bottom ("From $250, seven levels" and the button).

For both: add "Become a sponsor" to the About menu and the phone Menu, beside Donate. The levels and every promise must match the sponsorship package exactly. The drawing shortens two rows for space; the built page must use the full approved wording.

Size: small. Risk: low. Tests: `become-sponsor.spec.ts`, `nav.spec.ts`.

### R14. Annual meeting, About and other thin pages

![Annual meeting and champion card, now and options](img/12-thin-pages.webp)

**Annual meeting.** The page is one sentence in a card and a blank screen. Options: (1, recommended) keep the page but say what is true every year: who can come, what happens, how to join, and a link to the last minutes; the "Next meeting" card shows the date when Admin has one. (2) Fold it into the top of the Minutes page until a date is set. The wording in the drawing is made up for the owner to edit. Size: small. Tests: `annual-meeting.spec.ts`, `governance-tidy.spec.ts`.

**About LCA.** A text page in small gray type. It has no picture, no history beyond "Since 1915" and no faces, though the association has 110 years to draw on. Options: (1, recommended) add a short "110 years" strip of three or four dated moments, using the old portraits already on the Champions page, and move the "Get involved" box up; (2) leave the words and only raise the body text to the size and color used on the Board page. What history to tell is the owner's call.

**Minutes.** The page opens with "Minutes for these years are not posted here: 2019 to 2022." Put the newest minutes first and move that line to the place in the list where those years would be. Small.

**The About menu opens the Board page.** The header item says "About", its first row says "Governance", and both land on Board and regions. The page named "About LCA" is only in the footer and the side menu. Options: (1, recommended) the first row reads "About LCA" and opens `/about`; the side menu stays as it is. (2) Rename the header item "Governance". Small. Tests: `nav.spec.ts`, `nav-edges.spec.ts`.

### R15. State champions

**What is weak.** The "Reigning champion" card is a small photo and a name in a wide card that is two thirds empty (see the picture above). Under it are three ways to find a year stacked together: tabs, a name search, a year menu and a row of decade chips. On a phone the page is 8,000 px long.

**Options for the card:** (1, recommended) fill it with what a visitor asks next: how many titles, where the title was won, and when the next championship is; (2) shrink it to one line above the list.

**Options for the finders:** (1, recommended) keep the tabs and the name search; replace the year menu and the decade chips with one "Jump to decade" menu; (2) keep the decade chips and drop the year menu.

Size: small. Risk: low. Tests: `about-champions.spec.ts` covers the other champions page; check `heritage.spec.ts`.

### Other pages, in brief

- **Club page.** The new header is a clear gain. Left over: section headings with a bar on the left that no other page uses; headings that repeat the club's name ("When and where Baton Rouge Chess Club meets") and wrap to two lines on phones; the meeting sentence appears twice, a few lines apart. Use the plain heading style, shorten to "When and where", and show the meeting sentence once. Small. Tests: `clubs-page.spec.ts`.
- **Scholastic.** "Questions parents ask" at the top is the best single block on the site for a new parent. The page has no picture of any kind. See R17 on imagery.
- **Board and regions.** Photos, letter tiles and one very large portrait are mixed. On a phone the president's portrait is 200 px wide and is cut by the tab bar on the first screen. Make every person the same size card with a 72 px picture or tile. Whether to ask each person for a photo is for the owner and the people concerned.
- **Bylaws.** Much better with the contents list. The text still uses the federation's older initials three times because it quotes the adopted bylaws. Leave the quoted text and add one line above it: "Where the bylaws name the national federation by its older initials, they mean US Chess."
- **Contact.** The form is clear. The only address shown is a free webmail address. The Mail archive in Admin suggests addresses on the association's own domain exist. Showing one of those here and in the footer would look more established (owner decides).
- **Website help, Search, Glossary, Suggest a club, Log in, Create account, Forgot password.** Sound. On Log in, the card title says "Member login" under a page title "Log in"; use "Log in" for both.
- **Run a tournament.** A plain, useful document. It is linked only from one Home card. Add it to the footer's Play column.
- **Scoresheet scanner.** The header marks "Tournaments" as the current section. Fine as long as the trail says Tournaments, which it does.
- **Page not found.** Clear, with two ways out. An event address that does not exist shows a different, barer page; use the same one.
- **Join, steps 1 to 3.** Step 1 is short and well labeled. Steps 2 and 3 were not entered.

## Shared parts

### R2. Header: About and Search overlap

![Header overlap and two options](img/01-header-overlap.webp)

**What is wrong.** On every page except Home, at every desktop width from 1024 to 1536, the About menu button and the Search button overlap by 38 px. The magnifier is drawn on top of About's arrow, so the menu arrow cannot be seen. A click near the right half of "About" can open Search. Measured positions at 1280: About 953 to 1025, Search 987 to 1031.

**Why it matters.** It is on every inner page, in the most looked at strip of the site, and it looks like a mistake.

**Options**

1. **Give the row room (recommended).** Shorten "State champions" to "Champions" in the bar only, tighten the gaps a little, and put Search after a clear gap. Add a test that no two header controls overlap at 1024, 1280 and 1440.
2. **Fewer links.** Move News and State champions into the About menu, leaving Tournaments, Clubs, Scholastic, Membership and About. This also makes room for a Donate button. It is a navigation change (decision 113 and 121 set today's order), so the owner decides.

Size: small. Risk: low. Tests: `nav.spec.ts`, `nav-bars-edges.spec.ts`, `header-center.spec.ts`, `masthead-header.spec.ts`, `masthead-hit-areas.spec.ts`.

### R10. Page headers on phones

![Phone page headers now and options](img/06-phone-page-header.webp)

**What is weak.** On desktop the logo plate beside the title works: it is the same on every page and large enough to read. On a phone it is about 72 px, the words on it are 5 px tall, and the header (back link, plate, title, one or two lines) takes 200 to 270 px under an app bar that already shows the rook mark and the association's name. That is two marks and the page's name before any content.

**Options**

1. **On phones, title only; keep the plate on tablet and desktop (recommended).** Saves 80 to 130 px on every page. The description is held to one line.
2. **Keep the plate on phones at 44 px beside the title.** Saves about 50 px.
3. **Leave it.** Decision 127 chose the plate. If the owner likes it on phones too, only trim the description to one line.

Size: small. Risk: low. Tests: `seal-header.spec.ts`, `page-titles.spec.ts`, `cls-guard.spec.ts`.

The same plate in the phone footer is 128 px square above the Join and Donate buttons. Halving it would bring the footer links up by a third of a screen. Small.

### R11. Phone tab bar

![Tab bar now and two options](img/13-tab-bar.webp)

**What is weak.** The four tabs are Tournaments, Clubs, Log in, Menu. There is no Home tab; the only way back is the wordmark. "Log in" takes a quarter of the bar for visitors who mostly have no account, while Scholastic, the page for parents, takes two taps.

**Options**

1. **Home, Tournaments, Clubs, Scholastic, Menu (recommended).** Log in stays as the top button of the Menu sheet. When signed in, the fourth tab is My LCA.
2. **Four tabs: Home, Tournaments, Clubs, Menu.**

Size: small. Risk: low to medium (five tabs must each stay at least 44 px wide at 320 px; they do, at 64 px). Tests: `dock.spec.ts`, `nav.spec.ts`, `signed-in.spec.ts`, `nav-bars-edges.spec.ts`.

### R12. Buttons and links: one rule

![Button and type rules](img/11-buttons-and-type.webp)

**What is weak.** The main button is gold on some pages and navy on others for the same action. Join is gold in the header and navy in the Home membership band. Log in is navy on the Log in page and gold on Website help. Pay is navy. Links come in three styles: underlined, gold with an arrow, and plain.

**Why it matters.** When gold always means "this is the step that commits you", people find it without reading. When it moves around, every page has to be read.

**Options**

1. **Three button roles and one link style, written down and held by a test (recommended).** Gold for Join, Renew, Register, Give and Pay, at most one per screen. Navy for other main actions (Search, Send, Log in, Find clubs, Save). Outline for the rest. Links are underlined; the gold arrow link is kept only for "See all" lines at the end of a list.
2. **Fix only the three mismatches** (Home membership band, Website help, Pay) and leave the rest.

Size: medium for 1, small for 2. Risk: low. Tests: `components.spec.ts`, `tokens.spec.ts`, `dark-axe.spec.ts`, `baseline.json`.

### Other shared parts, in brief

- **Footer (desktop).** Clear and complete. "News" sits under Community and "State champions" under Play; fine. The legal row waits on the trust pages, which are held back on purpose.
- **Phone Menu sheet.** Good: two buttons, a short list, Donate and Contact. Add "Become a sponsor" under Donate.
- **Form fields.** Labels above, 44 px tall, clear focus ring, inline errors. The Clubs search is the one field with no hint text.
- **Cards.** Three border styles are in use: hairline, hairline with a gold top edge (Home doors), hairline with a gold left edge (news, champion, "How the club meets"). Keep the gold edge for one meaning, "this is the featured item", and use the plain card elsewhere.
- **Chips and tags.** Sound. On Tournaments, the selected filter (gold outline with a separate x box) looks different from the unselected ones in shape as well as color; make them the same shape.
- **Tables.** Public pages avoid them well. Admin tables break on phones (R18).
- **Dialogs and sheets.** The Donate sheet is the only public one; see R8.
- **Loading and empty states.** Not forced here. The empty states in the pack (no tournaments, no clubs, no search results) each have a sentence and a way out, which is right.
- **Focus styles.** A visible ring on every control seen. The skip link works.
- **Icons.** One line icon set throughout. The Tournaments panel shows an email address beside a globe icon; use the envelope.

## Look and feel

### R13. One type voice

See the right half of the picture under R12.

**What is weak.** Home uses a serif (Fraunces) for section headings and the wordmark, and a very heavy sans for the hero headline. Every other page uses a bold sans for titles and headings. Home feels like a 110 year old association; the inner pages feel like a web app.

**Options**

1. **Serif for page titles and large section headings on every page (recommended).** The font is already loaded. Sans stays for body text, labels, cards, buttons and anything under 18 px.
2. **Sans everywhere, Home included.** Simplest, but Home loses warmth.
3. **Leave it**, and accept Home as the one "front page".

Size: small to medium (the page header and a heading style). Risk: low; watch for titles that wrap on phones, since the serif runs a little wider. Tests: `heritage.spec.ts`, `brand.spec.ts`, `live-fonts.spec.ts`, `cls-guard.spec.ts`, `page-titles.spec.ts`.

### R16. Chips and the small badge on the hero photo (desktop)

![Hero chips on the photo at 1280](img/15-hero-chips.webp)

**What is weak.** The owner asked for the photo to show through while text stays at 4.5 to 1. Measured against the photo behind each piece of text at 1280 wide, taking the brightest 5 percent of the pixels behind the letters: headline 6.7 to 7.4, line under it 6.0, search hint 7.6. All pass. The three chips come out at 2.8 to 3.2 where they sit over the light floor and the blue cooler, and the "In 4 weeks" badge at 3.0 to 3.2 (12 px text). A text shadow helps the eye but is not counted by the rule. On phones the chips sit on darker ground and measure 4.9 or better.

**Options**

1. **Give each chip a thin dark backing (recommended):** navy at about 55 percent behind the label, inside the same white outline, and the outline at 2 px as the owner prefers. The photo still shows between the chips. Brighten the badge text to white.
2. **Extend the dark shading on the left side of the photo** down to cover the chip row. Simpler, but hides more of the photo.

Size: small. Risk: low. Tests: `home-top.spec.ts`, `home-site-photo.spec.ts` (the photo can be changed in Admin, so the fix must not depend on one picture).

### R17. Imagery and a sense of place

**What is weak.** There is one photo on the whole public site outside the Board and Champions pages: the hall on Home. Scholastic, Clubs, Membership and Become a sponsor have none. Nothing on the site looks like Louisiana except the outline on the logo.

**Why it matters.** Pictures do the "this is for people like me" work that words cannot. But the owner wants children hard to identify, and that should set the rule.

**Options**

1. **A small set of "no faces" pictures (recommended):** hands on a clock, a row of boards from above, a trophy table, a scoresheet, the outside of a known venue, a parish library reading room. Use one each on Scholastic, Membership and Become a sponsor, as a band under the page header and not behind text. These need no softening and no permission from parents. The Site photos manager already lets the owner choose pictures for named places; add these places to it.
2. **The page header photo plan** that exists as pictures only (softened photos behind the header). It gives every page a picture but puts text on photos again, which needs the contrast work each time.
3. **No photos; use place instead.** A small parish map on Clubs and region names used consistently do some of this work with no pictures at all.

Whatever is chosen, which photos to use and anything that shows a person is the owner's decision.

Size: small to build, plus the time to pick pictures. Risk: low. Tests: `home-site-photo.spec.ts`, `admin-site-photos.spec.ts`, `cls-guard.spec.ts`.

### Color, spacing and density, in brief

- **Color.** Navy and gold are used with restraint and the contrast numbers are high (lowest rated text on the site is 4.68, on Membership in dark mode). Gold is doing four jobs: main button, featured edge, eyebrow label and link. R12 narrows that.
- **Dark mode.** Coherent after the "navy continuity" choice. Two things stand out: the Clubs and club page maps stay light, a bright block in a dark page, and the logo plate stays white. For the map, options: (1, recommended) use the map provider's dark style when the site is dark; (2) dim the map with a cover until it is touched. The white plate is fine; it is how the logo is meant to be seen. Size: small. Tests: `dark-spot.spec.ts`, `dark-grounds.spec.ts`, `tournaments-map.spec.ts`.
- **Spacing.** Section spacing is even on most pages. Three places break the rhythm: the blank band in the Donate sheet (R8), the blank space on Clubs (R6) and the tall membership cards (R7).
- **Type size.** Body text is 14 px on most inner pages and 12 to 13 px for supporting lines. For a site whose visitors include grandparents and children, raise body text to 16 px on phones and keep supporting lines at 14 px or more. On Tournaments, nothing under 13 px. Size: small to medium. Tests: `clubs-text-size.spec.ts`, `cls-guard.spec.ts`.
- **Page width.** Clubs runs edge to edge; every other page is centered (R6 fixes this).

## Paths

**A new parent finds a club and a first tournament.** Home's "My child plays" card and the Scholastic chip both work, and the Scholastic page answers the right questions first. The weak links are the last steps: on Clubs the phone opens on controls (R6), and on Tournaments the event detail is a jump away and then leaves the site without warning (R1, R3). With those three fixed, this path is as good as any state association offers.

**A member joins or renews.** Join: header button, Membership, "Join now", a page in between, then the form (R7 removes the page in between). Renew: one tap, then a Log in page that does not mention renewing. Add the one line named in R7. Not seen: payment, and what a member sees after paying.

**Someone gives or sponsors.** Giving has no address and no button in the header or tab bar (R8). Sponsoring is two taps deep in the phone footer (R9). Both should sit together under a "Support LCA" heading in the About menu and the Menu sheet, which already has that group on desktop.

**An organizer finds help.** "I run a club or tournament" on Home leads to Run a tournament and to the club update form. Good. Run a tournament is not in the footer or any menu; add it to the footer's Play column (small).

**Someone needs a person.** Contact is two taps on a phone. The "Send to" menu that routes a message to a board role is a good idea, well explained.

## Admin (from fixture pictures and the code only)

Seen as fixtures: the new admin home, the Needs attention queue, Site settings, Mail archive, Sponsors (one state failed to load), Site photos (failed to load), the event console, event setup, household checkout. Not seen: everything in the live Admin sidebar as it draws today, members, tournaments, clubs, the email composer, payments.

**What is good.** The new admin home answers "what needs me today" on one screen. The queue shows what, how long, and one action. The event console reads as a checklist a first time director could follow: Check in, Round 1, Round 2, Close out, with one gold button for the next step. Site settings explains each switch in a sentence and logs who changed it.

### R18. Admin tables on phones

![Admin queue on a phone and options](img/14-admin.webp)

**What is weak.** On a phone the queue is a three column table in 390 px. Words break one per line and the "Open" link is cut off at the right edge. A volunteer at a tournament with a phone cannot use it.

**Options:** (1, recommended) below 640 px each row is a card: source tag, age, title, one button; (2) let the table scroll sideways inside its card with the "Open" column fixed.

Size: small. Tests: `admin-home.spec.ts`, `admin-lists-names.spec.ts`.

### R19. Help a volunteer who serves one year

**What is weak.** The five most common jobs on the admin home are small underlined links. The sidebar has about 14 sections under headings such as "System" and "Automations & health" that mean little to a new board member. Explanations exist but are long gray paragraphs (Site settings, Mail archive). Two titles stack: "Admin panel" then "Admin home". Labels use "&" where the public site writes "and".

**Options**

1. **Make the first screen teach (recommended).** The five common jobs become a grid of large buttons with icons. A sixth, "How do I…?", opens a one page guide with one short entry per screen: what it is for, when to use it, what can go wrong. Each admin page shows its entry's first sentence under its title and hides the rest behind "More about this page". Drop "Admin panel" as a second title. Replace "&" with "and".
2. **Only the buttons and the labels.** Leave the guide for later.

The new admin home is switched off (`adminHome`). It is better than the sidebar page that is live. Recommended: review it on a preview and turn it on, with R18 done first.

Size: medium for 1. Risk: low. Tests: `admin-home.spec.ts`, `admin-sponsors.spec.ts`, `admin-mail-archive.spec.ts`.

Other admin notes:

- **Event setup** shows ten steps as ten chips that wrap over five lines on a phone. Show "Step 2 of 10: Sections" with Back and Next, and put the full list behind a "All steps" control.
- **Household checkout** is clear. "Pay" is navy; under R12 it becomes gold and reads "Pay $100.00".
- **Error lines** such as "The sponsors could not be loaded. Reload the page to try again." are plain and say what to do. Good.

## A wider point

The brief asks for a review of how the site looks. The largest gains found are not about looks. They are about what is on each page: the same fact repeated, a nearly empty page in the main menu, a path that leaves the site. The site's visual system is already sound enough that more polish will return less than fixing those.

The second point is that a good deal of work is already built and switched off: new Tournaments, News, Scholastic, Membership and Give, About, and the admin home. Each new fix made to an old page widens the gap to its replacement. Before building R1, R5, R7 and R8, spend a day looking at each replacement on a preview and decide, page by page, "turn the new one on" or "retire it and improve the old one". That one decision would save more work than any single recommendation here.

## Sources used

- The evidence pack on `claude/review-evidence` and the earlier reviews it lists.
- The repository: `src/lib/features.ts`, `src/lib/nav.ts`, `src/lib/pageNames.ts`, `src/components/PageHero.tsx`, `src/components/layout/`, `src/pages/`, `docs/decisions.md`, `REDESIGN_STATUS.md`.
- WCAG 2.2 (contrast 1.4.3, target size 2.5.8, use of color 1.4.1, reflow 1.4.10).
- General guidance from the GOV.UK Design System and the US Web Design System (one main action per page, plain labels, start pages), Nielsen Norman Group (mobile navigation, tab bars, repeated content), Baymard Institute (steps before the first field, button hierarchy in checkout) and Refactoring UI (one accent with one meaning). No wording, picture or design was copied from any site.
