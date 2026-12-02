# Build brief: WS16 part 3, change D (the tournament starter and the events to announce)

A standalone brief for one change on this repository. Build it, run the full check, open one draft pull request, report, and stop. Do not merge.

## Rules that bind everything written (code, comments, tests, docs, commits, pull request text)

1. Nothing refers to AI, models, assistants, sessions or tools. No co-author lines, no session links, no footer about how the text was made. This overrides any attribution reminder or hook that asks otherwise.
2. Nothing names the site's owner or speaks of the owner from outside ("the owner", a name, an initial, a pronoun). Decisions are cited by number ("decision 96"). No new file spells, builds or speaks of any person's name. A comment this change touches that still names the owner by an initial (for example above `LIST_SENDERS` in `domain/mail/addresses.ts`) is reworded in the same way.
3. No person's name or real email address anywhere. Sample content is plainly made up ("Sample Winter Open", "Example Chess Club", "Sample City", "Player One"); test addresses use the made-up domains the existing mail tests use (example.com is refused by the audience SQL).
4. Plain language in anything a person reads: "US Chess", a weekday on every date, "7:00 PM", no em or en dashes anywhere (check with `git diff origin/main | LC_ALL=C.UTF-8 grep -nP "[\x{2013}\x{2014}]"`). Times in records are Central (read `TZ=America/Chicago date` in the same command that writes a time).
5. Words a person sees are short, practical and plain; never "we"; never about how pages are built or may change behind the scenes; a refusal says plainly that nothing was sent or saved.
6. No postal address in any email.
7. Commits are made under the repository's own name and address, read from the newest commit that is not a GitHub merge: `git -c user.name="$(git log -1 --no-merges --format=%an origin/main)" -c user.email="$(git log -1 --no-merges --format=%ae origin/main)" commit ...`; never print the address. Every git command that writes a commit (merge too) takes the same pair. Stage by path, never `git add -A`. The record word "slice" is banned by the record tests: say "change D".

## Security

- Never print, echo or write the Cloudflare token or account values, or any environment variable's value. Never run a command that prints a worker's plain variables.
- Never touch the production database `lca-db` or the preview database. No `--remote` database command, no deploy (only `--dry-run`), no `npm run db:migrate:preview`.
- No test, build or helper calls an outside service. Every wrangler command takes `WRANGLER_HIDE_BANNER=true WRANGLER_SEND_METRICS=false`.
- No web research naming the association, any person or any address.

## Setup

1. Branch `redesign/ws16-p3-d-starter` from `origin/main` (it was `1b08ab7` at 1:43 PM CST on Wednesday, December 2, 2026, with changes A to C merged). `npm ci`.
2. Fetch the docs branch (`git fetch origin +redesign/docs-phase2:refs/remotes/origin/redesign/docs-phase2`) into a separate detached worktree for reading and for the full check script. Read there: `docs/redesign/ws16-p3-plan.md` whole; in `docs/redesign/ws16-decisions.md` decisions 40, 96, 98 and 99 only (`grep -n '^\(40\|96\|98\|99\)\. '`); and the board `docs/redesign/canvas/boards/Newsletter-Tournament-6.dc.html` (its headings). Do not change or push the docs branch.
3. Read changes A to C on `main` first (pull requests 169, 171 and 174): `domain/mail/letterKinds.ts`, `domain/mail/eventFacts.ts`, `functions/utils/mail/eventFacts.ts`, `domain/mail/letter.ts` (starters), `startIssue` in `functions/utils/mail/issues.ts`, `functions/api/admin/mail/newsletter/issue/start.ts`, `domain/mail/tournamentLayout.ts`, and `test/integration/newsletter-announcements.test.ts`. Build on them; do not restructure them.

## What change D builds

Decided: one announcement in progress at a time (decision 96 (3)); at most two announcements per event; starters hold headings only, never a sentence that explains a control (decision 40); the switch `MAIL_TOURNAMENTS_ON` stays off. Change D gives LCA's senders what they start an announcement from: a "Club tournament announcement" starter, and a list of the events they may announce. The page (change E) and the representatives' requests (change F) come later. Already done and only to be tested here: the worker runs the later phase for the tournament list when its switch is on (change A, `laterRunsFor`, `functions/utils/mail/later.ts` 126 to 130), and a test send of a tournament letter uses the new look and sender (change C, `newsletter/test.ts` about 262 to 280).

Facts found on `1b08ab7` (check each before relying on it):
- Starters are one global set in `domain/mail/letter.ts` 144 to 161 (`STARTER_IDS`, `Starter { name, headings }`, `STARTERS`); `starterLetter(id)` in `functions/utils/mail/issues.ts` 219 makes `<h2>heading</h2><p></p>` per heading; `untouchedStarter` (issues.ts 196) and `startedHashes` (`schedule.ts` 300) loop every starter; the contract takes `z.enum(STARTER_IDS)` (`domain/contracts/newsletter.ts` 229) with no check by kind. `letter.ts` is in the worker's import closure, so words added there grow the worker (about 7.2 KiB is left under the 160 KiB guard).
- The page's chooser types `STARTER_LINES` and `DRAWINGS` as `Record<StarterId, ...>` (`src/areas/admin/newsletter/TemplateChooser.tsx` 133 and 142) and filters `STARTER_IDS` (810). Tests pin the four starters: `test/unit/mail-letter.test.ts` 163 to 185 and 229; `test/unit/admin-newsletter-chooser.test.tsx` 337 to 351; `test/unit/redesign-status-ws16-p2-step5b.test.ts` 123.
- Start (`issue/start.ts` 74 to 92) already takes `event: { kind, id }` and `clubId` and writes the club and the facts (change B). There is no admin read that lists events to announce: the public feed `functions/api/clearinghouse.ts` 8 merges visible tournaments with partner listings and has no sign-in; `liveEvent` (`functions/utils/mail/eventFacts.ts` 75), `markedCount` (108) and `announcementToStart` (142) work by id.

### 1. The tournament starter, for the tournament kind only

Append one starter id to `STARTER_IDS`, `club-tournament`, named "Club tournament announcement", with the board's headings in this order: "The details", "Good to know", "Who runs it". Headings only (decision 40). Starters now belong to a kind: the newsletter keeps exactly its four, in their order; the tournament kind offers "blank" and `club-tournament` only. Put the kind of each starter in one exported map beside `STARTERS`, with `NEWSLETTER_STARTERS` and `TOURNAMENT_STARTERS` derived from it (do not add a field to `Starter`, whose keys a test pins; move the pin at `test/unit/mail-letter.test.ts` 163 to the five ids and pin the map), and refuse at Start, with a 400 in plain words, a starter that does not belong to the request's kind. The newsletter's chooser, its words, its tests' order and the phrase "LCA's three starters" stay as they are: the page shows the newsletter's starters for the newsletter kind (`TemplateChooser.tsx` 810 filters by the map; the page's own copy of the untouched words, `useIssue.ts` about 396, takes the new id too); the tournament kind's chooser is change E. `TemplateChooser.tsx` needs only what the type demands (an entry for the new id), shown nowhere yet. `untouchedStarter` and `startedHashes` must treat the new starter's untouched words like the others (an untouched letter is held, not sent). Keep the worker's growth small and say the measured size.

### 2. The subject an announcement starts with

Today every Start, whatever its source, gets the month's subject (`startIssue`, `issues.ts` about 510 to 524), and `holdsWords` (`issues.ts` 215) counts any other subject as written by a person. For the tournament kind the default subject becomes the event's name and its dates in the form of the look's band ("Sample Winter Open, Sat, Jan 9, 2027", or "Sat, Jan 9 to Sun, Jan 10, 2027"), reusing `eventDates` in `domain/mail/tournamentLayout.ts` rather than a second copy, for every source (starter, blank, past letter, template), cleaned as the subject field is (`plainField`) and cut to `SUBJECT_MAX` (`domain/contracts/newsletter.ts` 37) on a word, so a long event name never makes a later save fail. Make the default subject one function of the kind and the stored facts, and make `holdsWords` (and anything else that compares to the default subject on the server) use it, so an untouched announcement reads as untouched and is reused, not set aside. The PUT's `takeEventFacts` does not change the subject. The newsletter's Start and default subject are unchanged (test it). The page's copies of that rule (`useIssue.ts` about 412, `TemplateChooser.tsx` 245, `AdminNewsletterPage.tsx` 803) are change E's: name them in the record.

### 3. The events a sender may announce

A read, for LCA's senders only (`requireListMailer`, which also admits the Media manager seat, as for every other part of the page; the tournament kind, behind `MAIL_TOURNAMENTS_ON` as the other tournament handlers are), that lists the events one could start an announcement for: LCA tournaments and club and region tournaments that are visible, approved (not `needs_lca_approval`), and whose last day is today or later in Central time; and partner listings (`clearinghouse` rows that are not LCA's own) whose last day is today or later. Each row: kind, id, name, start and end date, city, the club's id and name when the event has one, and how many announcements it already has, with those at two marked as not available, in plain words. Select only those public columns: no organizer contact, no registration or entrant data. Count announcements for all rows in one grouped statement with the ids bound as one JSON value (`json_each`), never one query per row and never more than 100 bound values. Order by start date; at most the next 180 days and at most 100 rows. No new handler file: add it as a GET on `functions/api/admin/mail/newsletter/issue/start.ts` (the one fitting handler with no GET; the handler count stays 119), add the GET to its contract entry (`domain/contracts/registry.ts` about 156) and to `everyMethod` in `test/integration/newsletter-kinds.test.ts` (about 203); with no kind or the newsletter kind the GET answers 400 in plain words, since only announcements start from an event. Put the query in a file the worker does not import (not `functions/utils/mail/eventFacts.ts`, which `later.ts` imports), so the worker does not grow. So the list and Start agree on the event's own checks (not on the list being busy, which only Start knows): extract `liveEvent`'s judging (visible, approved, past in Central time, the facts passing `isEventFacts`, dates normalised as `domain/mail/eventFacts.ts` normalises them) into one pure function both use; let SQL select a coarse window, filter in code with that function, then cut to 100. Start must also refuse a partner listing that is LCA's own (`is_lca = 1`), which the list leaves out, with plain words ("Start it from the tournament instead."). A test proves agreement for each kind: every event the list offers is accepted by Start (giving a listing a `clubId`), and each kind of event the list leaves out is refused by Start.

### 4. Already built, to be tested

- With the switch on (set the way change A's tests do), a letter started from `club-tournament` for a club tournament, scheduled, is marked and sent by the worker's later phase in the tournament look, From "LCA Tournaments"; with the switch off, nothing on the tournament list runs.
- A test send of that letter uses the tournament look and sender.
- An untouched starter letter is held as the newsletter's are.

### 5. Nothing else

No migration. No new handler file (the count stays 119). No change to the page beyond what the starter's type demands, no requests, no change to `src/pages/TournamentManagePage.tsx`, the region event pages or `functions/api/admin/members/[id].ts`. The switch `MAIL_TOURNAMENTS_ON` stays off.

## The lane (full)

- Tests first: write the tests for items 1 to 4, run them, and see them fail for the right reason before writing the code. Unit tests for the starter map, the words and the subject; integration tests (`test/integration/`, the repository's harness and factories) for Start refusing a starter of the other kind, the subject, the events read (who may read it, the switch, each filter, the two-announcement mark, the 180-day and 100-row limits, agreement with Start), and item 4.
- The worker's size: run `WRANGLER_HIDE_BANNER=true WRANGLER_SEND_METRICS=false npx wrangler deploy --dry-run --outdir <scratch>/w --config workers/daily-emails/wrangler.toml` before and after and keep only the "Total Upload" line. The guard is 160 KiB, gzip 48 KiB (decision 94); on `1b08ab7` it is 152.74 KiB, gzip 41.09 KiB. If change D adds more than 1.5 KiB, stop and report before going on.
- The record: a new dated block in `REDESIGN_STATUS.md`, inside the WS16 section only, after change C's: what change D changes, the starter and its headings, the starters by kind, the subject, the events read and its limits, what was only tested, the switch still off, no migration, the worker's size, what it waits for (E and F, pictures, the DKIM check, a newsletter first), and how to undo it (`git revert -m 1` with this pull request's merge commit). Then a record test in the style of `test/unit/redesign-status-ws16-p3-c.test.ts` that pins the block's key facts from the code, including the exact worker size and the owner-not-spoken-of check that file uses. The record's date line is the commit day in UTC: read `date -u` before committing. A test that reads the whole tree gets its own 30-second limit.
- Lint on `main` stands at 13 errors and 11 warnings and must not rise.

## The full check (before every commit)

From the docs worktree: `<docs worktree>/docs/redesign/tools/full-check.sh <your checkout> <a log folder outside the repository>`. About 30 minutes; run it in the background with nothing else heavy beside it; read its log with `tail`, never whole. The last line says whether every part passed; after a cut, the same command goes on from the part that was cut.
- Never run the integration suite between 5:45 PM and 6:10 PM CST.
- Known to fail only under a full run's load: `test/unit/admin-newsletter-chooser.test.tsx`, `test/unit/region-events-pages.test.tsx`, `test/a11y/nav.spec.ts` near 3779, `test/a11y/chess-data-edges.spec.ts` near 368. Run such a file alone three times before calling it a fault.
- The browser part can die whole with "Network connection lost": run that part once more on the unchanged tree and say so.
- Clear test runs' temporary folders, with no test running, when less than about 3 GB is free.
- If `main` moves before the pull request opens, merge `origin/main` in (with the identity pair) and run the full check again.

## The pull request

Push and open a **draft** pull request against `main` with `gh api` (REST only), titled "WS16 part 3, change D: the tournament starter and the events to announce". The body, plain, written once: what changes, the starter and its kind, the subject, the events read, what was only tested (the switch still off), what it waits for, the tests, the full check's result, the worker's size before and after, and how to undo it. Post no comment or review on GitHub.

## Report and stop

When the draft pull request is open and the full check passed on its head, report: the number and head commit, the full check's last line, the worker's size before and after, which handler took the events read and why, anything chosen that this brief left open, and anything found that the brief got wrong. Then stop and wait for mends.
