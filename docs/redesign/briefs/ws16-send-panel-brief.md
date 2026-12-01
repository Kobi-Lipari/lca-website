# Who gets it: the choice of audience apart from the Send, and past members. The lead's note and the work

Saturday, November 28, 2026. This note is the brief. Build the least that is right, with its tests, and stop.

## The owner's decisions (decision 86)

Pull request 163 merged today at 3:09 PM UTC (`54c96cb`): the Send's question has a tick box, "Also send to members
whose membership has ended", and an "Extra addresses" box for an LCA admin and the president, with the number read from
the server. The owner, K, then wrote, in the words:

- "maybe we should change the text or design of the "Send to XXX people" button to reflect this functionality and design and not scare people into thinking it just immediately sends."
- "Maybe the 149 people will get it thing should be interactable to add more, maybe a plus button on the right of insdie of it? what do you think would look good to make our visuals plainly show that they can add more without them risking going into sending?"
- Offered three designs, and whether accounts that never had a membership should be included, the answer was: "Include the account but never a member people too because they were past members on other systems. 1"

Design 1, as offered to the answer: an "Add people" button beside the count, "149 people will get it  [+ Add people]", in the
plain outlined style so it clearly is not the gold Send. It opens a small window, "Who gets it", holding the tick box,
the extra addresses and a "Done" button, and no Send. The count beside it updates. The gold button becomes "Review and
send", and its window shows the summary ("149 members, 72 whose membership ended, 2 extra addresses") with a "Change"
link. On production now: 157 members active, 72 expired, 27 with membership status 'none' (an account, never a member
here).

## What to build

A. Past members. The tick box covers every member whose membership is not active now: status 'expired' AND status
   'none' (read functions/utils/mail/lists.ts: memberOf, ENDED_MEMBER, the guest rule and the list's address rule; keep
   every other rule exactly). Its label becomes "Also send to past members", with a one-line hint under it: "Everyone
   with an account here whose membership is not active now." The request field may keep its name (`alsoEnded`) so the
   contract and the API do not move; its comments and the record say what it now takes in. Server and page tests move
   to the new rule; a 'none' member who chose out, stopped optional mail or is on the do-not-send list is still left
   out; a guest is still left out.
B. Who gets it, a window of its own. In the CountCard area ("149 people will get it", src/areas/admin/newsletter/
   CountCard.tsx, and wherever the phone's sheet "What members will get" shows the count), add a button "Add people"
   with a plus icon (lucide `Plus` or `UserPlus`, aria-hidden, the text is the name), outlined, the size and focus of
   the page's other secondary buttons, at least 44 by 44 pixels. It opens a dialog titled "Who gets it" (the page's
   own dialog component, as SendQuestion uses) holding: the list's line ("The LCA newsletter list: 149 people"), the
   tick box, the extra addresses box (only for an LCA admin or the President seat's holder, as now), the number as the
   server reads it for the choice, and one button, "Done". No Send in it. Escape and Done close it and keep the
   choice. The count card then reads the chosen total ("212 people will get it") and, under it, what was added in a
   short line ("149 on the list, 72 past members, 2 extra addresses"). The choice is kept while the page is open, is
   cleared when a send is made or the page moves to a fresh letter, and is never saved anywhere. Behind the same switch
   `mailSendWiden` (on): with it off, no "Add people" and the page is as before 163.
C. The gold button reads "Review and send" (the bar, the phone sheet, and any other place that drew "Send to N
   people" as the button that opens the question; not the question's own final button). Its accessible name says it
   opens the review. The question ("Send to 212 people?") no longer holds the tick box and the address box: it shows
   the summary line of B and a "Change" button that closes it and opens "Who gets it". Its final button stays "Send to
   212 people". The rule that Send waits while the number is read stays, now on the question's button and on "Done"
   showing the new number.
D. Words. Every new or changed sentence goes in notes.md under "New words, for K", with where it shows: plain, no
   "we", no dash, nothing about how the page is built or where a control sits. Help's last card and any card that says
   who gets the newsletter or names the button by its words is made true.
E. Access: the dialog's title, focus moves into it and back to "Add people" on close; the count's change is said to
   a screen reader once (a polite live region, as 163 did); errors as text beside the control; nothing by colour
   alone; 320 pixels wide and raised text read from the classes; the phone sheet keeps working.
F. Unchanged, each held by a test: who may send; extras only for an LCA admin or the president (server 403 stays);
   each address once; the three marks; the count equals what is sent; one newsletter at a time; a letter sent once;
   the tests ("Send a test to me"); the scheduled-jobs worker; with the switch off the page is as before 163.

## Tests first

Write each test before its code and see it fail for the right reason. Move the existing tests of 163
(test/unit/admin-newsletter-send-question.test.tsx, test/unit/admin-newsletter-send.test.tsx,
test/integration/newsletter-page-send-audience.test.ts, newsletter-page-send-edges.test.ts) to the new places; do not
weaken them. Find every test that reads the words "Send to" on the bar's or the sheet's button (git grep in test/;
admin-newsletter-bar*, -sheet, -send*, -help, record tests) and move each to "Review and send". Integration: a 'none'
member is in the past members' send and count; a guest is not; each mark still leaves out. Unit: "Add people" drawn
only with the switch on, opens "Who gets it", Done keeps the choice, the card's total and line, "Review and send"
opens the question with the summary and "Change", the choice cleared after a send, the media manager sees the tick box
and no address box. Made-up people and addresses (the tree's .test.lca form, as 163's tests use).

## Lessons that have each cost a full check

- `test/unit/routes.test.ts` counts handler files (110; no new handler file here).
- `test/unit/api-split-modules.test.ts` and its fixture pin src/areas/*/api.ts exports.
- `test/unit/goldText.test.ts` names lines of some TSX files by number; `raw-colours.test.ts` counts classes per file;
  `base-components-scope.test.ts` counts uses; `no-rotation.test.ts` lists timers; `mail-newsletter-layout.test.ts`
  and `mail-step3-words.test.ts` list files. A new component file may need to be named in such lists.
- `test/unit/redesign-status-ws09-u-reload.test.ts` pins the case count of `auth-first-draw-guard.test.tsx`.
- Record tests ban words about how work is made, 24 hour times, a time in a range without AM or PM on each end, a date
  without its weekday, any dash, a pronoun for a person, and "we"; some record tests read button words from the source.
- A page test whose stand-in has no `seats` list throws in `holdsPresidentSeat`.
- When the items are green, run ONCE the whole unit suite (`npm test`), since pins are found no other way.

## Never

- THE REPOSITORY IS PUBLIC. No request to any outside service. No secret set, read or printed. Nobody commits,
  stages, unstages, stashes, checks out or resets. No person's name or real address in any file. No word about how
  the work was made or by what.

## For the record stage

One block, "#### WS16 part two: who gets it, apart from the Send, and past members", directly after the block "#### WS16
part two: the Send can reach members whose membership has ended, and extra addresses" and before "### WS16 decisions",
in that block's form. Its opening paragraph quotes the three sentences above exactly, names decision 86, and records
that pull request 163 merged as `54c96cb` on Saturday, November 28, 2026 at 3:09 PM UTC and was live by 3:11 PM UTC.
Older sentences this change makes untrue (163's tick box covering 'expired' only; its controls on the question; the
button's words) get one dated sentence appended, old words kept. Its own record test in the form of
test/unit/redesign-status-ws16-p2-send-audience.test.ts. The choices for the pull request: (1) the new words as written,
or other words; (2) the choice kept while the page is open, as built, or cleared each time "Who gets it" closes.
