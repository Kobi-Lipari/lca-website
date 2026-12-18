# Home: before and after pictures

Two changes to the home page. "Before" is the build of `main` (the lighter home page, as it is live). "After" is branch `claude/ov-home` with the new switch `homeOnce` turned on. Made up sample events and clubs, local build only.

Widths: 1280 and 390 for both entries, plus 820 where the change shows. Light is the plain name, dark ends in `-dark`.

## W02. Hero chips and badge: contrast on the photo

Each hero chip now has a navy backing at 60 percent inside a 2 px outline, and the "In 4 weeks" badge now has white words on a navy backing, still in its gold outline.

- `W02-before-1280.png`, `W02-after-1280.png` (also `-820`, `-390` and the `-dark` versions): the whole top of the page.
- `W02-before-1280-chips.png`, `W02-after-1280-chips.png` (also `-820`, `-dark`): the chip row at twice the size.
- `W02-before-1280-badge.png`, `W02-after-1280-badge.png` (also `-820`, `-dark`): the badge at twice the size.

Notes:

- The after pictures are from the build with `homeOnce` on, so they also show the "Clubs near me" chip and the "Same weekend" rows from W17.
- The backing starts at 601 px wide, where the outline was already 1.5 px. On a phone the chips are unchanged: they sit on the dark band of the photo.
- The backing is 60 percent, a little over the 55 percent in the work list. At 55 percent white words measure 4.1 to 1 over a pure white photo (the worst case); at 60 percent they measure 4.8 to 1. A unit test measures this.
- The badge also has a navy backing (35 percent), because white words alone over the panel glass reach only about 4.1 to 1 over a white photo (the badge backing takes it to 7.1).
- Not verified: the live Site photos manager with a real chosen photo (the browser spec `home-site-photo.spec.ts` passed). Contrast is held by arithmetic for a pure white photo, not measured on a second real photo.

## W17. Home: say each thing once

With `homeOnce` on: the hero card lists up to two more events from the same weekend and place under its button; "Coming up" becomes "After that" and starts after the hero event and those rows; the "This weekend" card drops its "Next tournament" line and holds the club finder (the separate bar is gone); the chip reads "Clubs near me"; the membership band has a "See membership" link in place of a second Join button.

- `W17-before-1280-events.png`, `W17-after-1280-events.png` (also `-820`, `-390`, `-dark`): the list and the "This weekend" card.
- `W17-before-1280-membership.png`, `W17-after-1280-membership.png` (also `-820`, `-390`, `-dark`): the membership band.
- The top of the page for W17 is in the `W02-*` pictures above.

Notes:

- The sample data has two partner events on the same weekend and place as the hero event, so the "Same weekend" rows show. Both builds use the same data.
- At 1280 the hero card is tightened a little when it has the rows, so it is no taller than the headline column and the section keeps its height (layout shift 0.005, same as before). On a phone and at 820 the card grows by the height of the rows when the calendar arrives with side events (layout shift about 0.03, under the 0.1 limit).
- Not verified: the card taking turns with a sponsor in a browser (covered by a unit test: the list is left as it was). Not done: nothing marked "owner decides" is in these two entries.
