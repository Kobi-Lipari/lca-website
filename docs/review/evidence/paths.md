# Navigation and paths, click by click

Walked on the live site on 2026-12-18 with Playwright, starting at Home (`/`), signed out. One click or tap is one press on a link or button. Typing is listed but not counted. Scrolling is not counted. At 390 wide the phone has an app bar, a bottom tab bar (Tournaments, Clubs, Log in, Menu) and a Menu sheet. At 1280 wide the header has a nav row and an "About" menu. Raw walk log: `measure/walk-raw.md`.

Two facts used in the counts below:
- At 390 the footer is a set of four closed groups (Play, Community, Governance, Contact). A footer link costs one extra tap to open its group. The Donate and Join LCA buttons beside the footer logo are not inside a group.
- At 1280 the footer columns are open.

## Summary table

| Task | Fewest steps at 1280 | Fewest steps at 390 | Where the visitor ends up |
|---|---|---|---|
| Find a club near me | 2 clicks plus typing (Clubs, then a club) | 2 taps plus typing | A club page. The Home "Find a club near you" bar gets to the sorted list in 1 action plus typing. |
| Find a first tournament and register | 3 clicks (Tournaments, row, Register / Details) | 3 taps | A page on another site (kingregistration.com) in a new tab. The Home hero card button "See the event" does it in 1 click. |
| Join | 2 clicks to reach the start of a 3 step form, then 3 form steps and payment | same | /join?tier=adult, then step 1 "About you". Steps 2 and 3 and payment were not entered. |
| Renew | 1 click, lands on Log in | 1 tap | The Log in page. Renewing needs sign in first (not walked). |
| Give | 1 click after scrolling (footer Donate), or 2 (About menu, Donate) | 1 tap after scrolling (footer Donate), or 2 (Menu, Donate) | The Donate dialog. The dialog's own "Give $25" button is a further click (not pressed). |
| Become a sponsor | 1 click after scrolling (footer) | 2 taps after scrolling (open Contact group, then link) | /sponsor |
| Contact someone | 1 click after scrolling (footer Contact), or 2 (About menu, Contact) | 2 taps (Menu, Contact), or 2 (footer: open Contact group, Contact) | /contact |
| Contact a named board member | 2 clicks after scrolling (footer Contact, then "Contact a board member or regional representative") | 3 taps | /governance/board |
| Find the bylaws | 3 clicks (About, Governance, Bylaws and rules), or 1 after scrolling (footer) | 3 taps (Menu, About LCA, Bylaws and rules), or 2 (footer: open Governance group, link) | /governance/bylaws |

## Each path

### 1. Find a club near me
1280, 390 (same): Home, then "Clubs" (main nav at 1280, tab bar at 390), type a town or ZIP into "City, ZIP or club name" and press Enter (the address becomes `/clubs?near=70503` for "Lafayette"), then open a club in the list (`/clubs/lafayette-chess-club`). 2 clicks plus typing. The field has no placeholder text. A "Near me" button sits beside it.
Alternate: the Home band "Find a club near you" has a "Town or ZIP" field, a "Find clubs" button and a "Near me" button; one action lands on the same sorted list. The hero search ("Search tournaments and clubs") is a third way in, and the hero chip "Near me" a fourth.
Observations: the Clubs page also holds a map and a "Filters" menu. After a place search the list stays sorted by distance.

### 2. Find a first tournament and register
1280 and 390: Home, "Tournaments", tap an event row (it fills a "Selected tournament" panel; at 390 the page scrolls down about 1270 px to the panel), "Register / Details" (opens kingregistration.com in a new tab). 3 clicks.
For a child: Home hero chip "Scholastic" opens `/tournaments?type=scholastic` (1), an event row (2), "Register / Details" (3). The Scholastic page (`/scholastic`) has a "Questions parents ask" list with "What is a first tournament like?" and a side card "Next scholastic event" with a link labeled "See the event on the organizer's site" with an outside-link icon.
Home hero card: "See the event" (outside-link icon) opens the registration site in 1 click.
Observations: every listed event today leaves the site for registration. Home list rows show "Details →" with no visible outside-link marker. There is no on-site event page for these events (`/tournaments/<id>` answers "Tournament not found").

### 3. Join or renew
Join: header gold "Join LCA" (1) opens `/membership` (four tiers); "Join now" on Adult (2) opens `/join?tier=adult` (heading "Join as Adult", $15 a year, what to have ready, "Start", "Pick a different membership", "Already a member? Renew"); "Start" (3) opens step 1 of 3 "About you" (first name, last name, email, Continue) at `/join?tier=adult&step=about`. `/join` alone shows "Which membership?" with a Continue button.
Other doors to join: Home hero strip button "Join LCA", Home membership band "Join LCA", footer "Join LCA", the footer and sheet buttons, and the Membership link in the nav. All lead to `/membership`.
Renew: Home membership band "Renew" opens the Log in page (`/login`), which says "Sign in to finish your membership." The header and tab bar have "Join LCA" and "Log in" but no "Renew". `/renew` redirects to Log in when signed out.
Observations: 4 links to the same Membership page on Home (header, hero strip, membership band, footer) plus the nav item "Membership". Join step labels come from the flow ("Step 1 of 3"); steps 2 and 3 were not entered, to avoid creating data.

### 4. Give
1280: scroll to the footer and click "Donate" (button beside the footer logo) opens the Donate dialog; or "About" in the header (opens a menu with Governance, Scoresheet scanner, Contact, Website help, Donate, follow links), then "Donate". 390: Menu tab, then "Donate" in the sheet; or the footer Donate button.
The dialog shows "Support the Louisiana Chess Association", a sentence, amount buttons $25 (selected), $50, $100, Other, and "Give $25". The final button was not pressed.
Dead ends: `/give` and `/donate` answer "Page not found". There is no Donate button in the header bar at 1280 or in the 390 app bar or tab bar.

### 5. Become a sponsor
Footer column Contact lists "Become a sponsor" (1280: 1 click after scrolling; 390: open the Contact group, then the link = 2 taps). The Website help page also has a "Become a sponsor" link. It is not in the header, the About menu, the tab bar or the Menu sheet. `/sponsor` shows levels ($10,000 Grandmaster Partner and $5,000 Champion Partner are the first two shown), "Where your support goes" and a contact route.

### 6. Contact someone
1280: footer "Contact" (1 after scrolling), or About menu, "Contact" (2). 390: Menu tab, "Contact" (2), or the footer (2). The Contact page has a "Send to" menu (general inquiry and board roles), name, email, subject, message, a spam check box and "Send message". On the right: an email line, "Contact a board member or regional representative" (link to the Board page) and "Website help".
Also: the Website help page has a "Still stuck?" card with "Log in" and "Continue as guest"; club pages have their own "Contact the club" form.

### 7. Find the bylaws
1280: header "About" menu, "Governance" (opens the Board page, not an About overview), then "Bylaws and rules" in the Governance side menu (3 clicks). 390: Menu, "About LCA" (opens the Board page at `/governance/board`), "Bylaws and rules" in the side menu (3 taps). Footer: Governance column, "Bylaws and rules" (1 click at 1280, 2 taps at 390).
The `/about` page ("About LCA") is reachable from the footer "About LCA" link and the side menu, but the header About menu and the phone sheet's "About LCA" row both open the Board page.

## Repeated links, confusing labels and dead ends (descriptions only)

- Two words for the About area: the header menu item is "About", its first row is "Governance", the side menu heading is "GOVERNANCE", the first side menu row is "About LCA" and the page heading is "About LCA". The phone sheet row "About LCA" opens the Board page.
- "State champions" is a top level nav item at 1280 and in the sheet, and the Champions pages also show the "Governance" side menu without it.
- "Membership" and "Join LCA" go to the same page; "Renew" goes to Log in.
- Footer "Membership help" goes to `/contact?subject=membership`; "Website help" goes to `/support`; both are forms or help pages with login prompts.
- "Run a tournament" (`/run-a-tournament`) is reached from the Home "I run a club or tournament" card; it is not in the footer or the About menu.
- "List or update your club" (footer, Home card) goes to `/contact?subject=club`; "Suggest a club" goes to `/clubs/suggest`.
- Dead ends (answer "Page not found"): `/give`, `/donate`, `/results`, `/privacy`, `/terms`, `/accessibility`, `/about/board` and the other `/about/<tab>` addresses.
- Outside the site: every event Details or Register link, "LCA on Facebook", the news cards.
- Signed in pages (`/dashboard`, `/renew`, family, workspace, admin) redirect to Log in and were not walked.
