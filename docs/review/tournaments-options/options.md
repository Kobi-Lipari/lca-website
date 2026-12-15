# Tournaments page: ways to cut clutter

All pictures are the real page with the proposed arrangement drawn over it (1280 wide, light; 390 wide where the phone changes). "Today" is `today-1280.png`.

## What "Subscribe to this list" does today

It is a link that opens the visitor's calendar app and adds the tournaments on the page, as all-day entries with the place and a link back to each event, as a calendar that updates itself; it works with Apple Calendar, Outlook and other apps that accept a calendar address, and in Google Calendar the visitor has to paste the address in by hand. It does not register anyone, send reminders or alerts, add events one at a time (that is the "Add to calendar" button on each event), or follow a town, region, type or search filter: it appears only when one state and nothing narrower is chosen.

## Options, best first

### 1. Calendar menu, and a one-line note (recommended) — `option-1-calendar-menu-1280.png`, `-390.png`
- **Changes:** "Subscribe to this list" moves into a small "Calendar" menu beside the view buttons, with a plain sentence about what it does. The grey note under the filters shrinks to one line ("Showing Dec 25 to Jan 29"); the long explanation goes, since each row already says who runs it.
- **Saves:** about 70 px on a desktop, about 150 px on a phone (the list starts a third of a screen higher).
- **Risk:** low. Subscribe is one tap further away; very few people use it.

### 2. Retire the three side cards — `option-2-no-side-cards-1280.png`, `-390.png`
- **Changes:** "New to tournaments?", "Latest results" and "For organizers" become one line of links under the list. The list gets the full width, and a picked event opens in the side panel.
- **Saves:** a whole column at 1280; nothing on a phone (cards are already below the list).
- **Risk:** low to medium. First-timers lose the membership explanation unless the line links to it clearly.

### 3. Sort beside the view buttons — `option-3-sort-with-views-1280.png`, `-390.png`
- **Changes:** Sort leaves the dark filter row and sits at the right end of the row with List / Calendar / Map / Table.
- **Saves:** the dark band stops wrapping to a second line at 1280, and loses one control on a phone.
- **Risk:** low.

### 4. Past events inside "When" — `option-4-results-in-when-1280.png`, `-390.png`
- **Changes:** the Upcoming / Results buttons go (the When menu already has "Past tournaments"); the count stays as plain words.
- **Saves:** one row of buttons, about 60 px on every screen; two fewer controls to learn.
- **Risk:** medium. Results become a little harder to find; keep the "See the results" link on the page.

### 5. Plain "Run by" tags and one chip — `option-5-run-by-toggle-1280.png`, `-390.png`
- **Changes:** the dark "LCA event" / "Outside organizer" pills become one line of plain words at the start of the row's status line, and one All / LCA / Outside chip filters by them (replacing "LCA hosted only" in the Type menu).
- **Saves:** about 30 px per row, so more events on a screen.
- **Risk:** medium. The tags are the clearest answer to "who runs this", so keep the words; only the pill is dropped.

### 6. Everything in one bar — `option-6-one-bar-1280.png`, `-390.png`
- **Changes:** search, Where, When, Type, the view buttons and Sort share the dark bar; Upcoming/Results and the note go (as in 1 and 4).
- **Saves:** the most: the list starts about 120 px higher at 1280.
- **Risk:** highest. The bar is crowded (Sort wraps at 1280 in the picture) and the view buttons on a dark ground need their own look.

---

## Addition: spare room on the right, the table view, and where the calendar feed can live

### Is there spare room on the right of the list view? (`space-list-1280.png`, `space-list-1440.png`, `space-list-with-preview-1280.png`, `space-list-with-preview-1440.png`)

Partly. Measured on the real page:
- The page content is a centred column 1152 px wide, so the white margins outside it are 64 px each side at 1280 and 144 px each side at 1440.
- Inside it, the list is 680 px wide and the right-hand column is 400 px wide (1280 and 1440 alike).
- The right-hand column is **not empty at the top**: with nothing picked it holds three cards ("New to tournaments?", "Latest results", "For organizers"), about 450 px tall. When a row is picked, the preview takes that same 400 px column (at 1280 and wider it is a side panel there, not a sheet; the sheet only appears below 1280). So the preview does use that space.
- The spare room is **below the cards**: the list keeps scrolling but the right column ends after the cards (or after the preview), so on a long list the right side is blank from about 450 px down.
- There is also room inside each row: row text is left-aligned and the right 200 to 300 px of each 680 px card is blank.

So K is right that there is free space on the right, but only lower down the page and inside the rows, not beside the first events.

### Table view (`table-view-1280.png`, `table-view-390.png`)
The table is squeezed to the same 680 px as the list because the side cards take the right 400 px: "LCA event" wraps onto two lines and the Entries and Status columns slide off to the right (the table scrolls sideways inside its box). On a phone it scrolls sideways too, with Date and Event kept in view. This is a strong reason to take the side cards off the table view (Option 2 above), which would give it the full 1152 px.

### Keeping the calendar feed: four places (it stays only when one state is chosen, as now)

| | Picture | What it looks like | Saves | Risk |
|---|---|---|---|---|
| A. Card in the right column (recommended) | `feed-a-right-column-card-1280.png` | A small "Calendar feed" card at the top of the right column; the long grey note loses its link. Uses the room K spotted. | the link leaves the note; no new row | low; on phones the card sits below the list, so phones should use B or C |
| B. Calendar menu beside the view buttons | `feed-b-view-menu-1280.png`, `-390.png` | One "Calendar" button at the end of the view row, opening a one-sentence explanation and the link. | about the same as A, and it works on phones | low; one tap further away |
| C. Link at the end of the list | `feed-c-end-of-list-1280.png`, `-390.png` | "Want these in your calendar? Subscribe to this list" under the last event. | nothing at the top | lowest effort; fewest people will find it |
| D. Calendar view header | `feed-d-calendar-header-1280.png`, `-390.png` | A "Calendar feed" link under the month grid, shown only in the Calendar view, where people already think about calendars. | nothing in the List view | people in the List view never see it |

Recommended: A on desktop plus B on phones (they can share one component). If only one is wanted, B.
