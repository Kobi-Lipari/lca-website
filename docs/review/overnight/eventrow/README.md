# One event row (work list entry W24)

Before and after pictures of the event lists on Home, Tournaments and Scholastic, for the `eventRow` switch (off). Code is on the branch `claude/ov-eventrow`.

Files are named `<page>-<before or after>-<width>-<light or dark>.png`. Pages: `home` (the "Coming up" part), `tournaments` (the list), `scholastic` (the "Scholastic tournaments" list). Widths: 390, 820 and 1280. Light and dark.

## What changed, in plain words

- Every event is one row: a date tile (month on top, the day or the days of a range on one line, the weekday under it, and the year only when it is not this year), the name with small text tags, one line with the town and who runs it, and one button at the right.
- The colored dot before each name and the "Run by LCA / Run by another group" legend are gone. "Run by LCA" is now a text tag next to the name. "Scholastic", "Blitz" and "Rapid" are text tags too (the Scholastic page leaves "Scholastic" off, since every row there is scholastic).
- A partner event has an outline "Register" button with an arrow pointing outside. A screen reader hears "Register for <name>, opens the organizer's site in a new tab". The link opens in a new tab.
- An LCA event has the gold button: "Register" while registration is open, otherwise "Details".
- Dates read one way: "Sat, Jan 16" and "Sat, Jan 16 to Mon, Jan 18, 2027" (the words a screen reader gets from the tile).
- Under 480 pixels the button moves under the words so nothing runs off a 320 pixel screen. At 480 and up it sits at the right.

## Which pages draw it

- Home: the lighter homepage's list (this is the live Home).
- Tournaments: the live list (the older page), and the built list behind `newTournaments` (rows still open in place there).
- Scholastic: today's page and the parents' page behind `newScholastic`.

Not changed: the Home list of the side panel layout (`homeSidePanel`, off) and the oldest Home list (`UpcomingList`), the "Same weekend" rows and weekend card, the Tournaments detail pane and banner.

## How the pictures were made

Both sides come from the same code on a local test build with made up events. "Before" has `eventRow` off, which draws exactly what main draws today. "After" has it on. Home also had `homeLighter` on, as on the live site. Other switches are at their shipped values.

## Things to decide

- Gold buttons: every LCA row has its own gold button. Home shows up to four events, so it can show several; the Tournaments list shows one per LCA row (and its detail pane and banner already have gold buttons); the Scholastic list shows one per LCA row. This goes against the "one gold button per screen below the header" goal.
- The Tournaments list used to say "Registration open" and "3 of 120 spots filled" under an LCA event. The spots count stays in the one line. The "Registration open" dot and words are replaced by the button label ("Register" or "Details").

## What could not be checked

- No pictures of the built Tournaments list (`newTournaments`) or the parents' Scholastic page (`newScholastic`); they are covered by unit tests and the browser specs that name them, not by pictures.
- The Home picture shows only the events part, not the whole page.
- The Scholastic page at 320 pixels has a sideways scroll from the "Next scholastic event" card, which is not part of this change.
