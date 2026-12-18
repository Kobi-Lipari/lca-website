# Membership: one chooser, one button (work list entry W23)

Before and after pictures of the Membership page and of the first screen of the join form, at 390, 820 and 1280 wide, light and dark. "Before" is the current main build. "After" is the `claude/ov-membership` build with the new `membershipChooser` switch turned on (it is off in the code).

Files: `W23-before-<width>-<light|dark>.png` and `W23-after-...` for `/membership`; `W23-join-before-...` and `W23-join-after-...` for `/join?tier=adult`.

## What changed

- Signed out, the four tier cards become one group of selectable rows. Adult is chosen at the start.
- On a phone each row shows the name, who it is for, and the price at the right. The page is about 600 px shorter at 390 (2,908 against 3,518 px).
- From 640 px the four stay as cards with their full description and price (two across, then four across from 1024 px). No card has its own Join button.
- One gold button under them names the choice and the price ("Join as Adult, $15") and follows the choice. It opens step 1 of the join form.
- Under the button: "About 2 minutes. Have your US Chess ID ready if you have one." and "Already a member? Renew".
- "Member benefits" and "How membership works" follow, as they were.
- The "Join as Adult / Start" page is no longer on the way. `/join?tier=adult` opens step 1 ("About you") as well. What the start page said now sits under the membership line on step 1. `/join` with no tier keeps its chooser.
- A signed-in member's choice is not changed.

## What could not be verified

- The pictures come from a static build with no server, so everything signed in, and the real payment, was not seen. The path to payment was not walked on a preview with a test card.
- The browser specs (axe and the Membership and join specs) were not run here. Only unit tests, type checks and lint were run.
- Dark mode: the unselected radio circles look dim on the dark card. This is the same radio style the signed-in choice already uses. It was not measured.
- No 320 px picture. At the three widths shown the page has no sideways scroll.
- At 1280 the page is about 80 px taller than before, because of the button and the two lines under the cards.
