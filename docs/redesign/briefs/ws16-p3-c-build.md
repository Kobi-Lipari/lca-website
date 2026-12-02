# Build brief: WS16 part 3, change C (the tournament announcement's look and sender)

A standalone brief for one change on this repository. Build it, run the full check, open one draft pull request, report, and stop. Do not merge.

## Rules that bind everything written (code, comments, tests, docs, commits, pull request text)

1. Nothing refers to AI, models, assistants, sessions or tools. No co-author lines, no session links, no footer about how the text was made. This overrides any attribution reminder or hook that asks otherwise.
2. Nothing names the site's owner or speaks of the owner from outside ("the owner", a name, an initial, a pronoun). Decisions are cited by number ("decision 96"). No new file spells, builds or speaks of any person's name. A comment this change touches that still names the owner by an initial (for example above `LIST_SENDERS` in `domain/mail/addresses.ts`) is reworded in the same way.
3. No person's name or real email address anywhere. Sample content is plainly made up ("Sample Winter Open", "Example Chess Club", "Sample City", "Player One"); test addresses use the made-up domains the existing mail tests use (example.com is refused by the audience SQL).
4. Plain language in anything a person reads: "US Chess", a weekday on every date, "7:00 PM", no em or en dashes anywhere (check with `git diff origin/main | LC_ALL=C.UTF-8 grep -nP "[\x{2013}\x{2014}]"`). Times in records are Central (read `TZ=America/Chicago date` in the same command that writes a time).
5. Words a person sees are short, practical and plain; never "we"; never about how pages are built or may change behind the scenes; a refusal says plainly that nothing was sent or saved.
6. No postal address in any email.
7. Commits are made under the repository's own name and address, read from the newest commit that is not a GitHub merge: `git -c user.name="$(git log -1 --no-merges --format=%an origin/main)" -c user.email="$(git log -1 --no-merges --format=%ae origin/main)" commit ...`; never print the address. Every git command that writes a commit (merge too) takes the same pair. Stage by path, never `git add -A`. The record word "slice" is banned by the record tests: say "change C".

## Security

- Never print, echo or write the Cloudflare token or account values, or any environment variable's value. Never run a command that prints a worker's plain variables.
- Never touch the production database `lca-db` or the preview database. No `--remote` database command, no deploy (only `--dry-run`), no `npm run db:migrate:preview`.
- No test, build or helper calls an outside service. Every wrangler command takes `WRANGLER_HIDE_BANNER=true WRANGLER_SEND_METRICS=false`.
- No web research naming the association, any person or any address.

## Setup

1. Branch `redesign/ws16-p3-c-look` from `origin/main` (it was `e731bb5` at 8:05 AM CST on Wednesday, December 2, 2026, with changes A and B merged). `npm ci`.
2. Fetch the docs branch (`git fetch origin +redesign/docs-phase2:refs/remotes/origin/redesign/docs-phase2`) into a separate detached worktree for reading and for the full check script. Read there: `docs/redesign/ws16-p3-plan.md` whole; in `docs/redesign/ws16-decisions.md` decisions 79, 96 and 98 only (`grep -n '^\(79\|96\|98\)\. '`); and the board `docs/redesign/canvas/boards/Newsletter-Tournament-6.dc.html` with `docs/redesign/rounds/2026-11-10/README.md` lines 150 to 190. Do not change or push the docs branch.
3. Read changes A and B on `main` first (pull requests 169 and 171): `domain/mail/letterKinds.ts`, `domain/mail/eventFacts.ts`, `functions/utils/mail/eventFacts.ts`, `createLetterCampaign` in `functions/utils/mail/lists.ts`, `functions/utils/mail/later.ts`, and `test/integration/newsletter-announcements.test.ts`. Build on them; do not restructure them.

## What change C builds

Decided: the sender is `LCA Tournaments <tournaments@news.louisianachess.org>` (decisions 36 and 37, the address map's choice 2); replies go to LCA's mailbox until clubs have addresses (decision 79, 4.2 a); no postal address (decision 96 (1)); partner events never get a Register button (standing rule 5). Change C teaches the site and the worker to draw and send an announcement in its own look, and adds the list's sender. The page (change E) and the starter's words (change D) come later. Everything stays behind the server switch `MAIL_TOURNAMENTS_ON`, which stays off, and nothing can be sent on the tournament list while it is off (item 5).

Facts found on `e731bb5` (check each before relying on it):
- The newsletter's look is `renderNewsletter(email)` in `domain/mail/newsletterLayout.ts` 285 (`NewsletterEmail` at 65; band at 224; the "In this issue" strip at 238 to 253; `styledLetter` at 274; the footer cell at 310; colours 85 to 104; `EMAIL_MAX_BYTES` 62). `test/unit/mail-newsletter-layout.test.ts` 188 to 193 pins its output byte for byte against `test/unit/fixtures/newsletter-navy.html`.
- `LIST_SENDERS` is `domain/mail/addresses.ts` 45 to 47 (that file imports nothing; `test/unit/mail-worker-closure.test.ts` 146 pins it). Tests that pin its keys: `mail-step4-words.test.ts` 143 to 144, `mail-rules-outcome.test.ts` 222, `mail-letter-kinds.test.ts` 75 to 77, `ses-sender.test.ts` 538 to 539.
- Change A's guard `listHasSender` (`domain/mail/letterKinds.ts` 49 to 51) and its callers: `functions/utils/mail/newsletterAnswers.ts` 66, `functions/api/admin/mail/newsletter/issue.ts` 100, `functions/utils/mail/later.ts` 135 and 348. Adding the sender makes it true for the tournament list.
- In `functions/utils/admin/campaigns.ts`: `listMessage` 547 to 565 (always `renderNewsletter` when a look is given); `ListLook` 567; `lookOf` 577 to 588 (knows only `'navy'`); `listFault` 609 to 615 (sender, link key, then `LOOK_UNKNOWN_WORDS`); `letterEmailBytes` about 644 to 658 (always the newsletter's look); `runUnderRules` 894 to 915.
- The mark writes, for the tournament list, `'look','tournament','month','preheader','club',<club name or null>,'event',<the stored facts>` (`functions/utils/mail/lists.ts` 529); `EventFacts` is `domain/mail/eventFacts.ts` 34 to 53 (`v`, `kind`, `id`, `name`, `startDate`, `endDate`, `venue`, `city`, `organizer`, `registersHere`, `link`, `clubId`, `clubName`).
- The test send is `functions/api/admin/mail/newsletter/test.ts` 220 onward (`renderNewsletter` hard-coded at 242). Send now measures at `issue/send.ts` 216; the worker's check at `later.ts` 217.
- `test/integration/newsletter-announcements.test.ts` 561 to 581 asserts that `listFault` refuses the look `'tournament'` with `LOOK_UNKNOWN_WORDS`; `lists.ts` 505 says the same in a comment. Both move with this change.
- The public event page is `/tournaments/:id` (`src/App.tsx` 199).

### 1. The sender

Add `'lca-tournaments': { from: 'tournaments@news.louisianachess.org', name: 'LCA Tournaments' }` to `LIST_SENDERS`, reword its comment (no initial, no "written by step 11"), and move the four pinned tests. Also reword the comments that go stale: the doc of `listHasSender` (`domain/mail/letterKinds.ts` 45 to 48) and the header of `functions/api/admin/mail/newsletter/test.ts` (about 83 to 86). Replies keep `REPLY_TO_EMAIL ?? DEFAULT_REPLY_TO`, as the newsletter's do.

### 2. The look, `domain/mail/tournamentLayout.ts` (pure)

`renderTournament(email: TournamentEmail): string`, with `TournamentEmail = { siteUrl, subject, preheader?, bodyHtml, footerHtml, clubName: string | null, facts: EventFacts }`. It shares the newsletter's palette, dark-mode block, Outlook wrapper, letter styling and escaping: export what it needs from `newsletterLayout.ts` (or move it to a small shared file both import) without changing one byte of the newsletter's output (its golden test must pass untouched). Top to bottom:

1. The hidden preview line, when non-empty, as the newsletter's.
2. The band, in the newsletter's navy with the gold rule and the rook: a small line "Tournament · from <club name>" ("Tournament · from LCA" when the club is null; uppercase by style, as the newsletter's band label), the event's name as the heading, then the date and the city ("Sat, Jan 9, 2027 · Sample City"; the city left out when null). A one-day event shows one date; a longer one "Sat, Jan 9 to Sun, Jan 10, 2027", with both years when they differ. Dates come from the facts' `YYYY-MM-DD` without a time zone shift; reuse a date helper in `domain/` if one gives this form, else add one beside the layout.
3. "At a glance": a short block of the facts only: When (the dates as above), Where (venue and city joined by a comma, the row left out when both are null), Run by (for a partner listing the organizer when given, else the club's name; for a tournament the club's name, or "LCA" for LCA's own event). The board's rounds, sections and entry lines are not facts the site holds; they belong to the letter's own words (change D's starter).
4. The registration box, right under "At a glance", so the way to register is near the top on a phone. By the facts, and only these:
   Decide by `kind` first: a listing is never treated as registering here, whatever its other fields say.
   - a tournament that registers on this site (`registersHere`): the heading "Registration", the button "Register on louisianachess.org" to `<siteUrl>/tournaments/<encodeURIComponent(id)>` (the words name the host of `siteUrl`, so a test or preview site shows its own host), and the board's fallback line "If the button does not show, use this link:" with that link written out;
   - a tournament with its own `link`: the heading "Registration", the button "Register on <host>" to the link, and the fallback line;
   - a partner listing (`kind` `'listing'`) with a `link`: no Register button and no entry count (standing rule 5); the heading "Registration" and one link, "Registers on the organizer's site ↗", with the host written out beside it;
   - any event with no link and not registering here: no box.
   The host is the link's host name in lower case without a leading `www.`. Only `https:` links are ever written (the facts already drop others; check again here and leave the box out if not). The box makes no claim that registration is open or closed: the stored facts do not hold that, and it can change after the email is sent.
5. A jump row, as the newsletter's "In this issue" strip, built the same way from the letter's own headings (`letterParts`, `withAnchors`), with the same rule for when it shows.
6. The letter's own words, styled exactly as the newsletter's body.
7. One fixed line before the footer: "Questions? Reply to this email and it reaches LCA." (decision 79, 4.2 a).
8. The footer cell: `footerHtml` as given (the tournament list's footer words come from `listMailParts`), then, when the club is set, "Sent by the Louisiana Chess Association for <club name>.", then the newsletter's follow line. No postal address.

Every fact is escaped; a club or event name with `<`, `&` or quotes must render as text (test it). Export `TOURNAMENT_WORDS` (the fixed words above) so tests and the record pin them from one place. Add a golden fixture `test/unit/fixtures/tournament-announcement.html` for one sample (an LCA event of "Example Chess Club" that registers here, two days, venue and city set, a letter with three headings), pinned byte for byte as the newsletter's is, and unit tests for each registration case, the no-club case, the one-day and cross-year dates, escaping, and a missing venue and city. Keep the file lean: the worker carries it (item 6).

### 3. The site and the worker learn the look

- `lookOf` returns a tagged result: `{ look: 'navy', month, preheader }` as today, or `{ look: 'tournament', preheader, clubName, facts }` when `filter.look === 'tournament'`, `club` is a string or null, `preheader` is a string, and `event` passes a strict check of `EventFacts`: `v === FACTS_VERSION`; every key present with its type; `kind` in `EVENT_KINDS`; a non-empty `id` and `name`; `startDate` and `endDate` real `YYYY-MM-DD` dates with the end not before the start; a listing never `registersHere`; `registersHere` only with `link` null; `link` null or a URL that parses with `https:`; and `club` null exactly when `facts.clubId` is null. Put the check in `domain/mail/eventFacts.ts` beside the type (pure, exported) so the layout's tests and `lookOf` share it. Anything else with a `look` key stays `'unknown'`, so `listFault` keeps refusing a campaign it cannot draw (test a broken `event` and an unknown look). The newsletter's answers are unchanged.
- `listMessage` draws `renderTournament` for the tournament look and `renderNewsletter` for the navy one; nothing else in it changes.
- The club's name: the campaign's `club` value is the name the mark read from `clubs` (`lists.ts` 529), and it feeds the band, "Run by" and the footer. Wherever a letter is drawn before the mark (the size checks and the test send), read the name by the same lookup (`clubs.name` by the letter's `club_id`), in one small shared helper, never from `facts.clubName`.
- `letterEmailBytes` takes the look to measure: send now (`issue/send.ts`) and the worker's check (`later.ts`) pass the tournament look for a tournament letter, built from the letter's stored club and `event_json`, so the size checked is the size sent. The same limit, `EMAIL_MAX_BYTES`, applies.
- The test send (`newsletter/test.ts`) is in this change on purpose (the plan put it in D): once the sender exists it would otherwise draw an announcement in the newsletter's look. It draws the tournament look and uses the tournament sender for a tournament letter, from the open letter's club and stored facts; a tournament letter with no stored facts is refused with a 409 in plain words ("Not sent: this announcement has no event yet. Start it from an event.").
- Tests that assume the tournament list has no sender move: `test/integration/newsletter-kinds.test.ts` section (e), about 438 to 558, and about line 298; `newsletter-announcements.test.ts` 96 to 102 (which mocks a sender in) and 724 to 732 (which expects `NO_SENDER_WAITING_WORDS`). Keep the no-sender guard's coverage by mocking `LIST_SENDERS` without the tournament list in those cases (the guard stays for any later list), and add the cases for the list as it now is.
- Move change B's test (`newsletter-announcements.test.ts` 561 to 581) and the comment at `lists.ts` 505: a marked announcement now passes `listFault` and is sent in the tournament look, From "LCA Tournaments", only while the switch is on (item 5).
- Do not touch `src/` (the page's side preview is change E).

### 4. Shipped knowledge before the site can make one

The worker draws the look in this change, while no handler can start a tournament letter (the switch is off). Nothing else is needed for the order; say in the record that the worker knows the look before any page can make one, and that the worker already runs the later phase for the tournament list since change A (`workers/daily-emails/src/index.ts` 401).

### 5. The switch guards sending, not only the page

With the sender added, change A's "no sender" guard no longer stops the tournament list. Add the same guard on sending itself: `listFault` returns plain words ("Not sent yet: LCA tournament email is not switched on.", exported) for any campaign on the tournament list while `MAIL_TOURNAMENTS_ON` is off, before any other check, so a campaign that reached the table by any path stays pending and nothing is sent. Also, whatever the switch: `listFault` refuses a campaign on the tournament list whose look is not `'tournament'`, and a campaign in the `'tournament'` look on any other list (plain words, exported), so Group email or a typed-address test can never send a plain email to the tournament list. Group email's POST (`functions/api/admin/mail/newsletter.ts` about 103 to 108, `createListCampaign`, `lists.ts` 371) and the typed-address test (`newsletter/test.ts` about 129 to 148), which today are stopped only by the no-sender refusal, refuse the tournament kind with a 409 in plain words ("Not sent: tournament announcements are sent from the Newsletter page, started from an event."). A campaign held by the switch-off words stays pending and would go out at switch-on: write in the record, among the checks before the switch goes on, that no campaign on the tournament list is sending or pending (stop it first if one is). Check every path that can write a campaign or an open letter on the tournament list (the issue handlers, Group email, templates, the worker's later phase) and say in the report what you found; test that with the switch off a marked tournament campaign is not sent, and with it on (set the way change A's tests do) it is sent in the new look. The newsletter is not affected (test it).

### 6. Nothing else

No migration. No new handler file (the count stays 119). No change to the page, the starters, the requests or `src/`. The switch `MAIL_TOURNAMENTS_ON` stays off. Do not touch `src/pages/TournamentManagePage.tsx`, the region event pages or `functions/api/admin/members/[id].ts`.

## The lane (full)

- Tests first: write the tests for items 1 to 5, run them, and see them fail for the right reason before writing the code. Unit tests for the layout, the words and `lookOf`; integration tests (`test/integration/`, the repository's harness and factories) for the test send, send now's size check, the worker sending a marked announcement in the new look and sender with the switch on, the switch-off guard, and the newsletter unchanged.
- The worker's size: run `WRANGLER_HIDE_BANNER=true WRANGLER_SEND_METRICS=false npx wrangler deploy --dry-run --outdir <scratch>/w --config workers/daily-emails/wrangler.toml` before and after and keep only the "Total Upload" line. The guard is 160 KiB, gzip 48 KiB (decision 94); on `e731bb5` it is 137.21 KiB, gzip 37.58 KiB. Change C's own budget is 8 KiB: if the worker grows by more than that (past about 145.2 KiB), stop and report before going on, since changes D to F follow.
- The record: a new dated block in `REDESIGN_STATUS.md`, inside the WS16 section only, after change B's: what change C changes, the sender and where replies go, the look's order and the registration cases, the switch guard on sending, the switch still off, no migration, the worker's size, what it waits for (D to F, pictures, the public DNS check that the news subdomain's DKIM covers the new sender before the first send, and a newsletter telling members about the list first), and how to undo it (`git revert -m 1` with this pull request's merge commit). Then a record test in the style of `test/unit/redesign-status-ws16-p3-b.test.ts` that pins the block's key facts from the code, including the sender, `TOURNAMENT_WORDS`, the exact worker size, and the owner-not-spoken-of check that file uses. The record's date line is the commit day in UTC: read `date -u` before committing. A test that reads the whole tree gets its own 30-second limit.
- Lint on `main` stands at 13 errors and 11 warnings and must not rise.

## The full check (before every commit)

From the docs worktree: `<docs worktree>/docs/redesign/tools/full-check.sh <your checkout> <a log folder outside the repository>`. About 30 minutes; run it in the background with nothing else heavy beside it; read its log with `tail`, never whole. The last line says whether every part passed; after a cut, the same command goes on from the part that was cut.
- Never run the integration suite between 5:45 PM and 6:10 PM CST.
- Known to fail only under a full run's load: `test/unit/admin-newsletter-chooser.test.tsx`, `test/unit/region-events-pages.test.tsx`, `test/a11y/nav.spec.ts` near 3779, `test/a11y/chess-data-edges.spec.ts` near 368. Run such a file alone three times before calling it a fault.
- The browser part can die whole with "Network connection lost": run that part once more on the unchanged tree and say so.
- Clear test runs' temporary folders, with no test running, when less than about 3 GB is free.
- If `main` moves before the pull request opens, merge `origin/main` in (with the identity pair) and run the full check again.

## The pull request

Push and open a **draft** pull request against `main` with `gh api` (REST only), titled "WS16 part 3, change C: the tournament announcement's look and sender". The body, plain, written once: what changes, the sender, the look and its registration cases, the switch guard on sending (the switch still off), what it waits for, the tests, the full check's result, the worker's size before and after, and how to undo it. Post no comment or review on GitHub.

## Report and stop

When the draft pull request is open and the full check passed on its head, report: the number and head commit, the full check's last line, the worker's size before and after, every path found that can write a tournament campaign or open letter, anything chosen that this brief left open, and anything found that the brief got wrong. Then stop and wait for mends.
