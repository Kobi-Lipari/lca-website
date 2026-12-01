# The first job: sending later, and how the sending tools fit together

As of Tuesday, December 1, 2026, about 3:45 PM CST: Part 1 is built as pull request 165 (rules as numbered, with the departures in its record block). Part 3's choices were answered "all recommended" (decision 90). Decision 91 changed the media manager's part. Part 2 (clubs' tournament ads by stages) is next.

Written on Monday, November 30, 2026, and finished on Tuesday, December 1, 2026, for the mail stream's new lead, by the outgoing lead, from a read of the decisions, the plans and the code on `main` (`f5fb7a5`). A second reader then checked its facts against the code and a third tried to break the design; what they found is folded in. Check each fact against the code all the same: plans written before the page was built name files that have since moved.

The words on Monday, November 30, 2026: "the first thing I want it to prioritize is the scheduling stuff for the newsletter and the full scope of it replacing the group email or however we intend to handle the club reps sending ads for the clubs   Whether this is merging them or not."

Part 1 is decided and waits only on small choices. Part 2 is a real choice, open since Tuesday, November 24, 2026. Part 3 is the list to put up for decision. Part 4 is the order of work.

## Part 1. Sending later

### 1.1 What one has decided. Do not ask again.

- A person picks a day and a time; the time is Central time; the page says in words that the letter is scheduled and when; writing and testing go on until it sends; the time can be changed, the letter sent now, or "Do not send it", which makes it a draft again; on a phone too (decisions 26 point 2 and 51).
- One letter for everyone. Everyone who may send sees and may change the scheduled letter. While one is scheduled or sending, no second letter can be started or scheduled (decision 56, answer 3). The answer: "make sure that everyone with access to the newsletter can see and edit the actively  shceduled one so we dont have multiple copiies going out".
- No test is forced. Send, Send now and Schedule it never wait for a test (decision 56, answer 4). The answer: "do not force a test everytime". The manifest's older rule ("Send a test of this letter first", a `tested_at` column) is void; migration 0061 has no such column.
- A letter that cannot go keeps trying for 6 hours, then becomes a draft again and says so (decision 56, answer 8). The design below asks for one exception (Part 3, choice 5).
- It goes live as soon as its checkpoint has merged (decision 56, answer 7: "no need to restrict this feature"). As with every checkpoint, one sees pictures of the real page before giving the word for the merge.
- Group email's plain newsletter tab gets no scheduling (decision 52, point 5).
- Nothing repeats by itself. One letter at a time. When scheduling, the page offers the same place in the month and the same time as the last one sent, for example the first Monday at 9:00 AM (decision 88).
- A scheduled letter that nobody has changed since the last one sent is never sent. It is held and the page tells those who may send (decision 88). The answer: "be sure to not allow it to send when there were no edits of the previous send".
- The site sends it on its own within five minutes of its time (decision 88).

### 1.2 What exists

- **The plan:** `ws16-p2-plan.md`, checkpoint Q (lines 187 to 209) and section 6 (lines 258 to 275), which names `domain/mail/sendLater.ts` and four activity-log actions. `ws16-p2-manifest.json`, slices `ws16-p2-07` (the engine side) and `ws16-p2-08` (the page), read with their amendments, add `functions/utils/mail/later.ts` (`sendDueLetter`), `functions/api/admin/mail/newsletter/issue/schedule.ts` (POST and DELETE), a phase in `workers/daily-emails/src/index.ts`, `SendMenu.tsx` and `SendLaterPanel.tsx`. The switch pair is `mailLater` with `MAIL_LATER_ON`.
- **The board approved (round 16):** `canvas/boards/Newsletter-Page-4-Schedule.dc.html`; what it shows is written out in `rounds/2026-11-10/README.md`, lines 241 to 251.
- **The table:** `newsletter_issues` already has `send_at`, `scheduled_by`, `scheduled_at`, `link_check` and `held_reason` (`functions/db/schema.ts` 864 to 873; migration 0061). No code reads or writes them. Tests only hold that they exist and stay empty.
- **Helpers on `main`:** `lcaTimeToMs` (`domain/format/centralTime.ts` 35) and `zonedParts` (`domain/format/date.ts` 82); `recordRun` (`functions/utils/admin/automations.ts` 143); `holdsMediaManagerSeat` (`functions/utils/admin/mediaManager.ts` 32).
- **The send as built:** `functions/api/admin/mail/newsletter/issue/send.ts` calls `createLetterCampaign` (`functions/utils/mail/lists.ts` 399 to 455, the function at 414), which in one batch marks the letter (sets `campaign_id`, moves `version`, only if the letter is open, at the version given, not a template, and no campaign on the list is sending) and copies it into a campaign. The request then sends batches of 40 for up to 20 seconds; the scheduled-jobs worker's five-minute sweep sends the rest, up to 300 a run with 400 ms between sends (`functions/utils/mail/plan.ts` 84 to 92). The worker's crons are `0 12 * * *` and `*/5 * * * *`; the five-minute run does only the sweep today (`workers/daily-emails/src/index.ts` 381 to 384).
- **A fuller map of the send path,** with file and line: `briefs/ws16-send-path.md` and `briefs/ws16-page-send-build-note.md` (both written before pull request 155 merged; check them against `main`).

### 1.3 What has changed since the plan was written

1. **The Send moved.** The plan's step 6 sent through `functions/api/admin/mail/newsletter.ts`. The page's Send is `issue/send.ts`. "Send now" is that same send.
2. **The function moved.** The plan (line 261) and the manifest's slice 07 change `createListCampaign`. On `main` that is Group email's plain send (`functions/utils/mail/lists.ts` 300). The page's send is `createLetterCampaign` (line 414), whose own comment says it leaves the sending-later columns as they are. The schedule's condition and the emptying of the columns go there, and that comment changes.
3. **The Send's window changed.** Since decision 86 the gold button reads "Review and send" and opens a question that shows who gets it, with "Change", and a last button "Send to N people". Decision 88 puts scheduling in that window. The board's small arrow on Send is from before; draw the scheduled state on the real page and show pictures.
4. **A send can be widened.** Since decisions 85 and 86 one send may add past members and typed addresses. That choice lives only in the page while it is open and is written to the campaign at the moment of sending. Nothing stores it for a letter that waits. This is choice 4 in Part 3.
5. **Two newsletter sends stand side by side.** Group email's tab still sends a plain newsletter with no letter row. Every rule below that says "the last one sent" means the newest campaign on the list `lca-newsletter` that reached at least one person (`sent_count` above 0), by the campaign's own `created_at`, whichever of the two ways sent it.

### 1.4 The design recommended

The rules are numbered so a brief can name them. Rules marked (T) came from the third reader's attack and each closes a sequence of events that would otherwise go wrong; keep each as a named test.

**One letter, sent once.**

1. Every write to the schedule (set, change the time, stop) moves `version`, as every save does.
2. The worker's phase reads the one open letter whose time has come, then calls `createLetterCampaign` with the version it read and an option only the phase passes (`due`), which adds to the mark's WHERE that `send_at` is set and has come. A person's Send passes no such option. The function gives a different answer when only that clause failed, so "not yet due" is never mistaken for "another send is going". (T)
3. The mark, for the worker and for a person alike, empties `send_at`, `scheduled_by`, `scheduled_at`, `link_check`, `held_reason` and the stored choice of who gets it, in the same statement. So a person's Send and the worker can never both send: the second mark finds no open letter.
4. The activity-log row for a scheduled send is written inside the mark's own batch, so the row exists exactly when the mark took. (T)
5. A scheduled letter is never set aside and never reused by a Start. `startIssue` has three statements (the set-aside, the reuse in place and the insert, `functions/utils/mail/issues.ts` 436 to 457); the refusal goes into the WHERE of all three: no time set on the open letter, and no campaign on the list still sending. With the refusal in the insert alone, the set-aside before it still happens, the scheduled letter is shelved with its time still set, and it is never sent and nobody is told. A person must press "Do not send it" first. Test that a Start against a scheduled letter changes no row. (T)
6. A time cannot be given while a campaign on the list is still sending: that too lives in the schedule statement's WHERE. (T)
7. While a page letter is scheduled, Group email's tab refuses to send its plain newsletter, in words. And if another newsletter reached people on the list in the 12 hours before a scheduled time, the scheduled letter becomes a draft with that reason. Otherwise two different newsletters reach every member minutes apart. (T)

**Saving near the time.**

8. The page saves by itself two seconds after typing stops (`src/areas/admin/newsletter/useIssue.ts`), so a rule of "whatever was saved last goes" sends half a sentence whenever someone is writing at the time. Recommended: the letter closes for changes 10 minutes before its time. From then until it is sent or held, a save is refused; the time can still be changed and "Do not send it" still works. The refusal lives in `saveIssue`'s own UPDATE (lines 348 to 350), not in a read before it, and is answered 409 with its own reason; the page keeps the words not saved and says so. The page says from the start when the letter closes, for example "It can be changed until 8:50 AM", and in the last 10 minutes "Going at 9:00 AM as it stands. To change it, change the time." Say this default in one line. (T)
9. The waiting reason of rule 15 is written without moving `version`, and only when it differs, so open pages do not fail every five minutes while a letter waits. Only a hold that makes a draft moves `version`. (T)

**The time.**

10. The schedule endpoint accepts only a Central day and time in one fixed form, refuses a day that does not exist, and turns it into an instant with `lcaTimeToMs`. That function refuses nothing: for 2:30 AM on Sunday, March 14, 2027, when clocks go forward, it returns an instant that is 1:30 AM. So the endpoint reads the instant back with `zonedParts` and refuses, in words that name the missing hour, when what comes back differs from what was typed. A time that happens twice (1:00 to 1:59 AM on Sunday, November 7, 2027) means the first; the function already does that. A time in the past is refused. Test both Sundays by name. (T)
11. `send_at` is written through one helper only, in the same form as the table's other times (`YYYY-MM-DD HH:MM:SS`, UTC), compared in SQL against `datetime('now')`, and read for display as UTC. A value written in another form compares wrongly all day and the letter goes hours late. (T)
12. `workers/daily-emails/wrangler.toml` says the daily run is 7:00 AM Central; under standard time it is 6:00 AM. Mend the comment in passing.

**"Nobody changed it."**

13. A letter counts as unchanged when its words are the same as any of these: the last one sent (1.3, point 5); what its own Start wrote into it, whether that came from an older letter, a past send or a saved template; a built-in starter untouched; or nothing. "The same" uses one normaliser everywhere: the one `untouchedStarter` already uses (`issues.ts` 162 to 166), plus a non-breaking space made a space and runs of white space made one, so pressing Enter at the end is not a change. Subject, month and inbox line are left out on purpose: a Start sets them without anyone writing a word. What a Start wrote is kept as a hash in a new column. Every save moves `version` even with the same words, so `version` and `updated_at` cannot answer this. (T)
14. A letter with no subject, or with no words a person wrote (`sendGap`, which only the hand Send checks today), is held too. (T)
15. Before the time the page says so beside the scheduled line, for example "This letter has the same words as the last one sent. If it is not changed by 8:50 AM, it will not be sent and becomes a draft." After a hold it shows the reason and the way to schedule again.
16. A person sending by hand is looking at the letter, so the Send's question shows the same warnings (the same words as the last one; another newsletter went out today) and does not refuse. Say this default in one line.

**Two kinds of "cannot go".**

17. Will not mend by waiting: nobody changed it; no subject or no words; the person who scheduled it may no longer send, or the account is gone; typed addresses are stored and that person is no longer an LCA admin or the President seat's holder; nobody is on the list; the letter is too large; another newsletter went out in the last 12 hours. Recommended: the letter becomes a draft at once, with the reason shown. This departs from decision 56, answer 8, for every cause but "nobody changed it", so it is choice 5 in Part 3.
18. May mend by waiting: another newsletter is still sending; the link key is missing or differs from the one in `link_check`. The letter stays scheduled, the page shows the reason, each five-minute run tries again, and after 6 hours it becomes a draft and says so.
19. If the worker itself is not running, nothing would ever make the draft. So the page's own read treats a letter 15 minutes past its time as "Not sent yet" with the reason, and one 6 hours past as a draft that can be saved again; and the phase does its "too late" hold first, in a statement of its own. (T)
20. The rule for who may send the newsletter lives today inside the request's guard (`functions/utils/auth.ts` 242 to 285), which the worker cannot call. Take it out into one function that both the guard and the phase use, so the two cannot drift. A second factor cannot be checked from the worker; it was checked when the time was given, because the schedule endpoint sits behind the same guard as the Send. (T)

**Who gets it, when a letter waits** (if choice 4's first form is taken).

21. The choice is stored on the letter when the time is given, read on the server by the worker and by "Send now", never taken from the page at that moment; "Do not send it" keeps it; the mark empties it, so typed addresses do not stay on a sent row.
22. Typed addresses were limited to an LCA admin or the President seat's holder because even their count tells who is a member. So the stored addresses are shown only to those two; anyone else who may send sees how many, not which; only those two may change them. (T)
23. Whoever changes the time becomes the person who scheduled it: the sender on record, the person checked at the time, and one of the people told if it is held.

**The suggested next date.**

24. The mark copies the scheduled time into the campaign's `filter_json`. The suggestion reads that when it is there and the campaign's start only for a send made by hand; otherwise a letter that waited two hours on a missing key would move next month's suggestion by two hours. (T)
25. Read in Central time: the weekday, which one of the month it was (first to fourth; a fifth counts as "last"), and the time rounded down to the quarter hour. Offer the next such day and time after now. If that time does not exist on that day, offer 3:00 AM and say so beside the boxes. With no newsletter yet sent, offer nothing. It only fills the boxes; the person may change both. A pure function, with tests across both clock changes and a send late on a Sunday evening, whose UTC day is Monday. (T)

**The worker.**

26. A phase in the five-minute run, before the sweep, so the sweep in the same run starts the sending: up to 300 in the first run, the rest five minutes later. A cheap read first; `recordRun` is called only when a letter is due, so a run with nothing due writes no row (agreed with the clubs stream on Sunday, November 15, 2026). Because of that, a line in `EXPECTED_INTERVAL_DAYS` cannot tell a worker that died from a quiet month; settle with the clubs stream whether the job gets a line at all. `STREAMS.md` gives the worker's folder to this stream.
27. Tests to keep by name: two phases at one version make one campaign; a person's Send racing the phase makes one campaign; cleaning a sent body again returns it unchanged (the cleaner already refuses a letter a second pass would change, `letterClean.ts` 57).

**The words on the page.** The rule for buttons: short, plain, and never making a person think something happens that does not. Say exactly what will happen on the button that does it, for example "Schedule for Monday, December 7 at 9:00 AM". No "we", nothing about how the page is built. The Help for it follows the Help rule.

**After it is live.** No merge and no worker deploy from 30 minutes before a scheduled time until that send is complete. Before any merge, one read-only look at production for a scheduled time and for a campaign still sending (times and counts only). Tell the clubs stream the same rule. The lead watches the first timed send.

**What the change moves, so the full check does not fail late.**
- A new handler file: `test/unit/routes.test.ts` and six of the clubs stream's record tests hold the count of API handler files (110 today); `api-split-modules`, `api-split-tool`, `api-exports`, `api-split-records-closed`, `contract-coverage`, `contracts-layer` and `route-audit` hold lists; the new path goes into `test/unit/fixtures/api-added-since-split.json`; a new admin handler goes into the lists of the integration tests `media-manager-officer` and `media-manager-reach`.
- The switch pair: `test/unit/features.test.ts`, `test/unit/mail-switches.test.ts`, and the count of switches in `test/unit/redesign-status-ws02-step2.test.ts` (48 today). Shipping it on adds `mailLater` to `SHIPPED_ON` in `test/a11y/builds.spec.ts`.
- The worker's phase: `test/unit/mail-worker-closure.test.ts`, which holds what the worker may import.
- Page files: `goldText.test.ts` and `raw-colours.test.ts` hold line numbers and counts.
- A migration: the staging rule in `HANDOFF-mail.md`, "Between the streams".
Tell the clubs stream before the handler count or a file both streams hold moves.

## Part 2. How the sending tools fit together

### 2.1 What exists today

Three ways to send to many people:

1. **The Newsletter page** (`/admin/newsletter`): a stored letter in the navy look, starters and saved templates, "Send a test to me", "Who gets it", "Review and send". It sends on the list `lca-newsletter` only. Who may use it: an LCA admin (with two-factor sign-in), the President seat's holder, the Media manager seat's holder (`functions/utils/auth.ts` 242 to 285).
2. **Group email** (Admin, "Group email"), with two tabs today (`src/pages/AdminEmailPage.tsx` 54 to 69):
   - "The LCA newsletter list": a plain newsletter with no stored letter, "Stop sending", a test to any address, the Amazon test.
   - "Specific people": a note to hand-picked members or up to 200 typed addresses. It is account mail, about a person's own membership, entry or request, and no email choice stops it.
   - "Groups of members" has been hidden since the switch-on. The server still accepts its filters (`functions/api/admin/campaigns.ts` 58 to 61), still filters by `members.club_id` (`functions/utils/admin/campaigns.ts` 123 to 126), and fails past 100 hand-picked members (one IN clause, `functions/api/admin/campaigns.ts` 71 to 79).
   - Its history lists the last 50 sends of every kind, the page's letters among them.
   - Who may use it: an LCA admin and the President seat's holder; the Media manager seat's holder sees the newsletter tab alone.
3. **"Email all entrants"** on a tournament (`functions/api/admin/tournaments/[id]/announce.ts`): an LCA admin, an LCA Observer, the event club's representative, an assigned director and the region's representative. It is the only thing a club or regional representative can send today. It sends one at a time with no pause, no cap and no record of what was left.

No club representative and no regional representative can send to members. No club list exists: the table allows a list of kind "club" and nothing uses it. Only the newsletter has a sender in code (`domain/mail/addresses.ts` 37 to 47). The list `lca-tournaments`, "LCA tournament email", exists in production with no sender and no way to send on it.

### 2.2 What one has decided

- Clubs advertise tournaments with a send-out template (decision 34). The look is the navy one, with "Registration is open" heading the registration box and the fallback link line small (decisions 38, 46 and 53; boards `Newsletter-Tournament-6` and `-4` in `canvas/boards`).
- The page has a From choice: LCA's senders, or a club the mail is sent for. Members see the club's name. A club template cannot be sent until a club is chosen (decision 35). Wherever a sender is shown, chosen or missing, the page links to where it is managed and says in words what is missing (decision 37).
- A club's tournament send-out goes to everyone who gets LCA tournament email, on the club's behalf. For now LCA admins, the President seat's holder and the Media manager seat's holder send it for the club (decision 36, point 2). A representative's own sending is the later part, built with the clubs stream (`STREAMS.md` 27).
- Each club is its own list with its own unsubscribe; club mail comes from the club's name on one shared clubs subdomain; replies go to the club's own mailbox, which must be on record first (decisions 4, 6 and 37; `ws16-address-map.md`).
- Until clubs have addresses, replies to a club's send-out go to LCA's mailbox and the page says so (decision 79, 4.2 a). Clubs' sends take the day's emails first come, first served (decision 79, 4.4 b).
- A club's and a representative's own sending is built with the clubs stream's club pages; the mail stream owns the engine side (decision 54; `STREAMS.md` 27).
- The Group email audience "by club" goes once `newClubs` is on (the brief's D17, `REDESIGN_SPEC.md` 2129); the clubs stream left that to this stream (`HANDOFF-ws09.md`, "Owed in the mail stream's files, for players not tied to clubs").
- No postal address in any email, which rests on member mail not being mostly commercial: the subject names the newsletter and is no sales line, member news comes first (decision 23).

### 2.3 What is open

- **Does the page replace Group email?** On Tuesday, November 24, 2026 (decision 78): "it may be a good idea to introduce other capabilities to the page to offer the other clubs its use for their advertisements and have tmeplates for that. it could maybe entirely replace the group email page." Five questions were put (`briefs/clubs-on-the-newsletter-page-options.md`). Answered three and asked the difference between two forms of the first; it was explained and never answered (decision 79, choice 4.1).
- **Two of the answers on a club's own list pull apart.** Decision 79, 4.3 a: a club's list is the people who choose to follow the club. WS09 decision 19, four days later: "we should rework this to simply make sure the clubs wanting to send out sign ups to be able to use a list (copy and past, using excel, etc. some of this may be already covered, but you know, covering bases) they have of possible people interested since we are no longer associating members with single clubs, etc".
- **The From box.** It was noticed that it cannot be changed; three forms were offered and none was chosen. It settles itself with the first choice below: a From choice appears when a second sender exists.
- **Who approves a club's or a representative's send,** and whether a club may send anything that is not a tournament. Not asked yet.
- **Paid or sponsor ads in any email.** No rule exists, and decision 23 leans against them. Ask before one is ever sent.
- **Facts not on record:** whether the clubs subdomain was ever set up at Amazon (`ws16-setup-checklist.md`, section 11, item 7; a public DNS lookup of its DKIM records answers this without asking); Amazon's real daily ceiling; whether LCA holds its own 501(c)(3) letter, which decides the reply mailbox (`ws16-address-map.md` 63 to 78).

### 2.4 The shape recommended: one page for every mailing to a list, reached in stages

The trap today is two ways to send the same newsletter. The thing worth keeping apart is "Specific people": it is a note about one person's own business, with no unsubscribe, and it does not belong on a newsletter page.

- **Stage 1, now:** sending later on the Newsletter page (Part 1).
- **Stage 2, clubs' tournament ads:** the page learns a second kind of mailing. At the start the person picks what is being sent: the LCA newsletter, or a tournament announcement for a club. The second goes on LCA tournament email from "LCA Tournaments", names the club, and cannot be sent until a club is chosen. It has its own open letter, history, starters ("Club tournament announcement", in the navy look of decision 46) and schedule, apart from the newsletter's. Replies go to LCA's mailbox and the page says so. LCA's senders send it (decision 36). A partner event links to the organizer's site and shows no Register button. This takes the place of the old plan's step 11, which would have brought "Groups of members" back inside Group email.
- **Stage 3, Group email slims:** its plain newsletter tab goes once the page has "Stop sending" and the history of sends with their counts. The hidden "Groups of members" door on the server is closed, with tests. "Specific people", the test to any address and the Amazon test stay where they are until the admin home (WS08) gives them a new place. The Media manager seat's holder lands on the Newsletter page.
- **Stage 4, club representatives sending directly,** with the clubs stream: first a button on an event a representative manages, "Ask LCA to announce this", which hands LCA's senders a ready draft made from the event's facts; then, once the volume is seen, a representative's own send for that representative's club with a cap for each tournament; then a club's own list on the clubs subdomain, which needs the steps at Amazon, each club's reply mailbox on record, the senders page of decision 37, and a mend to deleting a club that owns a list (`mail_lists.club_id` has no delete action).

Why stages: a representative's ad can go out within weeks without giving about 25 clubs' people the power to mail every member; LCA keeps one voice, its sending name and its daily room; and nothing built is thrown away when clubs get their own lists.

"Email all entrants" needs a pause between sends and a count of what was left whatever is chosen: it is what representatives use today (see "Older items" in `HANDOFF-mail.md`).

### 2.5 What replacing Group email whole would take

Each of these needs a new home first: "Stop sending"; "Specific people"; a test to any address and the Amazon test that the setup checklist uses; the history of every send; the count with the numbers left out; the Media manager seat's holder's landing page; and the hidden "Groups of members" door closed. About six steps more than the staged shape, and it crosses the admin home that WS08 plans (`STREAMS.md` 28: neither stream rebuilds Admin's frame before it).

## Part 3. The choices to put up for decision

Number them, the recommended one first with its reason, in few words. May answer "all recommended".

1. **Group email and the page.**
   1. Recommended: by stages, as in 2.4. The page becomes the one place for a mailing to a list; Group email keeps only "Specific people" and its tests until the admin home; its newsletter tab goes when the page has "Stop sending" and the history. Reason: one way to send a newsletter, and nothing lost.
   2. The page replaces Group email whole, now. About six steps more, and it crosses the admin home.
   3. Keep both as they are.
2. **Clubs' tournament ads, the first step.**
   1. Recommended: LCA's senders send it for the club from a "Club tournament announcement" starter, to everyone who gets LCA tournament email, as decided on Wednesday, November 11, 2026; and a representative gets a button on the event, "Ask LCA to announce this". Representatives sending directly comes next. Reason: ads go out soon, and nobody new can mail every member yet.
   2. Representatives send it directly from the start: one announcement and one reminder for each tournament, with no review by LCA.
   3. No club ads until clubs have their own lists.
3. **A club's own list, when it comes.** The two answers differ (2.3).
   1. Recommended: both. People who choose to follow the club, plus a list the club brings, pasted or from a spreadsheet; each address the club brings is asked once to confirm before it gets any ad. Reason: The newer word is kept, and LCA's sending name is safe from people who never asked.
   2. Only a list the club brings, with no confirming.
   3. Only people who choose to follow the club.
4. **A scheduled letter and the people added to it.**
   1. Recommended: it keeps them (rules 21 to 23). Reason: a letter that quietly drops the people added is a trap.
   2. A scheduled letter goes to active members only, and the window says so.
   Either way the change carries one small migration, for rule 13's hash; the mail stream holds numbers 0062 to 0064.
5. **A scheduled letter that waiting cannot mend** (the person who scheduled it may no longer send; nobody is on the list; it is too large; another newsletter went out that day).
   1. Recommended: it becomes a draft at once and says why. Reason: trying for 6 hours cannot help, and leaves the letter closed to changes meanwhile.
   2. It keeps trying for 6 hours first, as decision 56 says for every cause.
6. **When a scheduled letter is held.**
   1. Recommended: the page says why, and everyone who may send the newsletter gets one email. Reason: a held newsletter nobody notices is the thing to avoid, and the person who scheduled it may be the very account that is gone.
   2. The page only.

Two defaults to say in one line each, to overrule: the letter closes for changes 10 minutes before its time (rule 8); and a person sending by hand is warned, not refused, when the words are the same as the last one sent (rule 16).

And three facts to ask for: the date of December's board meeting (wants the board and representatives shown their tools then; it has never been given); whether LCA holds its own 501(c)(3) letter; and, only if the DNS lookup shows nothing, whether the clubs subdomain was set up at Amazon.

## Part 4. The order of work

1. Read, check the facts above against the code, and put Part 3 up for decision.
2. While one answers, begin sending later with what no choice touches: the pure functions and their tests (the instant and its read-back, the suggested date, the normaliser and "nobody changed it"). The stored fields, the schedule endpoint and the worker's phase wait for choices 4 to 6. This is the full lane.
3. The count card on one row (decision 87) is a short job on the same page files the scheduling page part will touch (`CountCard.tsx`, `FootBar.tsx`). Do it in the small lane before the page part, and say plainly that it goes in between and why.
4. The engine side, the page part, pictures of the real page, the full check, the draft pull request, the go-ahead, the merge, the three probes, and a watch on the first timed send.
5. Part 2's planning with the clubs stream starts as soon as one answers choices 1 to 3, alongside step 4; the first timed send does not hold it. Tell that stream the handler count and any migration number before either moves; its two held lines for the monthly check, in the worker's file, come as its own small pull request, on a clear day, never while a letter is due.
