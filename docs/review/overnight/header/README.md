# Header, menus and tab bar: before and after

Pictures for four changes on the code branch `claude/ov-header`. "Before" is the current main build, "after" is that branch. Both were built with the switches the site ships with today (the new header and footer, the lighter home page, the guided join path and so on), served on this machine with the seeded test data, and taken at twice the pixel density. The only switch that differs is `tabBarHome`, which is new, ships off, and is on in the after build so the tab bar can be seen.

## W01. Header: stop About and Search overlapping

What changed: the champions link in the top bar reads "Champions", the gaps between links are 4 px smaller, and the row no longer squeezes its links under Search, so About's arrow shows with about 21 px before Search.

- `W01-before-1280.png`, `W01-after-1280.png`: the bar on the Clubs page at 1280 wide.
- `W01-before-1024.png`, `W01-after-1024.png`: the same at 1024. The association's name hides here (the row cannot hold both), as it did when the row was too full; before, the name stayed and Membership and About ran under Search.

Not pictured: dark mode (the bar is the same navy in both) and phones and tablets (they draw a different bar, unchanged).

## W05. Sponsor and Run a tournament links in menus and footer

What changed: "Become a sponsor" is under Donate in the About menu and the first row of the More group in the phone Menu sheet (with a handshake icon), and "Run a tournament" is in the footer's Play column.

- `W15-before-1280-about-menu.png`, `W15-after-1280-about-menu.png` (and `-dark`): the About menu at 1280 (also shows the W15 change).
- `W05-before-390-menu-sheet-more.png`, `W05-after-390-menu-sheet-more.png` (and `-dark`): the phone Menu sheet scrolled to the More group.
- `W15-before-820-drawer.webp`, `W15-after-820-drawer.webp`: the tablet drawer at 820, which holds the same rows (scrolled to the top; the More group is in the same picture).
- `W05-before-1280-footer-play.png`, `W05-after-1280-footer-play.png`: the footer's Play column at 1280.
- `W05-before-390-footer-play.png`, `W05-after-390-footer-play.png`: the same column opened on a phone.

## W07. Phone tab bar: Home and Scholastic

What changed (behind the new switch `tabBarHome`, off): the bar has five tabs, Home, Tournaments, Clubs, Scholastic and Menu, and signed in the fourth tab is My LCA; Log in stays the top button of the Menu sheet.

- `W07-before-390.png`, `W07-after-390.png` (and `-dark` for the after and before): signed out at 390.
- `W07-before-320.png`, `W07-after-320.png`: signed out at 320, where every label stays on one line.
- `W07-before-390-signed-in.png`, `W07-after-390-signed-in.png`: signed in (a test member).
- The tab bar is not drawn from 768 wide up, so there is no 820 or 1280 picture.

## W15. About menu: first row opens About LCA

What changed: the first row of the About menu reads "About LCA" and opens `/about` (it read "Governance" and opened the Board page); in the phone sheet the About row opens `/about` too.

- `W15-before-1280-about-menu.png`, `W15-after-1280-about-menu.png` (and `-dark`): the menu at 1280.
- `W15-before-390-menu-sheet.png`, `W15-after-390-menu-sheet.png` (and `-dark`): the phone sheet. The row already read "About LCA" here, so the two pictures look alike; only where the row goes changed (`/about` now, the Board page before), which a picture cannot show.
- `W15-before-820-drawer.webp`, `W15-after-820-drawer.webp`: the tablet drawer at 820.

This changes what decisions 121 and 125 chose (one "Governance" row, and the About tile going straight to it): name them if this is merged.

## What could not be checked

- Real phones and a real touch screen. The 320 and 390 pictures are a desktop browser at those widths.
- The live site's own data and fonts: the pictures use seeded test data, so lists differ from the live site.
- Not every browser spec in the repository was run. Run: the nav, nav-edges, nav-bars-edges, header-center, masthead-header, masthead-hit-areas, footer-edges, masthead-footer, about-tabs, dock, signed-in and signed-in-edges specs on the a11y-on, a11y-off and a11y-masthead builds, and the new navy-header and navy-tab-bar specs on a new build (`a11y-navy`). The CI split of the others was not run here.
- The a11y-on build shows the older header, not the navy one the site ships; the header's overlap is therefore tested only on the new `a11y-navy` build.
