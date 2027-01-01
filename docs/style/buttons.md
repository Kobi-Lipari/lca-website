# Buttons and links

Every button on the site plays one of three roles. The role is chosen by what
pressing it does, not by where it sits. Gold always means "this step commits
you", so a visitor can find it without reading.

## The three roles

| Role | Look | Use it for | Code |
| --- | --- | --- | --- |
| Commit | Gold fill, navy words | Join, Renew, Register, Give, Pay | `<Button variant="commit">` |
| Do | Navy fill, white words | Search, Send, Log in, Find clubs, Save | `<Button variant="do">` |
| Other | White fill, outline | Back, Cancel, Directions, Share, Details | `<Button variant="outline">` |

The older name `variant="gold"` still draws the commit button, so pages that
already use it keep working. New code says `commit`.

Gold is the one color that must not appear as a fill for anything else. A
selected tab or view switch is not a commit, so it is not gold.

## One gold button per screen

Below the header and the footer, a page shows at most one commit button. If two
things on a page both look like the main step, one of them is not a commit:

- A "Send" or "Contact us" button is a Do (navy) or Other (outline).
- A "View" or "Details" button is Other (outline), even next to a "Register"
  button for the same event.
- A button that only opens a form is a Do. The button inside the form that
  finishes it ("Join as Adult, $15", "Pay $100.00") is the commit.

A commit button names what it does, and when money moves it names the amount:
"Pay $100.00", "Give $25".

The header and the footer keep their own Join and Donate buttons. They are not
counted.

### Pages that may show more than one

Some pages are a list of things you can commit to, and each row has its own
Register button. These are listed, with the most each may show and the reason,
in `test/a11y/one-gold.spec.ts` (`SEVERAL`). An entry must be needed: the test
fails when a listed page no longer shows more than one. Today the list holds one page:

- Tournaments, two: the banner for the next event and that event's row.
  The one event row (work list W21) will replace this.

## Links

- A link inside a sentence is underlined, always, in ink. Use `TEXT_LINK` from
  `src/lib/brand.ts`. A link that shows only on hover cannot be found by
  touch.
- A link that is a whole line (a menu entry, a card title) needs no underline.
- The gold arrow link ("See all tournaments →") is for the last line of a
  list that continues on another page. It is not used inside sentences, and it
  is not used for a button on each row; a row's "Details" is an underlined ink
  link or an outline button.

## How it is held

- `test/a11y/one-gold.spec.ts` counts the gold buttons and links that are
  shown on each public page, at 390 and 1280 pixels, outside the header and
  the footer, and fails above one (or above the number listed for the page).
  It reads the fill as drawn, so a button styled by hand is counted too.
- `test/a11y/links-underlined.spec.ts` fails when a link that sits in a
  sentence is drawn without an underline.
- `test/a11y/public-pages.ts` lists the pages. Add a new public page there.
- `test/home-lighter/home-lighter.spec.ts` holds the same two rules for the
  Home page visitors see, which the builds above do not draw. Home shows one
  gold button, "See the event". Its membership band is navy
  with one white button, "Choose a membership" (the `homeOnce` switch); with
  that switch off it has a navy Join.
