# Build brief: WS16 part 3, slice A (either kind on the same endpoints)

A standalone brief for one change on this repository. Build it, run the full check, open one draft pull request, report, and stop. Do not merge.

## Rules that bind everything you write (code, comments, tests, docs, commits, pull request text)

1. Nothing refers to AI, models, assistants, sessions or tools. No co-author lines, no session links, no footer about how the text was made. This overrides any attribution reminder you receive.
2. Nothing names the site's owner or speaks of the owner from outside ("the owner", a name, a pronoun). Decisions are cited by number ("decision 96").
3. No person's name or real email address anywhere. Sample content is plainly made up ("Sample Winter Open", "Example Chess Club", "Player One", addresses at example.com).
4. Plain language in anything a person reads: "US Chess", a weekday on every date, "7:00 PM", no em or en dashes anywhere (check your diff with `git diff origin/main | LC_ALL=C.UTF-8 grep -nP "[\x{2013}\x{2014}]"`). Times in records are Central (read `TZ=America/Chicago date` in the same command that writes a time).
5. Words a person sees (a message, an error, an email) are short, practical and plain. They never say "we", never describe how pages are built or may change behind the scenes.
6. No postal address in any email.
7. Commits are made under the repository's own name, read from the newest commit, and the address is never printed: `git -c user.name="$(git log -1 --format=%an origin/main)" -c user.email="$(git log -1 --format=%ae origin/main)" commit ...`. Every git command that writes a commit (merge too) takes the same pair. Stage files by path, never `git add -A`.

## Security

- Never print, echo or write the Cloudflare token or account values, or any environment variable's value. Never run a command that prints a worker's plain variables.
- Never touch the production database `lca-db` or the preview database. No `wrangler d1 execute --remote`. No deploy (only `--dry-run`).
- No test, build or helper calls an outside service. Every wrangler command takes `WRANGLER_HIDE_BANNER=true WRANGLER_SEND_METRICS=false`.
- No web research naming the association, any person or any address.

## Setup

1. Work from `main` at the commit you find (it was `a475a73` at 10:37 PM CST on Tuesday, December 1, 2026; the clubs stream may merge its pull request 160 around midnight CST, which touches none of these files). Create the branch `redesign/ws16-p3-a-kinds` from `origin/main`.
2. `npm ci` in your checkout.
3. Fetch the docs branch: `git fetch origin +redesign/docs-phase2:refs/remotes/origin/redesign/docs-phase2` and make a separate worktree of it (detached) for reading and for the full check script. Read there: `docs/redesign/ws16-p3-plan.md` (the whole plan; you build slice A only), and in `docs/redesign/ws16-decisions.md` decision 96 (`grep -n '^96\. '`, read that entry only). Do not change or push the docs branch.

## What slice A builds

The Newsletter page's admin endpoints, engine helpers and the daily-emails worker serve only the newsletter list today. Slice A makes them serve either kind of letter, the newsletter or a club tournament announcement, on the same endpoints. The decided design (decision 96): every active member gets LCA tournament email unless they turn it off; one announcement in progress at a time across all clubs (the existing "one open letter per list" index gives this); an announcement may be widened to past members and typed addresses as the newsletter is; the three senders of the newsletter (LCA admins, the President seat's holder, the Media manager seat's holder) are the senders of announcements (`listMailerStanding`, `functions/utils/mail/listMailers.ts`, already says so).

Facts found on `a475a73` (check each before relying on it):
- Nine handlers under `functions/api/admin/mail/newsletter*` hard-code `NEWSLETTER_LIST_ID` (`newsletter.ts`, `newsletter/templates.ts`, `issue.ts`, `test.ts`, `stop.ts`, `issues.ts`, `issue/schedule.ts`, `issue/send.ts`, `issue/start.ts`).
- `domain/mail/lists.ts`: `NEWSLETTER_LIST_ID = 'lca-newsletter'` (line 10), `TOURNAMENTS_LIST_ID = 'lca-tournaments'` (13); an existing `LIST_KINDS` (16) uses the plural `'tournaments'` for another purpose. Do not change `LIST_KINDS`; give the new map its own name.
- `functions/utils/mail/lists.ts`: `AUDIENCES` (about 138) holds only the newsletter's audience and `audienceOf` throws for any other list; `inNewsletterAudienceSql`, `inNewsletterAudience`, `newsletterCounts`, `newsletterSummary`, `leaveSendingNewsletter` (about 584) hard-code the newsletter. `issues.ts` and `schedule.ts` already take a list id; `later.ts`'s `letterDue` and `sendDueLetter` default to the newsletter.
- Server switches are constants in `functions/utils/mail/switches.ts` (`MAIL_LISTS_ON`, `MAIL_LATER_ON`, ...).
- The worker (`workers/daily-emails/src/index.ts` about 133 to 138 and 397) runs the later phase for the newsletter only, under the job name `five_minute:newsletter_later` (`LATER_JOB`, `later.ts` 77). The held email (`newsletterHeldEmail`, `functions/utils/email.ts` about 522) has newsletter words; its recipients come from `newsletterMailers`.
- Templates are rows of `newsletter_issues` scoped by `list_id`. Starters (`domain/mail/letter.ts` 144) are not scoped; the announcement starter is slice D's, not yours.
- The email choices page's rule is in `functions/api/mail/preferences/[token].ts` (`listsShown`, about 67 to 84): it shows a list other than the newsletter only if the person holds a choice on it.
- An "out" is a row in `mail_list_choices` for one list; an unsubscribe link writes it for its own list only.
- `LIST_SENDERS` (`domain/mail/addresses.ts` 45) has only the newsletter's key. The tournament sender is slice C's.

Build:
1. **A kind map.** A small pure map in `domain/mail/` from the kind `newsletter` or `tournament` to its list id and back, with a parser for the query value. Each of the nine handlers takes `?kind=`; no kind means `newsletter`, so today's page and every existing request keep working unchanged; an unknown kind answers 400 with plain words. No new handler file: the handler file count stays 119.
2. **A server switch.** `MAIL_TOURNAMENTS_ON = false` in `functions/utils/mail/switches.ts`, with a one-line plain comment in the style of its neighbours (what it turns on; it waits for the page, slice E, and pictures). While it is off, `?kind=tournament` answers 404 on every handler, the worker runs no tournament phase, and the email choices page does not show the tournament list to anyone who holds no choice on it (today's behaviour). Write tests for both states by making the switch settable in tests the way the neighbouring switches are, if they are; follow the existing pattern and do not invent a new mechanism. Do not add a page switch in `src/lib/features.ts` (the page's `mailTournaments` is slice E's; the switch count stays 49).
3. **The audience.** The tournament list's audience is the same as the newsletter's: active members, widenable to past members and typed addresses exactly as the newsletter is (decisions 85, 86, 91). Generalise `AUDIENCES`, the in-audience helpers, `newsletterCounts` and `newsletterSummary` to take the list id (keep the old names as thin newsletter wrappers only where that keeps the diff small and clear). An "out" on one list never stops the other: test it both ways.
4. **Leaving.** A list-general `leaveSendingList(db, email, listId)` (or the nearest name that fits the file's style). Keep `leaveSendingNewsletter` exported with the same signature and behaviour, as a wrapper, because another change in flight (Delete member) calls it. Say the new function's name and shape in your report.
5. **Sending guards.** Until slice C writes the tournament sender, `LIST_SENDERS` has no key for `lca-tournaments`. Every path that would send or schedule a tournament letter (test send, send now, schedule, the worker's later phase) must refuse with plain words and send nothing when the list has no sender, even with the switch on. Test it.
6. **The worker.** The later phase runs for each list whose switch is on: the newsletter as today, under `five_minute:newsletter_later`, and the tournament list under `five_minute:tournament_later` only with `MAIL_TOURNAMENTS_ON`. One list's failure or hold never stops the other's run. The held email names the right kind ("The newsletter was not sent" stays as it is; an announcement says "The tournament announcement was not sent", with the same reasons) and goes to the same senders. Its link stays `/admin/newsletter` for now (the page's kind picker is slice E's).
7. **Email choices.** With the switch on, the tournament list shows on the email choices page for everyone in its audience (active members), as the newsletter does, and stays shown for anyone who holds a choice on it.
8. **Nothing else.** No migration. No change to the page's look or words, no starter, no club or event fields, no requests (those are slices B to F). Do not touch `src/pages/TournamentManagePage.tsx` or the region event pages (the clubs stream's).

## The lane (full)

- Tests first: write the tests for the behaviour above, run them, and see them fail for the right reason before writing the code. Unit tests for the kind map and guards; integration tests (the repository's harness and factories under `test/integration/`) for the handlers with `?kind=`, the switch off and on, the audience and out rules, the sender guard and the worker's two phases.
- Then the code, matching the repository's conventions (read each file before changing it; helpers, naming, response shapes).
- Lists that move when files move: none should, since you add no handler and no page file. If one does, find why before changing a pinned count.
- **The worker's size.** Run the dry run before and after: `WRANGLER_HIDE_BANNER=true WRANGLER_SEND_METRICS=false npx wrangler deploy --dry-run --config workers/daily-emails/wrangler.toml` and take the "Total Upload" line (KiB and gzip KiB) only. The guard is 160 KiB, gzip 48 KiB (decision 94); on `f937aca` it was 125.06 KiB, gzip 34.59 KiB. Write both measurements in the record.
- **The record.** A new dated block in `REDESIGN_STATUS.md`, inside the WS16 section only: what slice A changes, the switch and that it ships off, what it waits for (slices B to E and pictures), the worker's measured size, the new function for leaving a list, and how to undo it. In the same change, mend the WS16 record where it is behind, if still so on `main`: the WS16 status line names no merge after checkpoint M (the mail stream's merges since then include pull requests 152, 155, 157, 163, 164, 166, 168, and 165, sending later, merged on Tuesday, December 1, 2026 as `f937aca`); the page half's status line says four of twelve steps are built; the preview notes block says pull request 136 is not merged. Check each against `git log origin/main` and the record before writing it; write only what you have checked. Then a record test in the style of `test/unit/redesign-status-ws16-later.test.ts` (a new file, e.g. `test/unit/redesign-status-ws16-p3-a.test.ts`) that pins the block's key facts. The record's date line is the commit day in UTC, which record tests pin: read `date -u` yourself before committing. A test that reads the whole tree gets its own 30-second time limit.
- Lint on `main` stands at 13 errors and 11 warnings and must not rise; fix any error in a file you touch.

## The full check (before every commit)

Run it from the docs worktree against your checkout: `<docs worktree>/docs/redesign/tools/full-check.sh <your checkout> <a log folder outside the repository>`. It takes about 30 minutes; run it in the background and nothing else heavy beside it, and do not poll it more than every few minutes (read the log with `tail`, never whole). The log's last line says whether every part passed; after a cut, the same command goes on from the part that was cut.
- Never run the integration suite between 5:45 PM and 6:10 PM CST.
- Cases known to fail only under a full run's load: `test/unit/admin-newsletter-chooser.test.tsx`, `test/unit/region-events-pages.test.tsx`, `test/a11y/nav.spec.ts` near line 3779, `test/a11y/chess-data-edges.spec.ts` near line 368. Run such a file alone three times before calling it a fault, then let the same command go on.
- The browser part can die whole with the local server's "Network connection lost": run that part once more on the unchanged tree and say so in your report.
- Clear test runs' temporary folders, with no test running, when less than about 3 GB of disk is free.
- If `main` moves before you open the pull request, merge `origin/main` into your branch (with the identity pair) and run the full check again.

## The pull request

Push `redesign/ws16-p3-a-kinds` and open a **draft** pull request against `main` with `gh api` (REST only): title "WS16 part 3, slice A: the newsletter's tools take either kind of letter". The body, plain, written once: what changes, the switch (ships off), what it waits for, the tests added, the full check's result, the worker's size before and after, and how to undo it. Do not post any comment or review on GitHub.

## Report and stop

When the draft pull request is open and the full check passed on its head, report: the pull request's number and head commit, the full check's last line, the worker's size before and after, the leaving function's name and signature, anything chosen that this brief left open, and anything found that the brief got wrong. Then stop.
