# The count card on one row. The lead's note and the work

Saturday, November 28, 2026. A small change; build the least that is right, with its tests, and stop.

## The owner's decision (decision 87)

Pull request 164 merged today at 7:39 PM UTC (`f5fb7a5`). Its count card (src/areas/admin/newsletter/CountCard.tsx)
draws "149 people will get it" and, beside it in a wrapping row, "Add people"; in the side card the sentence is long
enough that "Add people" drops to a second line, making the card taller. The owner, K, wrote, in the words: "I dont
like how  the add people buitton is below the 149 people will get it thing making it taller now and pushing the other
sections above up. Instead lets just change it to the people symbol and the 149, and then the add people button
alongside it." Offered three forms, the choice was 1:

"The icon and the number on the left, Add people on the right. Screen readers still hear the full "149 people will get
it", and hovering the number shows the same. The short line of what was added ("plus past members and 2 extra
addresses") appears only after you've added someone, so the card is only taller when it has something to tell you."

## What to build

1. With `mailSendWiden` on (as it ships) and a number to show, the card's first row is one row that does not wrap at
   the side card's width or the phone sheet's: the people icon and the number in bold on the left ("149", or "212" for
   a widened choice, `toLocaleString('en-US')`), "Add people" on the right, both centred on one line (`items-center`,
   `justify-between`, no `flex-wrap` on that row; let the number shrink before the button wraps). The full sentence
   ("149 people will get it", "1 person will get it") stays the accessible text: a visually hidden span (the tree's
   `sr-only`) inside the same `role="status"` element, and the visible number `aria-hidden`. Hovering or focusing the
   number shows the same sentence (a `title` on the number's element is enough; do not add a tooltip library).
2. The added line (addedLine, countLine.ts) shows under the row only when something was added; when nothing is, no
   line and no space for one.
3. While the number is read ("Counting the people who will get it") or could not be read (its sentence), keep today's
   words in full: those are not a number. Keep "Add people" beside them on the same row where it fits.
4. With `mailSendWiden` off, the card is exactly as before pull request 163 (the sentence, no button). The phone
   sheet's line ("What members will get") follows the same rule wherever it draws the count and "Add people".
5. No other change: the window "Who gets it", the question, the Send, the server, words elsewhere.

## Tests

Tests first, seen failing for the right reason, in test/unit/admin-newsletter-who-gets-it.test.tsx or the card's own
test file: the visible text is the number; the accessible name of the status is the full sentence; the title holds the
sentence; no added line when nothing is added and the line when something is; the reading and failed states keep their
words; the switch off draws the old sentence. Move any test that read the visible sentence; never weaken one.
`test/unit/goldText.test.ts` and `raw-colours.test.ts` count classes and lines in some files; run them.

## Record

No new block. In REDESIGN_STATUS.md, in the block "#### WS16 part two: who gets it, apart from the Send, and past
members", append one dated sentence at the end of its bullet about the page (or the nearest bullet that describes the
count card), in that block's dated-sentence form: "Changed on Saturday, November 28, 2026, by decision 87: ..."
quoting nothing of the beyond what fits, saying what the card now shows. Keep that block's record test
(test/unit/redesign-status-ws16-p2-send-panel.test.ts) green; if it pins the old visible sentence, make it follow the
source with a comment naming decision 87.

## Checks before done

Both type checks; eslint on every changed file; each touched test file alone; test/unit/admin-newsletter-who-gets-it,
admin-newsletter-send, admin-newsletter-sheet, admin-newsletter-page, goldText, raw-colours, base-components-scope;
every record test in one command; and ONCE the whole unit suite (`npm test`).

## Never

THE REPOSITORY IS PUBLIC. No request to any outside service; no secret set, read or printed. Nobody commits, stages,
unstages, stashes, checks out or resets. No person's name or real address in any file. No word about how the work was
made or by what. Plain language, no dash, no "we", no pronoun for a person, a weekday on every date, "7:00 PM" style
times with UTC.
