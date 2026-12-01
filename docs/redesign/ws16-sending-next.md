# The first job: sending later, and how the sending tools fit together

Written on Monday, November 30, 2026, and finished on Tuesday, December 1, 2026, for the mail stream's new lead, by the outgoing lead, from a read that day of the decisions, the plans and the code on `main` (`f5fb7a5`). Every fact here names its source. Check each against the code before relying on it: plans written before the page was built name files that have since moved.

K's words that day: "the first thing I want it to prioritize is the scheduling stuff for the newsletter and the full scope of it replacing the group email or however we intend to handle the club reps sending ads for the clubs. Whether this is merging them or not."

Part 1 is decided and waits only on three small choices. Part 2 is a real choice of K's, open since Tuesday, November 24, 2026. Part 3 is the list to put to K. Part 4 is the order of work.

## Part 1. Sending later

### 1.1 What K has decided. Do not ask again.

- A person picks a day and a time; the time is Central time; the page says in words that the letter is scheduled and when; writing and testing go on until it sends; the time can be changed, the letter sent now, or "Do not send it", which makes it a draft again; on a phone too (decisions 26 point 2 and 51).
- One letter for everyone. Everyone who may send sees and may change the scheduled letter. While one is scheduled or sending, no second letter can be started or scheduled (decision 56, answer 3). K: "make sure that everyone with access to the newsletter can see and edit the actively shceduled one so we dont have multiple copiies going out".
- No test is forced. Send, Send now and Schedule never wait for a test (decision 56, answer 4). K: "do not force a test everytime". The manifest's older rule ("Send a test of this letter first", a `tested_at` column) is void; migration 0061 has no such column.
- A letter that cannot go keeps trying for 6 hours, then becomes a draft again and says so (decision 56, answer 8).
- It goes live as soon as it merges (decision 56, answer 7), on K's word for the merge.
- Group email's plain newsletter tab gets no scheduling (decision 52, point 5).
- Nothing repeats by itself. One letter at a time. When scheduling, the page offers the same place in the month and the same time as the last one sent, for example the first Monday at 9:00 AM (decision 88).
- A scheduled letter that nobody has changed since the last one sent is never sent. It is held and the page tells those who may send (decision 88). K: "be sure to not allow it to send when there were no edits of the previous send".
- The site sends it on its own within five minutes of its time (decision 88).

### 1.2 What exists

- **The plan:** `ws16-p2-plan.md`, checkpoint Q (lines 187 to 209) and section 6 (lines 255 to 276); `ws16-p2-manifest.json`, slices `ws16-p2-07` (the engine side) and `ws16-p2-08` (the page), read with their amendments. The switch pair is `mailLater` with `MAIL_LATER_ON`. The plan names `domain/mail/sendLater.ts`, `functions/utils/mail/later.ts` (`sendDueLetter`), `functions/api/admin/mail/newsletter/issue/schedule.ts` (POST and DELETE), a phase in `workers/daily-emails/src/index.ts`, four activity-log actions, `SendMenu.tsx` and `SendLaterPanel.tsx`.
- **The board K approved (round 16):** `canvas/boards/Newsletter-Page-4-Schedule.dc.html`; what it shows is written out in `rounds/2026-11-10/README.md`, lines 241 to 251.
- **The table:** `newsletter_issues` already has `send_at`, `scheduled_by`, `scheduled_at`, `link_check` and `held_reason` (`functions/db/schema.ts` 864 to 873; migration 0061). No code reads or writes them. Tests only hold that they exist and stay empty.
- **Helpers on `main`:** `lcaTimeToMs` (`domain/format/centralTime.ts` 35) turns a Central wall-clock time into an instant; `recordRun` (`functions/utils/admin/automations.ts` 143); `holdsMediaManagerSeat` (`functions/utils/admin/mediaManager.ts` 32).
- **The send as built:** `functions/api/admin/mail/newsletter/issue/send.ts` calls `createLetterCampaign` (`functions/utils/mail/lists.ts` 399 to 455), which in one batch marks the letter (sets `campaign_id`, moves `version`, only if the letter is open, at the version given, not a template, and no campaign on the list is sending) and copies it into a campaign. The request then sends batches of 40 for up to 20 seconds; the scheduled-jobs worker's five-minute sweep sends the rest, up to 300 a run with 400 ms between sends (`functions/utils/mail/plan.ts` 84 to 92). The worker's crons are `0 12 * * *` and `*/5 * * * *`; the five-minute run does only the sweep today (`workers/daily-emails/src/index.ts` 381 to 384).
- **A fuller map of the send path,** with file and line: `briefs/ws16-send-path.md` and `briefs/ws16-page-send-build-note.md` (both written before pull request 155 merged; check them against `main`).

### 1.3 What has changed since the plan was written

1. **The Send moved.** The plan's step 6 sent through `functions/api/admin/mail/newsletter.ts`. The page's Send is `issue/send.ts`. "Send now" is that same send.
2. **The Send's window changed.** Since decision 86 the gold button reads "Review and send" and opens a question that shows who gets it, with "Change", and a last button "Send to N people". Decision 88 puts scheduling in that window. The board's small arrow on Send is from before; draw the scheduled state on the real page and show K pictures before K's word.
3. **A send can be widened.** Since decisions 85 and 86 one send may add past members and typed addresses. That choice lives only in the page while it is open and is written to the campaign at the moment of sending. Nothing stores it for a letter that waits. This is choice 4 in Part 3.
4. **Two newsletter sends stand side by side.** Group email's tab still sends a plain newsletter with no letter row. Any rule about "the last one sent" must say which counts.

### 1.4 The design recommended

**One letter, sent once.**
- Every write to the schedule (set, change the time, stop) moves `version`, as every save does.
- The worker's phase reads the one open letter whose time has come, then calls `createLetterCampaign` with the version it read, and the mark's own WHERE also asks that `send_at` is set and has come. So a stop, a change of time, a save or a hand send that lands between the read and the mark always wins, and the worker's batch does nothing.
- The mark, for both the worker and a person, empties `send_at`, `scheduled_by`, `scheduled_at`, `link_check` and `held_reason` in the same statement. A person who presses "Send now" or "Send to N people" and the worker can then never both send: the second mark finds no open letter.
- A new letter cannot be started while one is scheduled or sending, and that refusal lives inside the start's own insert statement, not in a read before it (a reviewer's standing rule for this table; today's one-open-letter index does not cover it by itself).
- A save before the letter's time keeps the time. From the letter's time until it is sent or held, a save is refused with "Sending now".

**The time.**
- The page sends a Central wall-clock day and time; the server turns it into an instant with `lcaTimeToMs` and stores the instant. A time in the past is refused. A time that does not exist (2:00 to 2:59 AM on the Sunday in March when clocks go forward) is refused in words. A time that happens twice (1:00 to 1:59 AM on the Sunday in November) means the first. Test both by name: Sunday, March 14, 2027 and Sunday, November 7, 2027.
- `workers/daily-emails/wrangler.toml` says the daily run is 7:00 AM Central; under standard time it is 6:00 AM. Mend the comment in passing.

**"Nobody changed it."**
- A letter counts as unchanged when its body, after the cleaner and with runs of white space made one, is the same as the body of the last letter sent from the page (the newest `newsletter_issues` row with a campaign), or is empty, or is the same as one of the built-in starters untouched. Subject, month and inbox line are left out of the comparison on purpose: starting from the last letter sets them without anyone writing a word. A plain send from Group email's tab has no letter row and is not compared.
- Every save moves `version` even with the same words, so `version` and `updated_at` cannot answer this. Compare the words. Hold that the cleaner gives the same result when run twice, with a test, since a start runs it again.
- While a scheduled letter is unchanged, the page says so beside the scheduled line: for example "This letter has the same words as the last one sent. It will not be sent until it is changed."
- A person sending by hand is looking at the letter, so the Send's question shows the same warning and does not refuse. Tell K this default in one line; K may want it refused there too.

**Two kinds of "cannot go".**
- Will not mend by waiting: nobody changed it; the person who scheduled it may no longer send, or the account is gone; nobody is on the list; the letter is too large. The letter becomes a draft again at once, with the reason in `held_reason`, shown on the page. No retry: a retry would send a half-edited letter five minutes after someone's first save.
- May mend by waiting: another newsletter is still sending; the link key is missing or differs from the one in `link_check`. The letter stays scheduled, the page shows the reason, each five-minute run tries again, and after 6 hours it becomes a draft and says so (decision 56, answer 8).
- A second factor cannot be checked from the worker. It was checked when the time was given, because the schedule endpoint sits behind the same guard as the Send.

**The suggested next date.** From the newest newsletter campaign's start, read in Central time: its weekday, which one of the month it was (first to fourth; a fifth counts as "last"), and its time to the nearest quarter hour. Offer the next such day after today. With no newsletter yet sent, offer nothing. It only fills the boxes; the person may change both. A pure function with tests across both clock changes.

**The worker.** A phase in the five-minute run, before the sweep, so the sweep in the same run starts the sending. A cheap read first; `recordRun` is called only when a letter is due, so a run with nothing due writes no row (agreed with the clubs stream on Sunday, November 15, 2026), and `EXPECTED_INTERVAL_DAYS` gets its line. The campaign's sender on record is the person who scheduled it; the activity log names that person and the last person who saved. An audience of today's size is sent whole in the first run.

**The words on the page.** K's rule for buttons: short, plain, and never making a person think something happens that does not. Say exactly what will happen on the button that does it, for example "Schedule for Monday, December 7 at 9:00 AM". No "we", nothing about how the page is built. The Help for it follows K's Help rule.

**After it is live.** No merge and no worker deploy from 30 minutes before a scheduled time until that send is complete. Before any merge, one read-only look at production for a scheduled time and for a campaign still sending (times and counts only). Tell the clubs stream the same rule. The lead watches the first timed send.

**What a new handler file moves.** `test/unit/routes.test.ts` and six of the clubs stream's record tests hold the count of API handler files (110 today); `api-split-modules`, `api-split-tool`, `api-exports`, `api-split-records-closed`, `contract-coverage`, `contracts-layer` and `route-audit` hold lists; a new admin handler goes into the lists of the integration tests `media-manager-officer` and `media-manager-reach`; `goldText.test.ts` and `raw-colours.test.ts` hold line numbers and counts for each page file. Name these in the build's brief, or the full check fails late. Tell the clubs stream before the count moves.

## Part 2. How the sending tools fit together

### 2.1 What exists today

Three ways to send to many people:

1. **The Newsletter page** (`/admin/newsletter`): a stored letter in the navy look, starters and saved templates, "Send a test to me", "Who gets it", "Review and send". It sends on the list `lca-newsletter` only. Who may use it: an LCA admin (with two-factor sign-in), the President seat's holder, the Media manager seat's holder (`functions/utils/auth.ts` 242 to 285).
2. **Group email** (Admin, "Group email"), with two tabs today (`src/pages/AdminEmailPage.tsx` 54 to 69):
   - "The LCA newsletter list": a plain newsletter with no stored letter, "Stop sending", a test to any address, the Amazon test.
   - "Specific people": a note to hand-picked members or up to 200 typed addresses. It is account mail, about a person's own membership, entry or request, and no email choice stops it.
   - "Groups of members" has been hidden since the switch-on. The server still accepts its filters (`functions/api/admin/campaigns.ts` 58 to 61), still filters by `members.club_id` (`functions/utils/admin/campaigns.ts` 123 to 126), and fails past 100 hand-picked members (one IN clause, lines 71 to 79).
   - Its history lists the last 50 sends of every kind, the page's letters among them.
   - Who may use it: an LCA admin and the President seat's holder; the Media manager seat's holder sees the newsletter tab alone.
3. **"Email all entrants"** on a tournament (`functions/api/admin/tournaments/[id]/announce.ts`): an LCA admin, an LCA Observer, the event club's representative, an assigned director and the region's representative. It is the only thing a club or regional representative can send today. It sends one at a time with no pause, no cap and no record of what was left.

No club representative and no regional representative can send to members. No club list exists: the table allows a list of kind "club" and nothing uses it. Only the newsletter has a sender in code (`domain/mail/addresses.ts` 37 to 47). The list `lca-tournaments`, "LCA tournament email", exists in production with no sender and no way to send on it.

### 2.2 What K has decided

- Clubs advertise tournaments with a send-out template (decision 34). The look is the navy one, with "Registration is open" heading the registration box and the fallback link line small (decisions 38, 46 and 53; boards `Newsletter-Tournament-6` and `-4` in `canvas/boards`).
- The page has a From choice: LCA's senders, or a club the mail is sent for. Members see the club's name. A club template cannot be sent until a club is chosen (decision 35). Wherever a sender is shown, chosen or missing, the page links to where it is managed and says in words what is missing (decision 37).
- A club's tournament send-out goes to everyone who gets LCA tournament email, on the club's behalf. For now LCA's own senders send it for the club; a club's own representative, for that club only, comes later (decision 36).
- Each club is its own list with its own unsubscribe; club mail comes from the club's name on one shared clubs subdomain; replies go to the club's own mailbox, which must be on record first (decisions 4, 6 and 37; `ws16-address-map.md`).
- Until clubs have addresses, replies to a club's send-out go to LCA's mailbox and the page says so (decision 79, 4.2 a). Clubs' sends take the day's emails first come, first served (decision 79, 4.4 b).
- A club's and a representative's own sending is built with the clubs stream's club pages; the mail stream owns the engine side (decision 54; `STREAMS.md` 27).
- The Group email audience "by club" goes (the brief's D17; WS09 decision 19).
- No postal address in any email, which rests on member mail not being mostly commercial: the subject names the newsletter and is no sales line, member news comes first (decision 23).

### 2.3 What is open

- **Does the page replace Group email?** K on Tuesday, November 24, 2026 (decision 78): "it may be a good idea to introduce other capabilities to the page to offer the other clubs its use for their advertisements and have tmeplates for that. it could maybe entirely replace the group email page." Five questions were put (`briefs/clubs-on-the-newsletter-page-options.md`). K answered three and asked the difference between two forms of the first; it was explained and never answered (decision 79, choice 4.1).
- **Two of K's answers on a club's own list pull apart.** Decision 79, 4.3 a: a club's list is the people who choose to follow the club. WS09 decision 19, four days later: "we should rework this to simply make sure the clubs wanting to send out sign ups to be able to use a list (copy and past, using excel, etc....) they have of possible people interested since we are no longer associating members with single clubs".
- **The From box.** K noticed it cannot be changed; three forms were offered and K did not choose. It settles itself with the first choice below: a From choice appears when a second sender exists.
- **Who approves a club's or a representative's send,** and whether a club may send anything that is not a tournament. Not asked yet.
- **Paid or sponsor ads in any email.** No rule exists, and decision 23 leans against them. Ask K before one is ever sent.
- **Facts not on record:** whether the clubs subdomain was ever set up at Amazon (`ws16-k-checklist.md`, step 7; a public DNS lookup of its DKIM records answers this without asking); Amazon's real daily ceiling; whether LCA holds its own 501(c)(3) letter, which decides the reply mailbox (`ws16-address-map.md` 63 to 78).

### 2.4 The shape recommended: one page for every mailing to a list, reached in stages

The trap today is two ways to send the same newsletter. The thing worth keeping apart is "Specific people": it is a note about one person's own business, with no unsubscribe, and it does not belong on a newsletter page.

- **Stage 1, now:** sending later on the Newsletter page (Part 1).
- **Stage 2, clubs' tournament ads:** the page learns a second kind of mailing. At the start the person picks what is being sent: the LCA newsletter, or a tournament announcement for a club. The second goes on LCA tournament email from "LCA Tournaments", names the club, and cannot be sent until a club is chosen. It has its own open letter, history, starters ("Club tournament announcement", in the navy look of decision 46) and schedule, apart from the newsletter's. Replies go to LCA's mailbox and the page says so. LCA's senders send it (decision 36). A partner event links to the organizer's site and shows no Register button. This takes the place of the old plan's step 11, which would have brought "Groups of members" back inside Group email.
- **Stage 3, Group email slims:** its plain newsletter tab goes once the page has "Stop sending" and the history of sends with their counts. The hidden "Groups of members" door on the server is closed, with tests. "Specific people", the test to any address and the Amazon test stay where they are until the admin home (WS08) gives them a new place. The Media manager seat's holder lands on the Newsletter page.
- **Stage 4, club people sending themselves,** with the clubs stream: first a button on an event a representative manages, "Ask LCA to announce this", which hands LCA's senders a ready draft made from the event's facts; then, once the volume is seen, a representative's own send for their own club with a cap for each tournament; then a club's own list on the clubs subdomain, which needs K's steps at Amazon, each club's reply mailbox on record, the senders page of decision 37, and a mend to deleting a club that owns a list (`mail_lists.club_id` has no delete action).

Why stages: a representative's ad can go out within weeks without giving about 25 clubs' people the power to mail every member; LCA keeps one voice, its sending name and its daily room; and nothing built is thrown away when clubs get their own lists.

"Email all entrants" needs a pause between sends and a count of what was left whatever K chooses: it is what representatives use today (see "Older items" in `HANDOFF-mail.md`).

### 2.5 What replacing Group email whole would take

Each of these needs a new home first: "Stop sending"; "Specific people"; a test to any address and the Amazon test that K's setup checklist uses; the history of every send; the count with the numbers left out; the Media manager seat's holder's landing page; and the hidden "Groups of members" door closed. About six steps more than the staged shape, and it crosses the admin home that WS08 plans (`STREAMS.md` 28: neither stream rebuilds Admin's frame before it).

## Part 3. The choices to put to K

Number them, the recommended one first with its reason, in few words. K may answer "all recommended".

1. **Group email and the page.**
   1. Recommended: by stages, as in 2.4. The page becomes the one place for a mailing to a list; Group email keeps only "Specific people" and its tests until the admin home; its newsletter tab goes when the page has "Stop sending" and the history. Reason: one way to send a newsletter, and nothing lost.
   2. The page replaces Group email whole, now. About six steps more, and it crosses the admin home.
   3. Keep both as they are.
2. **Clubs' tournament ads, the first step.**
   1. Recommended: LCA's senders send it for the club from a "Club tournament announcement" starter, to everyone who gets LCA tournament email, as K decided on Wednesday, November 11, 2026; and a representative gets a button on their event, "Ask LCA to announce this". Representatives sending by themselves comes next. Reason: ads go out soon, and nobody new can mail every member yet.
   2. Representatives send it themselves from the start: one announcement and one reminder for each tournament, with no review by LCA.
   3. No club ads until clubs have their own lists.
3. **A club's own list, when it comes.** K's two answers differ (2.3).
   1. Recommended: both. People who choose to follow the club, plus a list the club brings, pasted or from a spreadsheet; each address the club brings is asked once to confirm before it gets any ad. Reason: K's newer word is kept, and LCA's sending name is safe from people who never asked.
   2. Only a list the club brings, with no confirming.
   3. Only people who choose to follow the club.
4. **A scheduled letter and the people added to it.**
   1. Recommended: it keeps them. One small addition to the database (the mail stream holds migration numbers 0062 to 0064; tell the clubs stream). Reason: a letter that quietly drops the people added is a trap.
   2. A scheduled letter goes to active members only, and the window says so.
5. **Going live.**
   1. Recommended: sending later is live when its pull request merges, after K has seen pictures of the real page, as K chose on Thursday, November 12, 2026.
   2. Merged switched off, then switched on by a second small change.
6. **When a scheduled letter is held.**
   1. Recommended: the page says why, and the person who scheduled it gets one email. Reason: a held newsletter nobody notices is the thing K wants to avoid.
   2. The page only.

And three facts to ask for: the date of December's board meeting (K wants the board and representatives shown their tools then; it has never been given); whether LCA holds its own 501(c)(3) letter; and, only if the DNS lookup shows nothing, whether the clubs subdomain was set up at Amazon.

## Part 4. The order of work

1. Read, check the facts above against the code, and put Part 3 to K.
2. While K answers, begin sending later's engine side, which no choice touches: the pure functions (the instant, the suggested date, "nobody changed it"), the schedule endpoint, the reads that show the scheduled letter to everyone who may send, the mark that empties the schedule, the rules for a start and a save, the worker's phase, the activity-log actions, the switch pair. Choice 4 adds the stored choice and its migration; choice 6 adds the notice. This is the full lane.
3. The count card on one row (decision 87) is a short job on the same page files the scheduling page part will touch (`CountCard.tsx`, `FootBar.tsx`). Do it in the small lane before the page part, and tell K plainly that it goes in between and why.
4. The page part, pictures of the real page for K, the full check, the draft pull request, K's word, the merge, the three probes, and a watch on the first timed send.
5. Then Part 2, by K's answers, planned with the clubs stream: tell it the handler count, the worker file both streams change (its two held lines for the monthly check come as its own small pull request, on a clear day, never while a letter is due), and any migration number before it is taken.
