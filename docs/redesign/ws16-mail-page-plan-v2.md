# WS16: one letter page, the plan (second version)

Read against `main` at `c6a052a` on Friday, December 4, 2026, with decisions 107 to 109 and `ws16-mail-page-plan.md`. Nothing is built. Decision 109 asks for this plan before any building: one letter page of one design for the newsletter, a letter to chosen people and a club tournament advertisement, reached from the leader's profile section, and how club representatives and organisers make an advertisement and ask LCA to send it. The choices at the end wait for an answer.

Settled by decision 109 and kept here: an "Email" page in the admin list, three tabs, no mail entries in the navigation bar, every leader's tools reached from their profile section, and the Media manager seat sees newsletter and announcement sends only.

## 1. What each kind of letter needs

| | Newsletter | Letter to chosen people | Club tournament advertisement |
| --- | --- | --- | --- |
| Who writes | LCA admins, the President seat, the Media manager seat | LCA admins, the President seat | LCA's senders; a draft may come from the event's club representative or organiser |
| Who checks before it goes | The sender | The sender | An LCA sender checks, may change anything, and sends |
| Who receives | The LCA newsletter list, plus Add people | Members picked by name and typed addresses | The LCA tournament email list, plus Add people |
| Templates | Starters, saved templates, past letters | Saved templates and past letters (choice 3) | The club tournament starter, made from the event's facts |
| Send later | Yes | No today (choice 3) | Yes |
| Test to own address | Yes | Yes | Yes, for the sender; the asker sees a preview (choice 6) |
| Rules today | One open letter; Stop while sending | Typed addresses for LCA admins and the President seat only | One in progress at a time, two per event at most, 12 hours apart on the list |

Facts behind the table, on `main`:

- Newsletter and advertisement: `requireListMailer`, the Newsletter page and `?kind=tournament` (`mailTournaments`, off). Starters in `domain/mail/letter.ts`.
- Letter to chosen people: Group email's "Specific people" tab, `requireMailer`, `POST /api/admin/campaigns` with hand-picked members only (decision 107 closed the old filter send).
- Asking: the "Ask LCA to announce this" panel on an event's Manage page, Details tab (195, `mailAsk`, off). Whoever may manage the event asks, with a subject and words in a plain editor, started from the event's facts. A request is asked, being written, sent, withdrawn or declined. The asker may change or withdraw it while it is asked. On the server, an LCA sender starts a letter from it, or declines it with one of four fixed reasons. The asker gets one email when it is sent; none when it is declined.
- Not yet usable: `functions/api/admin/mail/announce-requests.ts` answers 404 unless `MAIL_ASK_ON`, `MAIL_TOURNAMENTS_ON` and `MAIL_PAGE_ON` are all on, and `mailTournaments` is still off. No page shows an LCA sender the open requests: `getOpenAnnounceRequests` and `declineAnnounceRequest` in `src/areas/admin/api.ts` are called nowhere. The Requests list on the Newsletter page, owed after change E, was never built.

## 2. The way in: the leader's profile section

Today the profile is "My LCA" (`/dashboard`), with a tools card. The navigation bar also carries "Group email", "Newsletter", "Workspace", "Board inbox" and "My region's clubs" by role.

Proposed: one "Your tools" section at the top of My LCA, for every leader, before Profile. Each tool is one row: its name, one plain line saying what it does, and a count when something waits.

- An LCA sender (LCA admin, President seat, Media manager seat): "Email. Write the newsletter, a letter to chosen people, or a tournament advertisement." With "2 requests from clubs waiting" when there are any.
- A club representative or organiser: one row per event they run that can be announced: "Ask LCA to announce the Sample Winter Open." With its state: "Asked on Monday, December 7, 2026", "Being written", "Sent to 412 people on Thursday, December 10, 2026".
- The rows that exist today (Admin panel, Workspace, Board inbox, My region's clubs) move into the same section, with their own lines.

The account menu keeps one link, "My LCA". A first visit shows a short Help card on the section that names each row.

## 3. Options

### Option A (recommended): one letter page; tabs Write, Requests, Sent

The "Email" page has three tabs:

1. **Write.** The one letter page. Its first step asks "What are you sending?" with three cards: "The newsletter", "A letter to chosen people", "A tournament advertisement". The rest of the page is the same for all three, and changes only where the kind needs it.
2. **Requests.** Club requests to announce an event, oldest first. Open starts an advertisement from one, on the Write tab. Decline asks for a reason. The tab shows its count.
3. **Sent.** Every send, newest first, with Stop on one that is sending, then the Not delivered list.

The asker uses the same letter page in "asking" mode, reached from their row in My LCA or from the event's Manage page. Same editor, same email preview, the event's facts in the band. No list, no test and no Send. One button, "Send to LCA to check".

Why first: one page to learn for everyone; the asker writes in the very look the members will get; the tabs say plainly what is waiting.

### Option B: the tabs decision 109 names; the kind fixed by the tab

Tabs Newsletter, People, Sent. Newsletter holds the newsletter and, by a choice in its head, the advertisement, with the requests as a list inside it. People is the same letter page with the people picker. Sent as in A. The asker as in A.

Closer to the words of decision 109, but the advertisement and its requests sit inside a tab named for the newsletter.

### Option C: a list of letters, with "New letter"

No tabs. The page is a list of every letter (drafts, requests, scheduled, sending, sent), filtered by kind. "New letter" opens the one letter page at its kind step.

The most flexible, and the longest page at 390 pixels.

## 4. The letter page, as option A draws it

### At 1280 pixels

- Head: "Email", the saved line, Help, then the three tabs as one row of links kept in the address (`?tab=`).
- Write, first step: three cards in a row, each with a short line and "Start". The newsletter card says whose turn it is ("December 2026 is being written by Player Two").
- Write, the letter: a row "To" (the list's name and its count, the people picker, or the event step), then From and Subject. Under them the letter with Formatting, the Add menu and Bigger box. The email at the right. The bar at the foot: Pick a template, Send a test to me, Review and send.
- Requests: a table of event, club, asked on (with a weekday), by, and two buttons, Open and Decline.
- Sent: the history table, then the Not delivered list.

### At 390 pixels

- Head stacked; the tabs are three buttons in a row, each 44 pixels tall.
- Write, first step: the three cards stacked.
- Write, the letter: "To", From and Subject stacked; the letter the whole width; "See the email" in the bar beside "Pick a template", as the Newsletter page does today.
- Requests and Sent: one card per row, the buttons inside the card.

### The asker's view

- Reached from My LCA's row or the event's Manage page.
- The band shows the event; the subject and the words start from the club tournament starter.
- The bar holds "Send to LCA to check". After that, the page shows the state line, and "Change it" and "Withdraw it" while it is still asked.

## 5. How to build it

Behind one site switch, `mailOnePage`, shipped off and turned on in its own night change. No server rule changes but those choice 3 and choice 7 ask for. Each pull request under about 40 files.

- **A. Your tools on My LCA (about 15 files).** The section, its rows by role and their counts; the navigation bar entries go while the switch is on.
- **B. The Email page and Sent (about 20 files).** The shell with the three tabs, Sent with Stop and the Not delivered list; `/admin/newsletter` and `/admin/email` send there.
- **C. The one letter page (about 35 files).** The kind step; the newsletter and the advertisement as the Newsletter page draws them today; the letter to chosen people with the same editor and bar, sending through `POST /api/admin/campaigns` as today.
- **D. Requests and the asker (about 30 files).** The Requests tab; the asker's view of the letter page in place of today's panel; the decline email if choice 7 says so.
- **E. On, and retire (about 20 files).** The switch on; Group email's page, the old Ask panel and the old routes retired; the switch itself in a later change.

Order: section 6 first, on today's pages; then A and B in either order, then C, then D, then E.

## 6. Before the one page: requests on today's pages

Decision 109 turns `mailAsk` on in its own change. On `main` that change alone would show the asker a panel whose server answers 404, and leave no LCA sender able to see a request. So the asking path is finished on today's pages first, in two pull requests, and the switches go on together.

- **R1. The Requests list on the Newsletter page (about 15 files).** On the announcement kind (`?kind=tournament`), a "Requests" section above the chooser: each open request with its event, club, who asked and when (a weekday on the date), its subject, and three buttons.
  - "Open": shows the asker's subject and words, read only.
  - "Start from this": starts the announcement from the request, as `POST .../issue/start` with `from: { requestId, version }` already does. The sender edits it as any announcement, tests it, and sends or schedules it. That is the approval: nothing goes out until an LCA sender presses Send.
  - "Decline": one of the four fixed reasons, then the request closes and the asker sees the reason on the event.
  - A request already being written shows who started it, with a link to the letter.
  - Guard `requireListMailer`, as the endpoint has. Tests for each state and each refusal.
- **R2. The switches on, together, in the night window (about 6 files).** `mailTournaments` and `MAIL_TOURNAMENTS_ON`, then `mailAsk` and `MAIL_ASK_ON`, in one change, after R1 has merged. `MAIL_PAGE_ON` is on already. The browser builds test and the switch counts move with it. Reviewed on the live site after, as decision 109 says.

Order: R1, then R2. If the announcements are wanted before the requests, R2 can turn on `mailTournaments` alone first, and `mailAsk` a night later; the asker's panel never shows while its server is off.

When the one page comes, D moves this Requests list into the Requests tab, unchanged in what it does.

## 7. Choices waiting for an answer

1. The page.
   1. Option A: Write, Requests, Sent (recommended: one page to learn, and what waits is plain).
   2. Option B: Newsletter, People, Sent.
   3. Option C: a list of letters with "New letter".
2. The kind step.
   1. Three cards at the start of Write (recommended: the choice is made once and stays in view in the head).
   2. A menu in the head of the letter.
3. A letter to chosen people.
   1. Saved templates and past letters, no send later (recommended: no server change).
   2. Also send later (a server change to schedule a campaign).
4. Who may write to chosen people.
   1. LCA admins and the President seat (recommended: today's rule).
   2. Also the Media manager seat.
5. The asker's editor.
   1. The same letter page in asking mode (recommended: the asker sees what members will get).
   2. Today's plain panel, kept.
6. The asker's test.
   1. A preview on the page only (recommended: no mail leaves before LCA checks).
   2. A test to their own address.
7. When a request is declined.
   1. An email to the asker with the reason (recommended: they are told as they are when it is sent).
   2. The reason on the event only, as today.
8. Where the asker starts.
   1. Both My LCA and the event's Manage page (recommended: each place a leader already looks).
   2. My LCA only.
9. The switches for asking.
   1. `mailTournaments` and `mailAsk` on together, after the Requests list (recommended: the asker and the sender start on the same night).
   2. `mailTournaments` first, `mailAsk` a night later.
