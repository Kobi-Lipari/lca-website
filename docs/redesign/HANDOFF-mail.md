# Handoff: the mail stream, and the redesign's lead

Written on Monday, November 30, 2026, finished on Monday, November 30, 2026 at about 6:00 PM CST, and brought up to date on Tuesday, December 1, 2026 at about 4:50 PM CST, for whoever takes this stream over. The mail stream's lead is also the lead of the whole redesign, with the clubs stream working beside it. The rules where the two streams meet are `STREAMS.md`; the clubs stream's own sheet is `HANDOFF-ws09.md`.

**Read in this order.**
1. This file, whole.
2. `ws16-sending-next.md`: the first job.
3. `HANDOFF-mail-open-items.md`: everything else that is open, waiting on a decision, steps done by hand or parked, and the habits and traps learned.
4. In `ws16-decisions.md`, these decisions: 23, 26, 28, 34 to 38, 46, 51 to 53, 56, 73, 78, 79, and 82 to the end. The file's lines are long; read by decision number.
5. In `HANDOFF.md`, only "Standing rules", "Security", "How a slice is built" and "Workflow gotchas". Its long paragraph "Where it stands" is history and is not needed.


## Where it stands

As of Wednesday, December 2, 2026 at about 8:03 AM CST.

- `main` is `e731bb5` and live (171, WS16 part 3 change B, merged at 7:42 AM CST on Wednesday, December 2, 2026; migration 0076 applied; handler files still 119; Apply database migrations, the worker deploy, Cloudflare Pages and CI green; probes 401, 400 and 204). Before that `main` was `7e1b947` (169, change A, 1:31 AM CST), `cea64ad` (the clubs stream's 160), `a475a73` (161) and `f937aca` (165). Decisions 93, 97 and 98.
- Sending later is live. The switch `mailLater` is on. Migration 0074 is applied and the worker deploy is green.
- Open, mail stream: none. Change A (169) added `leaveSendingList(db, email, listId)` in `functions/utils/mail/lists.ts` (`leaveSendingNewsletter` stays as a wrapper) and the server switch `MAIL_TOURNAMENTS_ON` (off); the member delete leaves both lists' sends in progress. Change B (171) added migration 0076 (`newsletter_issues` gains `club_id`, `event_kind`, `event_id`, `event_json`, `request_id`; the table `announce_requests`, F's, with status checked in code), the event's facts (`domain/mail/eventFacts.ts`, `functions/utils/mail/eventFacts.ts`), Start with a club and an event, `takeEventFacts` on the PUT, the frozen club and facts in the campaign, the two-announcement limit, and the announcement's lasting causes. The daily-emails worker measured 137.21 KiB, gzip 37.58 KiB on 171's head (guard 160 KiB, gzip 48 KiB). 169's and 171's texts still carry the tool footer. Notes for F: a Start that reuses an open letter does not reset `request_id`, so F clears it there; the GET's `eventFault` shows the first cause only; withdrawn and declined requests carry `closed_reason` in plain words the representative can read (the clubs stream asked).
- Open, clubs stream: none; its five waiting pull requests are merged. Since 160, `club_officers` is used again under `CLUB_PAGES_ON` (Delete member keeps deleting a member's rows there), and `functions/api/me/children/[id].ts` deletes a child's `club_officers` rows in its batch. Migration 0075 is held for Delete member (decision 95); 0076 is part 3's (change B).
- Delete member: the build brief is `briefs/member-delete-build.md`, for a standalone run away from the cloud machines before Thursday, December 10, 2026. Its review checks it against 169: once 169 is merged, the delete must call `leaveSendingList` for the tournament list too, as 169 does.
- This docs branch's history was rewritten at 12:00 AM CST on Wednesday, December 2, 2026, from late November on; its head became `3e1f65f` and every file at the tip stayed the same. A copy holding `498a7e0` or older ids from that stretch is stale: reset it to `origin/redesign/docs-phase2` and never push the old line back.
- Every pull request's text gets a tool footer added on GitHub. Only the GitHub editor removes it, by hand. 165, 166, 167 and 168 still carry it; it was removed by hand from 158, 159 and 162.
- Live on the site: every email goes through Amazon SES (152); the Newsletter page with its own Send (155); a send can be widened to past members and typed addresses (163); "Who gets it" in its own window and the button "Review and send" (164); two-factor sign-in on the mail tools asked of LCA admins only (157); the clubs work of 158, 159 and 162. Resend stays in the code as the fallback until checkpoint O.
- As of Saturday, November 28, 2026, the first real newsletter had not been sent. The checks before it are under "Steps done by hand".
- The record on `main` was behind in three places on Monday, November 30, 2026, for the next change of this stream to mend if still so: the WS16 status line names no merge after checkpoint M; the page half's status line says four of twelve steps are built; and the block for the preview notes says pull request 136 is not merged. Check each against `main`.
- The voice rule (decision 92): nothing in the repository names the owner or speaks of the owner from outside. The docs part of the sweep is done (`236481c`). The part on `main` is not.

## In hand, in order

1. **Watch the first timed send.** No merge and no worker deploy from 30 minutes before a scheduled time until it is sent. After it is sent, the lead checks the activity log and the worker's run.
2. **Part 2, stage 2: club tournament announcements.** Planned and decided: `ws16-p3-plan.md` (slices A to G; section 3 is what the clubs stream agreed; section 5 is decision 96). Changes A (169, decision 97) and B (171, decision 98) are merged; their build briefs are `briefs/ws16-p3-a-build.md` and `briefs/ws16-p3-b-build.md`. Next: C (the look) in a worker session with a standalone brief in the same form, full lane, a design read first if it touches sending, then D to F in order; until C teaches `lookOf` the look `'tournament'`, `listFault` refuses such a campaign on purpose; G is the clubs stream's. As of the last update no newsletter had been scheduled; ask before any merge.
2a. **Delete member** (decision 95): `briefs/member-delete-build.md`, to be run in one standalone run away from the cloud machines before Thursday, December 10, 2026. When its draft pull request exists: two reviews, tell the clubs stream, put it up for the merge word.
3. **The small mail change:**
   - a longer wait for the page test that reads again every three seconds (check first whether it was done);
   - a fixed clock for the two signing cases in `test/integration/ses-path-edges.test.ts`;
   - answers that keep their words on the live domain where the site now answers 502, with a log line for Amazon's refusal (first learn whether a 503 is replaced too, and tell the clubs stream); the brackets round an address hidden in Amazon's refusal words are lost, mend that with it;
   - beside `classify` in `functions/utils/mail/outcome.ts`, a function that says whether a failed send is a verdict on the address (tell the clubs stream its name and shape before building; a refusal in the 400s is not always about the address); settle with it whether a 503 after Amazon accepted a message could send a reminder twice;
   - `test/a11y/global-setup.ts` lacks `WRANGLER_HIDE_BANNER` in its wrangler settings and may need `CLOUDFLARE_CF_FETCH_ENABLED=false` after about Thursday, December 10, 2026, when a cached file goes stale: no test may make an outside request;
   - on a scheduled letter the count card shows the full sentence; it keeps the one row there too (decision 94);
   - the live page's message for a changed test still ends "See who and when at the top of the page." (`src/pages/AdminNewsletterPage.tsx` 195), against the rule for words;
   - "More options" says "Active LCA members: N" with the number left after people are left out (`MoreOptions.tsx` 66), and since decisions 85 and 86 the words may be wrong too;
   - comments that still speak of Resend's limits (`functions/api/admin/campaigns.ts` 136 to 140; `functions/utils/admin/campaigns.ts` 175 to 182 and 198) and a worker header that says the engine's rules are off.
4. **The voice sweep on `main`** (decision 92): `REDESIGN_STATUS.md`, the record tests that pin its words, and the three tests that read `docs/redesign/REDESIGN_SPEC.md` on `main`. One pull request, after the open ones merge. It runs on the lighter model.
5. **Five places in mail files** owed to the clubs work "players are not tied to clubs": see "Owed in the mail stream's files, for players not tied to clubs" in `HANDOFF-ws09.md`.
6. **The rest of WS16**, after those:
   - **Checkpoint N** (part one's steps 9 to 11, never built): the list of what was not delivered and the cutover's record; the Media manager seat's News posts and site banners (`functions/api/admin/posts.ts` still asks for an admin); and "Groups of members". Read `ws16-manifest.json` slices 9 to 11 against `main` first; much has moved.
   - **Checkpoint O** (step 12): Resend removed, about 30 days after Amazon carried all mail cleanly. All mail moved on Saturday, November 28, 2026, so not before about Monday, December 28, 2026, and on the go-ahead that it ran cleanly. Before it: check which host sends the sign-in emails (see "Steps done by hand"). `scripts/send-launch-emails.mjs` still sends through Resend if run; retire it then. Step 12 was planned before the page existed: read it again against `main`.
   - **Checkpoint R** (page steps 10 to 12): adding people (partly met by decisions 85 and 86; left are a spreadsheet import, whether the Media manager seat's holder may add addresses, and whether the people added are kept as a group to reach again), a page on the site for each issue (needs a board that is approved; it is also the fallback where a phone mail app ignores the "In this issue" links), and a photo with the plain top (needs boards).
7. **Older items, none started:**
   - Delete member on `main` removes some of a member's rows and then fails for almost any real member, and writes nothing to the activity log. Was told on Monday, November 16, 2026 not to use it. The briefs are `briefs/member-delete-brief.md`, `member-delete-the-path-and-the-references.md`, `member-delete-what-should-happen.md` and `member-delete-from-the-clubs-stream.txt`; an older all-or-nothing version sits unmerged on `origin/audit/integrity-and-tests`. Check all of it against `main`, and confirm what a delete does for a member who created an event or is named in the activity log (recommended: refuse and say why).
   - Sends with no pause and no count of what was left: the two loops that email when registration opens (they stop at the first refusal for sending too fast), and "Email all entrants" (`announce.ts`), which is all a club or regional representative can send today. Group email has no cap on tries under the engine's rules, no stop, and no guard against a second press.
   - Mail set off by a person (a registration's confirmation, a support reply, reminders) gets one try and is not kept if refused.
   - The capacity list waits for the go-ahead on its order: the home feed reads every event on each view; the signed-in dashboard reads all registrations; no paging on tournaments, admin members, the recipient preview or the export; two indexes missing on payments; search stops past 500 rows.
   - Link previews for news and tournament pages escape only the quote mark in the title and description.
   - "USCF" still shows in the event wizard, the event console, the members table's search hint, the family card and the US Chess search box. Settle the scope; leave the export's column name alone unless the importer agrees.
   - The new look's go-live plan: `briefs/new-look-go-live-brief.md` and its two companions, written on Monday, November 16, 2026. Its four faults were handed to the clubs stream on Thursday, November 26, 2026 and are stopped until last, by the choice.

## The whole road

The order, where it differs from the brief's own phases, wins. Brief 1.5, which would have written this order into `REDESIGN_SPEC.md`, was never written.

1. **Now, the mail stream:** the list above.
2. **Now, the clubs stream (WS09):** its pull requests 160 and 161 (158, 159 and 162 are merged); then the map circle step, the officers rework, club photos (migration 0074 or later, agreed with this stream first; it binds the preview picture bucket, and that stream warns before it does), LCA Observers creating tournaments, and pictures for the people on the governance page. `newClubs` goes on only with the new look.
3. **The new look and menus go live** after the newsletter is out (decision 69): `newLook`, `themeHeritage` and `newNav` together, by the go-live plan, after its four faults.
4. **Then, in the order:** WS10 (results archive, champions, news and recaps), WS14 (governance and board), WS08's admin home, which also gives Group email's remains their place, then WS02's steps 10 to 19 (search, the event strip), then WS03 (homepage) and on: WS04 (event discovery), WS05 (event page), WS06 (registration and households), WS07 (live mode), WS08's console after those three, WS11 (scholastic), WS12 (membership and giving), WS13 (My LCA), WS15 (scanner). None of WS03 to WS07 and WS10 to WS15 has a manifest yet: each starts with a plan in the form of `ws09-plan.md`.
5. **Small pieces with a plan and no date:** the US Chess rating upload fix (`uschess-fix-brief.md`; it needs four answers and lands before WS08's rating report); `rosterShortNames` (off until an answer comes two questions and sees a picture, decision 71); `standingDirectors` (off until the items in `HANDOFF.md`, "What comes next").
6. **Near the end:** The review of which other managed services the site should connect to; and last of all the walkthrough for the board.

A date that matters: December 2026's board meeting, about Friday, December 18, 2026, the day not sure (decision 90). The board and the representatives are to be shown their tools there. Every switch still off, with what it waits for, is listed in `src/lib/features.ts` beside the switch.

## How a change is made

The method is "How a slice is built" in `HANDOFF.md`. What this stream does today, where it differs or adds:

- **Two lanes, by decision 89.** A small change (words and layout that touch no sending, money, sign-in, stored data or migration) gets one builder, one reader who did not build it, the record, and the full check. Anything else gets the full lane: Decision in the brief in the words given; tests first, seen failing for the right reason; two reads by readers who did not build it; the mends; the record (a block in `REDESIGN_STATUS.md` and a record test); a last read of the whole; and, for any step with a migration, a close that checks the record's claims against the code and what the merge does as shipped with every switch.
- **One change, one branch from `main`, one draft pull request.** GitHub removes a pull request's branch at the merge; start each change on a fresh branch.
- **The full check, before every commit.** The script is on this branch only, so run it from a worktree of this branch against the change's own worktree: `<docs worktree>/docs/redesign/tools/full-check.sh <the change's worktree> <a folder for its logs>`. It runs lint, the build and the bundle check, the type check, the unit suite, the integration suite, the browser suite and a dry run of the scheduled-jobs worker, in parts that each leave a marker, so after a cut the same command goes on from the part that was cut. About 30 minutes. The log's last line says whether every part passed. Lint on `main` stands at 13 errors and 11 warnings and must not rise.
  - Run nothing else heavy while it runs: no other test run, no wide search, no pictures, no measuring of folders.
  - Never run the integration suite between about 11:45 PM and 12:10 AM UTC until the small mail change's fixed clock lands.
  - Some cases fail only under a full run's load and pass alone: `test/unit/admin-newsletter-chooser.test.tsx`, `test/unit/region-events-pages.test.tsx`, `test/a11y/nav.spec.ts` near line 3779, `test/a11y/chess-data-edges.spec.ts` near line 368. Run the file alone three times before calling it a fault, then let the same command go on.
  - The browser part can die whole with the local server's own "Network connection lost". Run that part once more on the unchanged tree and say so plainly; a third run is not a plan.
  - Test runs leave folders in the machine's temporary directory. Clear them, with no test running, when less than about 3 GB is free.
- **Lists a new endpoint or page file moves,** so name them in the brief: `test/unit/routes.test.ts` and six of the clubs stream's record tests hold the count of API handler files (110 on `main`); `api-split-modules`, `api-split-tool`, `api-exports`, `api-split-records-closed`, `contract-coverage`, `contracts-layer`, `route-audit`; a new admin handler joins the lists in the integration tests `media-manager-officer` and `media-manager-reach`; `goldText.test.ts` and `raw-colours.test.ts` hold line numbers and counts for each page file. Never add a helper that is not exported to an area's `api.ts`.
- **The worker's size.** Every change that touches the daily-emails worker runs its dry run and writes the upload size in its record. The guard is 160 KiB, gzip 48 KiB (decision 94); on `f937aca` it is 125.06 KiB, gzip 34.59 KiB.
- **A test that reads the whole tree may need its own time limit.** Step 25's record test did, and `main`'s CI was red until 168 gave it 30 seconds.
- **Anything that changes a fixed bar's or the page head's height** needs a measurement in a real browser and pictures after the mend; the unit tests have no layout. Take pictures with the headless shell, which draws the email's preview sharp.
- **Commits and pull requests** are made under the repository's own name and say nothing about how the work was made. GitHub adds a tool footer to every pull request's text; only the GitHub editor removes it, by hand. The repository's own name on a commit is the one name this repository holds.
- **GitHub from a cloud machine:** only the REST form `gh api` works. A pull request is made ready with `gh api -X POST repos/{owner}/{repo}/pulls/{n}/ccr/ready_for_review`; checks are read from `repos/{owner}/{repo}/commits/{sha}/check-runs`.
- **Before a merge:** `main` has not moved since the full check, and `git merge-tree --write-tree origin/main <head>` gives the tree the full check ran on. If `main` moved, take it in and run the full check again. No merge on the day of the first real newsletter, while a newsletter is sending, or near a scheduled send.
- **The merge** waits for a go-ahead, by number (decision 42). It is a merge commit, titled "<the pull request's title> (#N)", with a plain body that ends "Merged <weekday, date>, at <time> CST."
- **After every deployment, by anyone,** wait for the live site's main script to change its name, then three read-only requests from outside (decision 84):
  - `curl -s -o /dev/null -w '%{http_code}' -H 'Authorization: Bearer not-a-real-token' https://www.louisianachess.org/api/me/media-manager` answers 401. A 500 means the site's secrets came up empty.
  - `curl -s -o /dev/null -w '%{http_code}' https://www.louisianachess.org/api/clubs/confirm/not-a-real-link` answers 400. A 503 means the club link key is missing.
  - `curl -s -o /dev/null -w '%{http_code}' -X OPTIONS https://www.louisianachess.org/api/mail/ses-events` answers 204. A 404 means the topic's name is missing.
  Then see that "Deploy scheduled-jobs worker" ended green, and tell the clubs stream `main`'s new id. After a merge that changes the worker, nobody presses Send until that deploy is green.
- **Afterwards:** the decision and the merge go into `ws16-decisions.md`; this sheet's "Where it stands" and "In hand" are brought up to date; and the next change on `main` writes the merge into `REDESIGN_STATUS.md` and moves any record test that still says "not merged". If the clubs stream pushed to this branch first, merge its push in; never rebase this branch.
- **Between the streams:** whichever merges second regenerates the database staging (`npx drizzle-kit generate` must then report no changes), renumbers its snapshot and moves the migrations folder's figures. `SHIPPED_ON` in `test/a11y/builds.spec.ts` keeps every name both streams added. This stream holds migration numbers 0062 to 0064, unused. Tell the clubs stream before taking a number or changing a file both streams hold. The clubs stream asks this stream for its next directed work when its own is done; keep a short list ready.
- **Times** are Central (CST), everywhere, in chat and in the records (decision 92). Read the clock (`TZ=America/Chicago date`) in the same command that writes a time. A weekday goes on every date.

## Security, as it stands

The list in `HANDOFF.md` under "Security" holds. Added since:

- The repository is public. No person's name and no real address in any file, commit or pull request. No working hostile address either.
- The site's secrets are set by hand, on production only, and are never set, read or printed by anyone doing this work: the two link keys, the club link key, the Amazon sending key and the topic's name among them. They are checked by name and kind only. A key must be of kind Secret, never Text: the next worker deploy drops a Text one. The topic's real name holds an account number and is written nowhere; scrub any 12-digit number from kept output. The preview environment holds no secrets, so signed-in pages are not tried on previews.
- A secret reaches only deployments made after it is saved: Sets a new key before the merge whose deployment must read it. When a link key changes, the site's two first, then the worker's, and only while no newsletter is sending or scheduled soon.
- Never run a command that prints a worker's plain variables. Live logs can hold addresses: keep only status, scrubbed lines and counts, and delete the raw file.
- Looks at the live site from outside are GET and OPTIONS only.
- On production data: counts and times, never addresses.
- No test, build or run makes a request to an outside service. Every dry run of the worker takes `WRANGLER_HIDE_BANNER=true WRANGLER_SEND_METRICS=false`.
- Nobody looks the association up by name on the web, and no research puts its name, the name or any address into a web request. Public DNS lookups of the domain and the providers' own documents are the exceptions.
- one never pastes a secret, an account number or an access policy into a message. Anything of that kind that does appear is never repeated or recorded. When one must set a key, give the exact path in the dashboard.
- No postal address in any email.
- Never cherry-pick or rebase from the old pull requests 20 to 55, 88 and 90 to 98: their commits carry a line this repository must not hold.

## Steps done by hand

- Before the first real newsletter, on the Newsletter page: "Send a test to me"; read the count; "Add people" and look; "Review and send", then "Not now".
- Two short tests since pull request 152: a test to a personal address from Group email's newsletter tab, and a note to "Specific people".
- A newsletter test opened in the Gmail phone app, in light and in dark, with pictures back; on an Android phone if one is at hand, whether the "In this issue" entries are underlined and still jump.
- One look at the Newsletter page on a real iPad held upright (Send must stay on the screen); the board uses iPads, and only one browser engine is on the machine that builds. Ask again after sending later changes the bar or the Send's window.
- One pass with a real screen reader over the Newsletter page and the event form, by hand or by a member named for it; and a two-digit year tried in the event form's date box on a phone.
- In Amazon: delete the old root access key and any spare key of the sending user, and say where the first keys came from; make the three alarms; look at Security Events; see that the custom MAIL FROM domain has gone from pending to success. One could not find some of these screens on Saturday, November 28, 2026: give the exact steps for today's console.
- In Cloudflare: enter the Facebook page token and the scanner's key again (empty since Friday, November 27, 2026; nothing is blocked by them).
- In the sign-in service's mail settings: which host sends the sign-in emails. If it is Resend's, only the host moves, before checkpoint O. And whether that project is on a plan that pauses after a week of little use.
- In DNS: delete the old web host's leftovers (an old DKIM key, an SPF record naming the old host, a broken root MX, an autodiscover record); they were still there on Friday, November 13, 2026. A public DNS lookup shows whether they are gone.
- Pause the weekday scheduled digest in the app if it is still running.
