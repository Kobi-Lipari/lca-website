# The newsletter's Send: members whose membership has ended, and extra addresses. The lead's note and the work

Saturday, November 28, 2026. This note is the brief. Speed matters: the owner is waiting. Build the least that is
right, with its tests, and stop.

## The owner's decision (decision 85)

The Newsletter page's own Send is live since 4:05 AM UTC today (pull request 155). It goes to the LCA newsletter
list: members whose membership is active and who have not chosen out. The owner, K, wrote today, in the words:

- "I may want to add a excel list onto it and even include people whose memberships are not currently active but were"
- "stop all work and do this now. do 1 and also allow adding of extra emails to it like the group email page does."

"1" is this offer, put up for decision just before: "Include lapsed members: a tick box on the Send question, such as 'Also send
to members whose membership ended in the last 12 months'." K did not choose a number of months. So this changes K's
earlier rule that the newsletter is for active members only: the person sending may now widen one send.

## What to build

A. The Send's question (the dialog after "Send to N people", `src/areas/admin/newsletter/SendQuestion.tsx` and the
   hook `useSend.ts`) gains two controls. Both start off and empty, and with both untouched a send is exactly
   today's send, to the byte on the server.
   1. A tick box: "Also send to members whose membership has ended". It adds every member who had a membership that
      is not active now (use the tree's own meaning of that: read how membership status is stored and how Group
      email's audience filter names a membership that has ended; no cut-off in months in this version), and who has
      not chosen out of the newsletter.
   2. A box for extra addresses, "as the Group email page does": read `src/pages/AdminEmailPage.tsx` (its
      `extraEmails`, how typed addresses are added, shown and removed, and its words) and
      `functions/api/admin/campaigns.ts` (`extraEmails`, `MAX_EXTRA_EMAILS = 200`, trimmed, lower-cased, de-duplicated,
      its 400 and that sentence). Offer the same on the question: the person pastes or types addresses (commas, spaces
      or new lines between them, so a column copied from a spreadsheet works), each is checked to be an address, shown
      so it can be removed, the same limit and the same sentence for one over.
   The number in the question and on its Send button is the true number for what is chosen, de-duplicated, with
   everyone the rules leave out already left out. It is counted by the server with the same code the send uses, and
   the question says plainly what is included, in the page's own style. While the number is being read, the Send in
   the question cannot be pressed.
B. The server, `functions/api/admin/mail/newsletter/issue/send.ts` and what it calls (`createLetterCampaign` and the
   list's reading): the body may carry `alsoEnded?: boolean` and `extraEmails?: string[]` (names are yours to fit the
   tree; add them to the endpoint's zod contract). Recipients are the list as today, plus, when asked, the members
   whose membership has ended, plus the extra addresses; one address is sent to once, whichever way it came in; the
   engine's gate applies to every one of them as it does today (on the do-not-send list, a spam report, or chosen
   out of this list: left out and not counted). An extra address that is no member gets a contact row the way a
   test's address does, so its unsubscribe link and its email choices page work. The audience is fixed when Send is
   pressed, as today, so the scheduled-jobs worker that finishes a send needs no change; prove that with a test of
   the sweep finishing a widened send.
   The count the question shows comes from the server too: extend an existing newsletter handler (the Send's own
   handler with a "count only" request, or the existing read of the list's count) rather than add a handler file.
   What was chosen is kept with the send so that "Your last newsletters" and the activity log can say it in numbers
   (how many by each way); no address is ever written to a log.
   Prefer no migration (the campaign row already keeps its audience filter or its look as JSON; use what is there).
   If a column is truly needed, stop and write why in notes.md: the next free migration number is 0074.
C. Unchanged, each held by a test that exists or one you add: who may send; one newsletter at a time; a letter is
   sent once; a letter needs a subject and words a person wrote; the refusals' words; Group email's own tab and its
   audience; the newsletter tests ("Send a test to me"); everything with both controls untouched.
D. Words. Every new word a person reads goes in notes.md under "New words, for K", with where it shows. Plain
   language: no "we", no dash, nothing about how the page is built, no word that says where on the page a control is.
   "US Chess" never its initials. Help's cards: if a card speaks of who gets the newsletter, make it true.
E. Access: every control has a visible label tied to it; errors are text beside the control, said to a screen
   reader (the page's own way); the dialog's focus order holds; touch targets as the page's other buttons; nothing
   told by colour alone; works at 320 pixels wide and at raised text as the question does today.

## Tests first

Write each test before its code and see it fail for the right reason. Integration, in the harness's style
(`test/integration/newsletter-page-send*.test.ts` are the models): the body's new fields against the contract; who
receives for each choice (list only; with ended members; with extras; both), each address once; a member who chose
out, an address on the do-not-send list and a spam reporter left out of every choice and out of the count; an extra
address that is already a member, in any letter case; 201 with the right total; one over the limit and a text that
is no address refused with their sentences and nothing written; an extra address's unsubscribe link works; the
sweep finishes a widened send in the navy look; both controls untouched gives rows and mail identical to today's.
Unit, in the style of `test/unit/admin-newsletter-send*.test.tsx`: the two controls, their labels, the count read
again on each change, Send disabled while it reads, the chips and their removal, the errors, the request the page
sends. Use made-up people and addresses under example.com.

## Lessons that have each cost a full check

- `test/unit/routes.test.ts` counts handler files (110; no new handler file here, so it must not move).
- `test/unit/api-split-modules.test.ts` and `test/unit/fixtures/api-added-since-split.json` pin every exported name
  and path of `src/areas/*/api.ts` and allow no unexported helper there.
- `test/integration/media-manager-officer.test.ts` and `media-manager-reach.test.ts` list the newsletter's handler
  files and their methods; a new method on an existing file must be in each list it belongs in.
- A new contract moves `test/unit/contracts-pending.ts` and the contract coverage tests.
- `test/unit/goldText.test.ts` names lines of some TSX files by number; `test/unit/raw-colours.test.ts` counts
  classes per file; `test/unit/no-rotation.test.ts` lists timers; `test/unit/mail-newsletter-layout.test.ts` and
  `mail-step3-words.test.ts` list files.
- Record tests ban words about how work is made, 24 hour times, a time in a range without AM or PM on each end, a
  date without its weekday, any dash, a pronoun for a person, and "we". Six record tests of the clubs work hold the
  handler count line of routes.test.ts by its figure.
- A page test whose stand-in for the signed-in person has no `seats` list throws in `holdsPresidentSeat`.
- Two long integration cases in `newsletter-page-send-tester.test.ts` name a 30 second limit; a case that sends to
  many addresses needs one too.
- When the items are green, run ONCE the whole unit suite (`npm test`), since pins are found no other way.

## Never

- THE REPOSITORY IS PUBLIC. No request to any outside service from any test, build or person. No secret or
  environment variable is set, read or printed. Nobody commits, stages, unstages, stashes, checks out or resets.
- No person's name or real email address in any file. No word anywhere about how the work was made or by what.

## For the record stage

One block, "#### WS16 part two: the Send can reach members whose membership has ended, and extra addresses", directly
after the block "#### WS16 part two: the page's own Send" and before "### WS16 decisions", in that block's form (an
opening paragraph, then bold-led bullets). Its opening paragraph quotes the two sentences above exactly, names
decision 85, says it changes the earlier rule that the newsletter is for active members only, and records, since no
record of it is on main yet, that pull request 152 merged as `4b47372` on Saturday, November 28, 2026 at 3:29 AM UTC
and pull request 155 as `1333919` the same day at 4:05 AM UTC, each live within five minutes. Its own record test in
the form of `test/unit/redesign-status-ws16-p2-send.test.ts`. The choices for the pull request: (1) no cut-off for
how long ago a membership ended, as built, or a cut-off in months; (2) the new words as written, or other words.

## Decided by the lead after the reviews (Saturday, November 28, 2026): the finish

The code is right (the last check says so). Four things are left, and then it is done:

1. THE SWITCH SHIPS ON. K asked for this "now", so `mailSendWiden` is `true` in `src/lib/features.ts`, with its
   comment made true (on; set it back to hide the two controls; the server's rules stay either way). Every test and
   list that holds it as held off moves to hold it as shipped on, the way `mailPageSend` was moved when the page's
   Send shipped on: `test/unit/features.test.ts`, `test/a11y/builds.spec.ts` (SHIPPED_ON keeps every name it holds
   and gains this one), `test/unit/redesign-status-ws02-step2.test.ts` (the count of switches, 48), and any record
   test that lists held-off or shipped switches (`redesign-status-ws09-switch-on-region-joined`,
   `redesign-status-ws16-p2-send` and others the whole unit suite finds). A test follows the source and names the
   later block in a comment; an older block's words never change. Page tests that turned the switch on by hand keep
   working; add one case that with the switch set back the question draws neither control.
2. THE EXTRA ADDRESSES BOX IS DRAWN ONLY FOR SOMEONE WHO MAY USE IT (the last check's finding 3). The server lets only
   an LCA admin or the President seat's holder add extra addresses. The page already knows both (the role, and
   `holdsPresidentSeat(seats)` in `src/areas/admin/roles.ts`): hand the question whether this person may add
   addresses, and draw the box only then. The media manager still gets the tick box. Tests first: the media manager
   sees the tick box and no box for addresses; an LCA admin and the president see both.
3. THE RECORD. Write `test/unit/redesign-status-ws16-p2-send-audience.test.ts` as the note's last part says, and name
   it in the block's Tests bullet in place of "owed to the next stage". Make the block true to items 1 and 2 (the
   switch ships on by the go-ahead "do this now"; who sees which control), mend the last check's nits 4 and 5 (the time
   features.test.ts was seen failing is 6:27 AM UTC; the sample address in the block must not be one the list leaves
   out; keep "Send to 155 people" clear of "pull request 155"), and list the choices: (1) switched on now, as built,
   or off until it is said; (2) no cut-off for how long ago a membership ended, as built, or a cut-off in months; (3)
   extra addresses for an LCA admin and the president only, as built, or for the media manager too; (4) an address
   the list's rule leaves out (the site's own domain and documentation names) is left out without a word, as built,
   or refused with a sentence; (5) Not now clears the added addresses, as built, or keeps them; (6) the new words as
   written, or other words.
4. Then: both type checks; eslint on every file changed in this finish; each touched test file alone; every record
   test in one command; and ONCE the whole unit suite (`npm test`), mending what it finds and running the failing
   files alone until green.
