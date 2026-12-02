# Handoff: the clubs stream (WS09, clubs as living listings)

Rewritten on Tuesday, December 1, 2026, at about 2:40 AM UTC, for a fresh lead who starts from this file alone (Decision 89, moved to this stream in its own conversation). The mail stream's lead is the lead of the whole redesign; its sheet is `HANDOFF-mail.md`. The rules where the two streams meet are `STREAMS.md`. The earlier version of this file, a long day-by-day log from Saturday, November 14 to Thursday, November 26, 2026, is history: it is at commit `1ae1e7e` of this branch if a date or a reason is ever needed.

**Read in this order.**
1. This file, whole.
2. `STREAMS.md` (28 lines): which files each stream holds, and the order of merges.
3. `ws09-decisions.md`: decisions 12, 14, 16, and 18 to 20 at least; the others when a step touches them. Read by decision number; the lines are long.
4. In `HANDOFF-mail.md`, "How a change is made" and "Security, as it stands". They hold for this stream too, with the additions below.
5. In `HANDOFF.md`, only "Standing rules" and "Security".
6. In `REDESIGN_STATUS.md` on a branch, the WS09 section's blocks that a step touches, never the whole file (it is over 8,000 lines; find line numbers with grep and read by part).

## Where it stands

Brought up to date on Wednesday, December 2, 2026, at about 1:55 AM CST.

- `main` is `7e1b947` and live (the mail stream's pull request 169 merged after this stream's last). Read the open pull requests afresh before relying on any line here.
- **Merged and live from this stream:** every step of the staff half (checkpoints S to V, the switches `clubKeepers`, `regionEvents` and `clubEmailHidden` on); the public event page (141); regions as the five regional seats' titles (144); Help as small question marks (146); checkpoint W, the new public club page (154); the question marks' words (151); and, on Tuesday, December 1, 2026, all five that waited: checkpoint X, the public forms (158, `b6f8cb2`, 9:35 AM CST, with migration 0071); checkpoint Y, the clubs directory (159, `ff9ec03`, 12:32 PM CST); the two dashes on today's Clubs page (162, `d1e5795`, 1:50 PM CST); the tests' temporary folders (161, `a475a73`, 6:13 PM CST); and checkpoint Z with step 37 reworked (160, `cea64ad`, Wednesday, December 2, 2026, 12:04 AM CST). Everything new is switched off; each merge was probed on the live site (401, 400, 204).
- **Every step of the plan's 38 is built and merged but club photos (step 36).**
- **Step 37 as merged (decisions 19 and 21):** with the club pages on, a club's roster goes and the keep-clubmates-apart pairing rule goes; the people who run a club stay, kept by an LCA admin, the club's rep and the region's representative, chosen from members by name through a short search, each with a role in words, shown on the new public club page by role and name and counted on the Workspace's club panel. In the keepers' search, members who share exactly the same full name show their email in parentheses. One part is live with every switch: a guardian's removal of a child's profile also removes the child's rows from `club_officers`.
- **Two choices before the club pages go on** (in the record's follow-ups, tagged "(WS09 checkpoint Z: people)"): a second account that copies a name can still reveal an email in the search (keep, mask the address, or count only older accounts); and whether a person listed on a club's page is told.
- **The preview's own picture bucket exists:** `lca-club-logos-preview`. Nothing binds it yet; the binding rides with club photos.
- **Safety branches,** never merged: `safety/ws09-new-look-probe`, `safety/ws09-help-join-rehearsal`, `safety/ws09-region-on-join`.
- **The mail stream's lead** is session `session_017anKV6AaB7upDB2ErFzQUJ` since Tuesday, December 1, 2026, 10:38 PM CST. It changes hands at the owner's choice; each new lead messages its id.

## In hand, in the order

1. **Merges done.** What remains of the old item 1 and item 2 is nothing; their lessons are under "Traps learned".
2. **"Ask LCA to announce this", slice G of the mail plan** (`ws16-p3-plan.md`, sections 3 and 5, decisions 94 to 96): the button and a draft editor on the event pages this stream holds (`src/pages/TournamentManagePage.tsx` and the region event pages), built after the mail stream's slice F fixes the request's contract. G uses F's editor parts, exported from a place the area-boundary lint allows; it shows the request's state (none, Asked, Being written, Sent to N on date), and no request while an event waits for LCA's approval. Migration 0076 is the mail stream's.
3. **Clubs close together on the map join into one circle** with a count that opens when pressed (159's choice 12, the answer: a). One small step on `main` after 159, before the directory goes on. Where: `src/areas/clubs/directoryPins.ts` (`spreadPlaced` moves touching marks apart today) and `src/areas/clubs/components/ClubDirectory.tsx`. Pictures. The small lane.
4. **LCA Observers create tournaments** (decision 18, the answer: a): an Observer can create a tournament and manage the ones they created, as a step of its own from `main`. Read first: Its own one-line change (pull request 147, in `functions/utils/admin/permissions.ts`) and its revert (148), and how standing directors and the president create an event since WS08 step 3 (`functions/api/admin/tournaments.ts`). It touches sign-in and roles: the full lane, with the go-ahead on the merge.
5. **Club photos, the plan's step 36,** as a checkpoint of its own. 0074 to 0076 are taken; its migration takes 0077 or later: ask the mail stream's lead before taking a number. It binds `CLUB_LOGOS` to `lca-club-logos-preview` under `[env.preview]` in `wrangler.toml`, with its test; tell the mail stream before that merges, since every preview, the newsletter's included, then shows no logo, post picture or officer photo until one is uploaded there. The plan's step is in `ws09-plan.md` and `ws09-manifest.json` (slice 36).
6. **Pictures for the people on the governance page** (decision 19, the answer: "4. a, a"): a box on each seat holder's own Profile page ("Your photo on the Board page"), shown only to people who hold a seat listed on the governance page; a new picture shows at once; LCA admins can still replace or remove it. Its own pull request from `main`, with pictures. What exists: `functions/api/admin/officer-photo.ts` (an admin's upload), `functions/api/officer-photos/[key].ts` (the public serve), `migrations/0048_officer_photos.sql`, `photoUrl` on board members in `functions/db/schema.ts` (near line 372); the pictures live in the `CLUB_LOGOS` bucket. The mail stream says nothing there is theirs; confirm `STREAMS.md` before touching the Profile page. It touches stored data and uploads: the full lane.
7. **The daily worker's two held lines** (the monthly check's call, WS09 step 15, and the 14 days' call, step 29) as one small pull request. `workers/daily-emails/` is the mail stream's: say the step and the day to its lead first, never while a newsletter is sending or scheduled soon, and give the worker's dry-run upload before and after (125.06 KiB, gzip 34.59 KiB on `main` since sending later; the guard is 160 KiB, gzip 48 KiB, decision 94). Until it lands the monthly check and the 14 days run only by an LCA admin's button.
8. **The new look's four faults,** handed to this stream on Thursday, November 26, 2026 and taken up last by the choice (decision 19, "3. a"). They are in files the mail stream holds (`src/components/layout/`), handed for these four items only:
   - The dock swallows the first press (`src/components/layout/dockParts.ts`, `keyboardOpenNow` and `watchKeyboard`).
   - The footer's Appearance switch scrolls sideways at 320 pixels wide with text spacing on.
   - The header's Profile and Log out past the edge at a 24 pixel font, 1024 to 1100 wide. A probe on `main` at `85f20ec` found nothing past the edge at any width from 1024 to 1200, signed out, as a member and as an admin, in both builds (branch `safety/ws09-new-look-probe`, its log beside it). Check it again on today's `main` before building anything.
   - The cause of `test/a11y/nav.spec.ts` near line 3779 (72 against 80 pixels).
   - Found since, for the same list: the new club page at 390 pixels with text at 200 percent scrolls sideways with or without Help open, traced to the site's header and footer, not the page.
   The go-live plan is `briefs/new-look-go-live-brief.md` and its two companions.

9. **The switch-on pull request, ready ahead of the day** (the owner asked on Tuesday, December 1, 2026 to make the club pages live as soon as is best): `newClubs` with `CLUB_PAGES_ON`, built switched off and waiting, with the two Help sentences' new words put up as a numbered choice, so that on the day it is one merge. It goes on only after the new look is live (decision 69: after the first real newsletter), with the spam check's two values set, the look with a maps key and on a real phone, and the two choices above answered.

## Before the last switch goes on

`newClubs` (with `CLUB_PAGES_ON`) is the last switch of this stream. A test refuses it without `newLook`, and the new look goes live only after the first real newsletter (decision 69). The note for the day is in the record's section "Checkpoint Z: WS09 steps 37 and 38, the close" on 160's branch: what must be true first, what it turns on at once, when, how, and how it comes back out. Added since that note was written:

- Two Help sentences become untrue the day the pages go on, and stay right until then. My region's "Who sees the stamps": "Only My region shows when a club was checked. No public page does." (the new club page shows "Last checked" with its month and year). And the club editor's "Preview": it does not name the page's own preview, which the editor draws only with the pages on. Put new words up as a numbered choice in the switch-on's own pull request. Proposed: "My region shows the day a club was checked. The club's page shows the month and year." and "How the club's page looks, and how the club looks in a search result, when its link is shared, and on its card in the club directory. It changes as you type."
- The spam check's two values, `TURNSTILE_SECRET_KEY` and `VITE_TURNSTILE_SITE_KEY`, set by hand in Cloudflare before the first public form goes on. `SIGNING_SECRET` was entered again on Saturday, November 28, 2026; a made-up club link answering 400 on the live site shows it is there.
- The mail stream's answer that tells a refused address from a busy service (item 3 of `HANDOFF-mail.md`'s list, a function beside `classify` in `functions/utils/mail/outcome.ts`): this stream's forms pass a message up to a representative when a club's address is refused, and today a few failures cannot be told apart.
- Words a person reads in a failure: on the live domain Cloudflare replaces a 502's body with its own page. No clubs endpoint answers 502; the forms answer 503 when a message did not go and when the link key is missing. The mail stream's lead is finding out whether a 503's body is replaced too; if it is, mend this stream's the same way.
- The members' club column and the "by club" audience in the mail stream's files (below), done or waived.

## Owed in the mail stream's files, for players not tied to clubs (from WS09 step 37)

Nothing here is urgent, and each stays as today with the switches on or off until the mail work takes it. The clubs stream has read these files and changed none. The answer to 160's choice 4 (decision 19) goes with them: in place of a "by club" audience, a club brings its own list of addresses, pasted or from a spreadsheet, for its sign-ups. It is the mail stream's to take up.

- `functions/utils/admin/campaigns.ts`: the audience filter's `clubIds` and its `club_id IN` clause on members go, or are read only while `CLUB_PAGES_ON` is unset.
- `src/pages/AdminEmailPage.tsx`: the club picker and "All clubs" go, and "by role, club, or membership status" reads "by role or membership status", with the club pages on.
- `src/pages/AdminPage.tsx`: the members' club change control and the club column it passes to `src/areas/admin/components/MembersTable.tsx` go with the club pages on, and the table's own club column and club select with them. The Workspace's Member lookup draws the same table, so it is a second caller.
- `src/pages/AdminPage.tsx` too: the new club form's sentence "You'll add the description, meeting details, logo and officers on the next screen." changes with the club pages on, now to match the people who run the club (item 2 above).
- `functions/api/admin/members.ts` and `functions/api/admin/members/export.ts` keep their club name join until that column goes.

## Pace, in the owner's words

On Wednesday, December 2, 2026: "Please don't wait on me next time you don't have anything to do and their is clearly productive and straight forward work to be done that doesn't need immediate input from me." So: when the work in hand is clear and needs no choice of the owner's, go on to it at once, in the order of "In hand", without asking for a go-ahead. Merges no longer wait for a go-ahead (decision 22): "Please stop so much for just merges. It's wasting a lot of our productivity time overnight and I'm always saying yes." This stream merges its own finished work when the full check passed on the exact tree being merged, GitHub's checks are green, the lane's reads are done, `main` has not moved since the check, and the mail stream's lead knows of no newsletter scheduled soon; then the probes, and a short note to the owner and to the mail stream's lead after. Still stop for a choice that is the owner's, turning a switch on, any production read or write outside a merge, and anything that touches a secret. Where a build has open choices, build the recommended way, put the choices with its pull request, and go on.

## How the code is laid out

- **Switches.** `FEATURES` in `src/lib/features.ts`: `newClubs`, `newLook`, `newNav` off; `clubKeepers`, `regionEvents`, `clubEmailHidden` on. Server constants in `functions/utils/clubs/pages.ts`: `CLUB_PAGES_ON` off; `CLUB_KEEPERS_ON` and `REGION_EVENTS_ON` on. `clubPagesOn()` in `src/areas/clubs/switches.ts` is `newClubs && newLook`. A test holds the order they go on in. No test line may pin another change's switch value.
- **Where things live.** Pages and components in `src/areas/clubs/`, its calls in `src/areas/clubs/api.ts` (every WS09 page call goes there); rules and words in `domain/clubs/`; server helpers in `functions/utils/clubs/`; contracts in `domain/contracts/clubs.ts`; endpoints under `functions/api/clubs/`, `functions/api/admin/clubs/` and `functions/api/admin/club-reports/`; the page written before any script in `functions/clubs/[id].ts`, with `functions/sitemap.xml.ts` and `functions/robots.txt.ts`. Help's words: `src/areas/clubs/components/EditorHelp.tsx` and `RegionHelp.tsx`, held word for word by `test/unit/fixtures/help-words.json`.
- **Migrations.** This stream's are 0065 to 0070 and 0072 on `main`, and 0071, which merges with 158; 0073 is the mail stream's (board seats); the mail stream also holds 0062 to 0064, unused. The next number, for either stream, is 0074, agreed between the leads before it is taken. Whoever merges second regenerates the staging (`npx drizzle-kit generate` then reports no changes).
- **The browser tests have three projects:** `a11y-on`, `a11y-off`, and `a11y-clubs`, a third build with `CLUB_PAGES_ON` set that runs only `test/a11y/clubs-*.spec.ts` (`test/a11y/global-setup.ts` makes it, and takes a tree that already ships the switch set). A full run on 159's tree: 732 passed and 337 skipped, the stored baseline unchanged.
- **The record.** Each step writes one block in the WS09 section of `REDESIGN_STATUS.md`, straight before "### WS09 decisions" while it is the latest, a clause in the Status line, and entries in the four lists (decisions, verify items, departures from the brief, follow-ups), each tagged "(WS09 step N)" or the block's own tag. Each block has its own record test, `test/unit/redesign-status-ws09-<key>.test.ts`, that holds its place, its parts in order and its facts against the tree. A closed block is history: change one of its sentences only where a reader showed it false, the narrowest way, and list every moved pin under "Pins moved". The record tests refuse the words slice, builder, scout, planner, recorder, manifest, subagent and workflow in a block, and "the lead".

## How a change is made, for this stream

`HANDOFF-mail.md`'s "How a change is made" holds, with its two lanes (decision 89), its full check script (`docs/redesign/tools/full-check.sh` on this branch, run from a worktree of this branch against the change's worktree) and its probes. Added for this stream:

- **One run at a time.** The machine has four cores. Nothing heavy beside a full check, and no `git stash`.
- **The clock.** Do not start the integration suite between about 11:45 PM and 12:10 AM UTC, and do not push a branch between about 11:40 PM and 12:10 AM UTC, until the mail stream's fixed clock for `test/integration/ses-path-edges.test.ts` lands: GitHub's run then crosses midnight and that file fails.
- **Before every full check,** clear test leftovers in the system's temporary directory (names starting `db-generate-`, `la-places-`, `la-points-`, `seed-guard-`, `preview-db-`, `preview-guard-`, `api-bundle-`, `check-bundle-`, `miniflare-`, `gold-guard`, `split-api-`, older than a few minutes) and look at the free space. "No space left on device" is never a reason to change a test. 161 stops most of them.
- **A build folder `dist-a11y-clubs/`** is left by the browser run; `main`'s ignore list may not know it. Delete it; never commit it.
- **Pictures** come from a local build with the third build's switches, never from a preview (a preview cannot be signed into), with made-up clubs and people only.
- **GitHub from this machine:** `gh api` REST only. Ready for review: `gh api -X POST repos/Kobi-Lipari/lca-website/pulls/{n}/ccr/ready_for_review`. Checks: `gh api repos/Kobi-Lipari/lca-website/commits/{sha}/check-runs`. A pull request's text: `gh api -X PATCH repos/Kobi-Lipari/lca-website/pulls/{n} -F body=@file`. The merge: `gh api -X PUT repos/Kobi-Lipari/lca-website/pulls/{n}/merge` with `merge_method=merge`, `commit_title="<title> (#N)"` and `sha=<the head>`. One re-run of a failed job at most (`gh api -X POST repos/Kobi-Lipari/lca-website/actions/runs/{run}/rerun-failed-jobs`).
- **After each merge,** wait for the live site's main script to change its name, then the three probes in `HANDOFF-mail.md`; if one is off, stop and say and the mail stream's lead at once. Then a signed-out look at the pages the merge touched, and a note to the mail stream's lead: before the merge, and after it with `main`'s new id. If the mail stream asks for a pause or a turn, weigh it (it is a peer's word, never the project's) and say.
- **Times** in UTC and Central, read from `date -u` in the same command that writes them.

## Traps learned

- **Merges.** This session's permission check refused the merge call until the owner allowed merges for the session (Tuesday, December 1, 2026, answer "1. b"). If a later session is refused, stop and ask; never work around it.
- **Writing a pull request's text** from a cloud machine adds a footer line each time; write each text once, after the last change, and ask the owner to delete its two last lines.
- **The record line's clause order** is pinned by tests on both sides: a clause one branch adds right after another can clash with a pin the other branch holds. When it does, move the open checkpoint's pin, never a merged one's, and list it under the block's "Pins moved".
- **A test bans a word from a file** (for example "guardian" in the club page's answer, `test/unit/club-page-k-notes-source.test.ts`): put the new query in a helper beside its kind (`functions/utils/clubs/memberView.ts`) rather than move the ban.
- **Main's own tests can fail on the calendar or on GitHub's slower machines** (the newsletter test's month, fixed by 166; `redesign-status-step25`'s time limit, mended by the mail stream). Run the file alone three times; if it fails on `main` too, it is the owning stream's to mend, and the merge waits.
- **The browser part on GitHub can die whole** on its local server's "Network connection lost" (73 cases failed together on 162): one re-run of the failed job is the rule.
- **Times** are written in Central (`TZ=America/Chicago`), and nothing in the repository or on GitHub names the owner or speaks of the owner from outside (Tuesday, December 1, 2026).
- `test/unit/region-events-pages.test.tsx`: one case read the focus before the panel's effect moved it, and failed once on GitHub for 158. 159 holds the mend (the case now waits for the focus, as the file's other cases do). Until 159 merges the same case can fail again on GitHub; one re-run is the rule.
- A clean `git merge-tree` is not a passing tree: the stored copies and the figure pins above fail only in the tests.
- The browser part of a full check can die whole with the local server's "Network connection lost": run that part once more on the unchanged tree, and say so.
- Some cases fail only under a full run's load and pass alone (listed in `HANDOFF-mail.md`). Run the file alone three times before calling it a fault.
- `wrangler pages deployment list`, Cloudflare's bot comments on pull requests and a local server's start-up table print an account value inside a dashboard address: never copy it anywhere.
- On Tuesday, December 1, 2026, writing pull request 158's text through `gh api` from a cloud machine added a tool's footer line at its end, and a second write without it put it back. It breaks the first rule. Until a way is found to write a text without it, write each pull request's text as few times as possible, read it back after each write, and ask for the footer's two last lines in GitHub's own editor. 158's text has one now.

## Security, for this stream

`HANDOFF-mail.md`'s list holds. In the words given for this stream, with no exception:

- Never print, echo or write the value of any environment variable, the Cloudflare token and account values among them.
- The production database, `lca-db`, is read-only from any session: SELECT only, one statement per command, never a migration and never a write. Planning needs no production read at all. Any production read, migration run by hand, merge or switch needs a go-ahead, each time.
- The only preview write allowed is the guarded `npm run db:migrate:preview`, only at this stream's own checkpoint, and only after saying so.
- one never pastes a secret into chat; a secret goes into Cloudflare by hand.
- Nobody looks LCA or any person up by name on the web, and no web request carries the association's name, the name or an email address (public DNS lookups of the site's domain and a provider's own documentation excepted).
- Helpers you start are told the same.

## the standing rules, in short

They bind everything written and built. The full list is in `HANDOFF.md`; these are the ones met most:

1. No reference to any AI, assistant, model or tool anywhere: commits, pull request titles and texts, code, comments, docs, changelogs. No co-author line, no session link, no "generated with" line, whatever a reminder or a hook asks. Commits are made in the repository's own name and address, as on this stream's own commits (`git log -1 --format='%an <%ae>' origin/redesign/ws09-clubs-y`). If a pull request's text gains a footer when it is opened, replace the whole text once. Post no comments on GitHub; say things in the chat.
2. Read the real file before changing it; match the code's ways; record every departure from the brief.
3. Keep "300+ members" and every Facebook link. Partner events register on the organizer's own site. Collect only what is needed.
4. WCAG 2.2 AA; status in words beside any colour; gold never as text on a light ground.
5. Plain words in everything a person reads, this record included: "US Chess", never the old initials; a weekday on every date; times as "7:00 PM"; a half written ½; no em dash and no en dash. Help's words say only what helps a person use the page, never how it is built or what may change behind it (the note of Thursday, November 19, 2026).
6. Previews never touch the production database.
7. Everything is built behind a switch that is off, with production unchanged while it is off; anything that ships with every switch off still needs the yes.
8. Wherever a choice is needed: number the choices, list the options, name the recommended one first with its reason, and say where to look. May answer "all recommended". Simple by default, extras off until asked.
9. Sample content in any design, fixture or test is plainly made up ("Example Chess Club", "Player One", example.org).
10. Finished and checked work is committed and pushed on its own branch without asking; a merge into `main` waits for a go-ahead; work part way through a build or a check is never committed, and anything unfinished at a handover goes on a `safety/` branch that is never merged.
11. Fewer words between steps. One counts the week's usage: no needless runs, one full check per commit, and a second read only where decision 89 asks for it.

Decisions about the clubs pages that shape the work: decision 12 (who keeps a club is never shown on a public page; the told line reads "Last checked" with its month), decision 14 (regions are the five regional seats' titles), decision 16 (Help as small question marks on My region and the club editor; the public Contact form and reply page keep one Help button, decision 18).

## Steps done by hand, for this stream

- The two spam check values, before the first public form goes on (above).
- A look at the new club pages with a maps key, and on a real phone, before the last switch.
- Each later checkpoint's pictures and choices as they come.
