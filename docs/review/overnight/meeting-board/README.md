# Annual meeting and Board: before and after

Whole-page pictures at 390 and 1280 pixels wide, in light and dark. "Before" is the site as it stands on the main branch; "after" is the code branch `claude/ov-meeting-board`. Both were drawn from the same build settings and the same made-up answers, so the only difference is the change.

## What changed, in plain words

**Annual meeting (`/meeting`).** The "Next meeting" card is as it was (date, time, place or link when set in Admin, the "Held each year in early September..." sentence when not). Under it are three short cards, "Who can come", "What happens" and "How to join", and a row that names the newest minutes and opens the Minutes page. The words of the three cards are a draft and are all in one small file, `src/pages/annualMeetingWords.ts`. They use only what the site already says elsewhere and add no rule, quorum, date, fee or procedure. **The owner must read them before this goes live.** There is no "Email me the date" button and no switch.

**Board and regions (`/governance/board`).** Every officer and regional representative is now the same card with a 72 pixel picture, letter tile or open seat tile. The President's card is first and runs the full row, with a picture of the same size. Nobody's picture or tile changed: a person who showed a photo still does, and a person with a letter tile still has it. The cards after the President pair up two to a row; when one is left over it runs the full row (the page's existing rule), which differs a little from the mockup, where the last card sat alone at half width.

## Pictures

Names are `<page>-<before or after>-<width>-<light or dark>.webp`.

- `meeting-no-date-*`: the meeting page with no date set.
- `meeting-date-set-*`: the meeting page with a date, time, place and link set (made up).
- `board-*`: the board as the test data has it (one officer and one representative named, the rest open seats).
- `board-with-photos-*`: a board with the President named with a photo and a short bio, some people with photos, some with letter tiles, some seats open (made up names, a drawn stand-in portrait).

## What could not be verified

- Pictures were drawn from builds served from files with the data stubbed in the browser, not from the live site or its database, so real photos, real minutes titles and real board members were not seen.
- Dark mode and 390 wide were checked by eye on a few pictures and by the automated accessibility specs listed in the code branch's results; the whole set was not read line by line.
- No printed or screen reader check beyond the automated rules.
