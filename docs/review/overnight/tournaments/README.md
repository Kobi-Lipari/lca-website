# Tournaments on a phone: before and after

Work list entry W21 ("the list is the page"). Code is on branch `claude/ov-tournaments`.

## How the pictures were made

- **Before:** the current main build, with the new look, header and footer switches on and `newTournaments` off, so it is today's Tournaments page.
- **After:** the branch build with the same switches and `newTournaments` on. `newTournaments` is still off in the app itself; only the picture build turns it on.
- Both read the repo's test fixtures (three Louisiana events), not live data. Widths 390, 320, 820 and 1280, light and dark.
- Names: `W21-before-390.webp`, `W21-after-390.webp`, with `-dark` at the end for dark. After only: `open` (a row opened in place), `calendar` and `filters` (the Filters panel open). At 820 and 1280 only the list and the calendar are shown, since only phones change.

## What changed, in plain words (below 640 px only)

- The page header says how many are coming up, for example "3 coming up in Louisiana". The "State champions" link is gone from the phone header.
- One control row: List, Calendar and Map, each with its word, and a Filters button that shows how many filters are set. The page's own Louisiana start is not counted.
- Filters opens a panel under that row with the search box, Where, When and Type, and a button that closes it with the count ("Show 3 tournaments").
- The list runs the full length of the page. No scroll box, no month calendar and no "Selected tournament" panel under it.
- Tapping a row opens it in place: where, format and rating, who runs it, and one button. A partner event's button reads "Register on the organizer's site" with the outside arrow, and the line under it names the site. An open LCA event has the gold Register button. Only one row is open at a time, tapping it again closes it, and the address keeps the open row so a shared link opens it.
- Calendar view: the month runs the full width, and the chosen day's events are listed under it in the same rows.
- Fixes the report named for the built page: the view buttons now show their words on a phone, the date block no longer overflows for a range (it grows to fit "MON to TUE"), and the search box (now in the Filters panel, full width) is no longer cut off.
- 820 and 1280 are unchanged from the built page.

## No new switch

The work list asked for a new `tournamentsPhoneList` switch only if the built page did not cover W21. Everything here lives on the built page, which is already behind `newTournaments`, so no switch was added.

## Not verified

- A real phone. Pictures are from a desktop browser at phone sizes.
- Live data: the fixtures hold three events, so a long list, a long month, or a list with many partner events was not drawn.
- The Map view on a phone: the map did not draw in the test browser (no map key), so it is unchanged and unpictured.
- A bottom sheet. The worklist says Filters opens "a sheet"; this uses a panel in the header, which is how the built page already did it. A true sheet is a separate step if the owner wants it.
- Calendar days with several events were not drawn (fixture days hold one each).

## Left for the owner to decide

- Whether the Table view should stay reachable on a phone. The button is left off a phone's row (the work list names List, Calendar and Map), but an address that names it still draws the table.
- Whether an opened row should also link to the event's own page on this site (for a partner event, the page the built page already has at /tournaments/p/ and the work list calls W35). The work list says one button, so a partner row's only button goes to the organizer's site, and the on-site page is not linked from a phone row.

## One difference from the code

The `filters` pictures were taken before the last small change: the "Show N tournaments" button was a plain white fill and is now the page surface color with a thin border (so it follows light and dark). Nothing else moved.
