# Clubs on a phone and the header bar: before and after

Two changes, each behind a switch that stays off. These pictures were taken with the switch on in a test build and compared with the same build with the switch off. The code is on branch `claude/ov-clubs-header`.

All pictures come from the test site with its sample clubs. The map in the phone pictures is the test build's stand-in map (flat paper color and pins), not the real Google map.

## W19. Clubs on a phone opens on the list (`clubsListFirst`)

Below 640 px wide, the Clubs page opens on the list.

- Row one: the search field and "Near me".
- Row two: "List" and "Map" chips, and at the right one menu button. It reads "A to Z · Filters", or "Nearest · Filters" once Nearest is chosen, and counts filters that are on ("A to Z · Filters · 1 on").
- The menu opens a sheet called "Order and filters" with the two orders (A to Z, Nearest), the field's help sentence about places and the device's position, then the region and "say so themselves" filters, with Clear and Done.
- "Map" shows the map under the same two rows, tall enough to fill the room above the tab bar (at least 20 rem). The map is drawn only while Map is chosen. Pressing a pin goes back to the list at that club's card, marked and with the focus on it.
- "Press Near me, or type a place" shows only when Nearest is chosen and no place is set. Choosing Nearest with no place leaves the list A to Z and shows that line. A place typed or found orders the list nearest first and removes the line.
- The footer's "Club map" link (`/clubs#map`) opens the Map view.
- From 640 to 1023 px and on wide screens, nothing changes.

Small differences from the mockup: the chip that is chosen also shows a check mark, as the other chips on the site do. The search field's label is kept for screen readers and the "?" Help mark beside it is not drawn in the one row, so its sentence lives in the menu.

| What | Light | Dark |
|---|---|---|
| Before: today's phone page | `W19-before-390.png` | `W19-before-dark-390.png` |
| Before: "Show the list" pressed | `W19-before-list-raised-390.png` | `W19-before-list-raised-dark-390.png` |
| After: opens on the list | `W19-after-list-390.png` | `W19-after-list-dark-390.png` |
| After: Map chosen | `W19-after-map-390.png` | `W19-after-map-dark-390.png` |
| After: Nearest chosen, no place | `W19-after-nearest-390.png` | `W19-after-nearest-dark-390.png` |
| After: menu open | `W19-after-menu-390.png` | `W19-after-menu-dark-390.png` |

### The blank map on small screens

I looked for anything that could leave the map area blank on a phone and found nothing that does in the code or in the test build. In the new Map view the map's box has a fixed height of its own and the map is made only after that box is on the page, so it is never made inside a box with no size. I could not check this with the real Google map. See "Could not verify".

## W34. Header without Champions (`headerNoChampions`)

With the switch on, the bar reads Tournaments, Clubs, Scholastic, News, Membership, About, then Search, Log in and Join. Nothing else in the bar moved. The home page's tall header, which lists the same sections under its logo, drops Champions too so the bar reads the same everywhere. On the champions pages the bar marks About, the section those pages belong to.

Gap from the end of About to the start of Search, measured in the test build with the switch on:

| Window | Gap | Needed |
|---|---|---|
| 1024 | 130 px | at least 12 px |
| 1280 | 68 px | at least 21 px |
| 1440 | 68 px | at least 21 px |
| 1536 | 68 px | at least 12 px |

No two controls in the bar overlap at any of the four widths, and the row does not scroll sideways. At 1024 the association's name is hidden in the bar, as it was before.

Where State champions is still linked, so no page is left without a way to it:

- The footer's Play column, on every page that has the site footer (`W34-after-footer-1280.png`).
- The phone Menu sheet and the 820 px drawer, which list it after News on their own (they do not use the bar's list, so they are unchanged).
- The governance pages (Board, Bylaws, Minutes, Annual meeting): a side list on wide screens and a row of tabs on narrow ones, both with "State Champions" last.
- The Home page's champions band, where the Home page shows it.
- The newer About pages' own tabs, only once `aboutChampions` is on. That switch is off today, so that tab is not there yet. If you want a Champions tab on the About pages when the bar drops it, turn that switch on with this one.

I did not add it to the About menu, as asked (`W34-after-about-menu-1280.png`).

| What | Before | After |
|---|---|---|
| Bar at 1024 | `W34-before-bar-1024.png` | `W34-after-bar-1024.png` |
| Bar at 1280 | `W34-before-bar-1280.png` | `W34-after-bar-1280.png` |
| Bar at 1440 | `W34-before-bar-1440.png` | `W34-after-bar-1440.png` |
| About menu at 1280 | `W34-before-about-menu-1280.png` | `W34-after-about-menu-1280.png` |
| Footer at 1280 | `W34-before-footer-1280.png` | `W34-after-footer-1280.png` |

## Could not verify

- The real Google map on a real phone. The test build has no maps key, so the pictures show the stand-in map. Please open `/clubs` on a phone with the switch on, press Map, and check that the map draws and that moving it with one finger scrolls the page and two fingers move the map.
- Near me with a real device position. The browser tests set a place through the address (`?near=70808`) and by typing, not through the phone's location prompt.
- The header in dark mode and at 1536 were measured by the tests but not photographed. The pictures above are light.
- Windows from 640 to 1023 px were checked only by the existing tests, which pass unchanged.
