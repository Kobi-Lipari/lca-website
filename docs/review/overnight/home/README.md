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

With `homeOnce` on there are two groups of changes.

Club strip and membership, always (no sponsor rule): the club finder (Town or ZIP and Find clubs) sits at the foot of the "This weekend" card and the separate "Find a club near you" bar is gone; the chip reads "Clubs near me"; the membership band has a "See membership" link in place of its Join button.

Tournament side, only while no sponsor panel is at the top: the hero card lists up to two more events from the same weekend and place under its button as "Same weekend"; "Coming up" becomes "After that" and leaves out the hero event and those rows; the "This weekend" card drops its "Next tournament" line. While a sponsor shows at the top (the site settings hold at least one active sponsor, so the Next up panel takes turns between the event and each sponsor) these three stay exactly as on main.

Pictures are named `W17-{before,after}-{nosponsor,sponsor}-{width}[-dark]-{hero,events,membership}.png`. Membership is shown for the no sponsor case only, since a sponsor does not change it.

- `nosponsor`: no active sponsor. After shows "Same weekend", "After that", no "Next tournament" and the finder in the card. `W17-*-nosponsor-1280-hero.png` against `W17-*-nosponsor-1280-events.png` is the quickest comparison.
- `sponsor`: one made up sponsor, set through the site settings answer in the browser (the panel opens on the event card; `W17-after-sponsor-card-1280.png` and `-390` show the sponsor card). After shows the hero card without rows, "Coming up" with the hero event, and still has the finder in the card, "Clubs near me" and the "See membership" link.
- The sample data has two partner events on the same weekend and place as the hero event, so the rows show. Both builds use the same data.

Notes:

- At 1280 the hero card is tightened a little when it has the rows, so it is no taller than the headline column and the section keeps its height (layout shift 0.005, same as before). On a phone and at 820 the card grows by the height of the rows when the calendar arrives with side events (layout shift about 0.03, under the 0.1 limit).
- The rule used for "a sponsor shows at the top": the public site settings answer carries at least one active sponsor (`items.length > 0`), the same test the Next up panel uses to draw its carousel. While the settings are still loading the page draws as with no sponsor, then the tournament side switches back when a sponsor arrives.
- Not verified: a real sponsor logo, and the carousel after it moves on to a sponsor card (the page rule does not change as it rotates).
