# Before and after pictures: W10, W11, W12 and W16

The changes are on the code branch `ov-pages`. Each picture pair shows the same thing from the current main code (before) and from that branch (after). File names read `<entry>-<part>-<before or after>-<width>[-dark].webp`. Width is 1280, 820 or 390. Light is the default; `-dark` is dark mode.

Every club, event, person and document in the pictures is made up. The same made up answers were used for before and after, so only the change shows. Where a picture is a close crop (a card or one section), it is the thing that changed and nothing around it.

## W10. Minutes, Log in, Bylaws, not found, icon

Sizes shown: 1280 and 390, light.

| Part | What changed, in one sentence | Pictures |
|---|---|---|
| Minutes | The line "Minutes for these years are not posted here" moved from the top of the page to the place in the list between 2023 and 2018. | `W10-minutes-before-*`, `W10-minutes-after-*` |
| Log in title | The card title reads "Log in" instead of "Member login". | `W10-login-before-*`, `W10-login-after-*` |
| Log in from Renew | A person sent here from a Renew link reads "Log in to renew your membership. You'll come straight back to pay." above the form. | `W10-login-renew-before-*`, `W10-login-renew-after-*` |
| Bylaws | One line above the adopted text says the older initials mean US Chess; the quoted text did not change. | `W10-bylaws-before-*`, `W10-bylaws-after-*` |
| Event not found | An event address with no event now draws the same page as "Page not found", titled "Tournament not found", with a "Back to tournaments" button. | `W10-notfound-before-*`, `W10-notfound-after-*` |
| Tournaments panel | The organizer's email line uses the envelope icon instead of the globe. | `W10-panel-before-*`, `W10-panel-after-*` |

## W11. Club page: plain headings, meeting sentence once

Sizes shown: 1280 and 390, light and dark (`W11-club-same`); 1280 and 390, light (`W11-club-own`).

What changed: the section headings no longer have a bar on the left and no longer repeat the club's name ("About", "When and where", "Contact", "Clubs nearby"), and a club whose description is the same sentence as its meeting sentence says it once, in "When and where", with the About section and its menu link left out.

- `W11-club-same-*`: a club whose description repeats its meeting sentence (About is gone).
- `W11-club-own-*`: a club with its own description (About stays, with the new plain heading).

The section's accessible name still carries the club's name. The page the server writes before any script uses the same shorter headings.

## W12. Clubs rows and search hint

Sizes shown: 1280, 820 and 390, light and dark (`W12-clubs-*`).

What changed: the search field shows "Town, ZIP or club name", a club with no meeting times shows one gray line "Meeting times not listed yet" in place of the longer words, and "Know when a club meets? Open its page and press Suggest an update." appears once under the count line.

## W16. State champions: fuller card, one decade menu

Sizes shown: 1280, 820 and 390, light and dark for the card (`W16-card-*`); 1280 and 390, light and dark for the finders (`W16-finders-*`).

What changed: the reigning champion card puts the photo at the left edge at 150 px wide with the number of titles and their years beside the name and a "Next championship" row when an upcoming championship is listed, and the year menu plus the row of decade chips became one "Jump to a decade" menu.

## Not verified, or worth knowing

- The Clubs pictures show the list without a map, because the picture setup has no map key. The map was not part of any of these changes and was not looked at.
- Nothing here was looked at on a real phone. The 390 pictures are a phone sized window.
- The photo in the champion pictures is a drawn stand-in. Where a champion has no photo the card shows the trophy tile at the same width.
- On windows narrower than 360 px the champion photo is 96 px wide, so the name has room; at 360 px and wider it is 150 px. No sideways scroll was found at 320 and 390 on any of the changed pages, light or dark.
- "Next championship" shows only the soonest championship the page already lists, and only on the first card.
- The club editor's small preview of a directory card still uses the old words for a club with no times. The worklist did not name it.
- Where the older initials appear in the quoted bylaws text, they are left as adopted.
- If the Bylaws switch `governanceTidy` is ever turned off, the new initials line is not drawn.
