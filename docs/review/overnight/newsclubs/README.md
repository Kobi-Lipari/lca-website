# News and Clubs: before and after

Pictures for three entries of the visual review work list: W08 (News), W13 (dark map) and W18 (Clubs on a wide screen). "Before" is the current main branch. "After" is branch `claude/ov-newsclubs`, with the new `clubsStickyMap` switch on. Every picture uses made up posts and the fixture clubs the tests use, drawn in a test build. Window sizes are in the file names. Pictures with `-dark` in the name are in dark mode, and `-scrolled` pictures are taken after the page is scrolled down.

## W08. News: hide empty cards, remove the dot

Files: `W08-before-1280.png`, `W08-after-1280.png`, `W08-before-390.png`, `W08-after-390.png`, and the same four with `-dark`.

What changed: a post with fewer than 12 words of its own is no longer drawn as a card, one line under the cards says how many were left out ("2 photo posts are on Facebook."), each card is as tall as its words, and the dot beside "See all posts on Facebook" now has a visible label ("Facebook posts may be out of date") when the feed is showing saved posts.

In these pictures the two posts left out are a photo with a three word caption and a photo with a five word caption. The feed is shown as out of date on purpose, so the label can be seen.

## W13. Dark mode: dark map

Files: `W13-before-1280-dark.png`, `W13-after-1280-dark.png`, `W13-before-390-dark.png`, `W13-after-390-dark.png`, and `W13-before-390.png`, `W13-after-390.png` (light mode, which does not change).

What changed: on the Clubs page the map sheet is dark in dark mode instead of a bright block, a solid pin is drawn white and a pin with no meeting time listed is an outline, so solid still reads as solid, and the selected pin's ring is a lighter gold that keeps 3 to 1 contrast on the dark ground.

Not verified in a picture: the pictures show the test map, because the test build has no maps key. The dark style for the live Google map (the Clubs page and club pages) is written and its colors are checked by a unit test (white pins 3 to 1 or better on every ground, words 4.5 to 1), but it was never drawn against Google's own tiles. The switch from light to dark while a page is open is covered by a unit test with a stand in for the map script, not by a picture. The Tournaments map (`/tournaments?view=map`) already follows dark mode and was not changed.

## W18. Clubs desktop: map stays in view, centered width

Files: `W18-before-1280.png`, `W18-after-1280.png`, `W18-before-1280-scrolled.png`, `W18-after-1280-scrolled.png`, and the same four at 1024.

What changed (switch `clubsStickyMap`, off by default): from 1024 pixels up the page uses the same centered width as Tournaments (1152 pixels at most), the list column is 420 pixels (it was 460) and the map column sticks under the header, as tall as the window allows with a floor of 420 pixels, with the legend line under it. Choosing a pin now scrolls its row into view and moves the focus to it; hovering or focusing a row already lit its pin and still does.

Notes:
- With these fixture clubs the map already stayed in view while the list scrolled before the change, so the pictures differ mostly in width, column sizes and map height. The map in the review pictures scrolling away was not reproduced here.
- Below 1024 pixels nothing changes, so there are no 820 or 390 pictures for this entry.
- The map pictured is the test map with pins, not Google's tiles.

## Things not run

- No real phone or real maps key was available, so the map was not looked at on a phone and the Google map was not drawn.
- W19 (Clubs phone: open on the list) was not done, as the work list asks.
