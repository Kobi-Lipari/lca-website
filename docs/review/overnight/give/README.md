# Before and after: Donate (W03) and Become a sponsor (W04)

Before pictures are from the current main build, after pictures from the `claude/ov-give` build with `sponsorLadder` turned on. Both are the test build with the new header and footer on, served with no data service, so Home shows its empty states behind the dialog. Names end in the width (1280, 820 or 390) and `-dark` for dark mode.

## W03 Donate: working addresses and a tidy sheet

`W03-before-*` is the dialog opened from the footer Donate button on main. `W03-after-*` is the address `/donate`, which now lands on `/?donate=1` with the dialog open.

Changed: `/donate` and `/give` open Home with the Donate dialog already up (while `newMembership` is off); the close button is a 44 px square clear of the title, which may wrap; the four amounts sit in one row from 360 px wide (two rows of two below that); the blank band above Give is gone; one line under the button says "Card payment is handled by Stripe."; and a last line, "A business or school?", links to Become a sponsor (while `becomeSponsor` is on).

## W04 Become a sponsor: ladder and buttons

`W04-*-NNNN` show the page from "Choose your level" down (full page at 1280 and 820, the viewport at 390 so the fixed phone bar shows). `W04-*-top-NNNN` show the top of the page.

Changed (switch `sponsorLadder`, off): a band under the page header with "Talk to us about sponsoring", a gold Contact LCA button and, when Admin holds a package address, an outline "Package (PDF)" link; the seven levels as one list from $250 to $10,000, each row with price, name and that level's own words ("Adds:" in front of what a level adds to the one it names, the full sentence kept for screen readers); a tag "Equips one school club" on the High School Chess Package, which keeps its full text; and on phones a bar above the tab bar with "From $250 · seven levels" and Contact LCA.

## Not verified or not shown

- The "Package (PDF)" link is in the code and the unit test but not in the pictures, because the picture build had no data service to supply a package address.
- The full page pictures at 1280 and 820 show the sticky header halfway down the page, which is how a full page capture draws it, not a layout fault.
- The Become a sponsor browser spec in `test/a11y` runs with the switch off. The ladder was checked with axe, 44 px targets and no sideways scroll at 320, 390, 820 and 1280, light and dark, in a separate run on the flagged build, not in a committed spec.
- The shortened rows need the owner's read before the switch goes on.
