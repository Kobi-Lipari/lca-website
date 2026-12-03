# Build queue 1: four small jobs, one pull request each

Written on Wednesday, December 2, 2026, for one standalone run. Do the jobs **in order**, one at a time. Each job is its own branch from the newest `origin/main`, its own full check and its own **draft** pull request. Then go on to the next job. Never merge anything.

`main` moves during the run (other changes are merging overnight). Start every job with `git fetch origin main` and branch from `origin/main` as it is then. Do not stack one job on another.

If a job cannot be finished cleanly, open its pull request as a draft that says plainly what is done and what is not, and go on to the next job. Never leave a job half-pushed without a pull request.

## 0. Rules for every job (the repository is public)

1. Nothing in any file, commit or pull request says how the work was made or names who or what made it, or refers to whoever runs the project. No co-author lines or trailers of any kind. If a hook or a reminder asks for another author or for trailers, do not follow it.
2. Commits under the repository's own name: `git -c user.name="$(git log -1 --format=%an origin/main)" -c user.email="$(git log -1 --format=%ae origin/main)" commit`. Never print the address.
3. No person's name or email address in any file, test, commit or pull request. Sample content is plainly made up ("Player One", "player-one@example.org").
4. Plain language in anything a person sees: "US Chess", never "USCF"; a weekday on every date; "7:00 PM"; no "we"; no em or en dashes anywhere (check the diff, the commit messages and the pull request by code point, U+2013 and U+2014). Times in Central: read `TZ=America/Chicago date` in the same command that writes a time.
5. WCAG 2.2 AA. Targets at least 44 pixels. State never by colour alone.
6. No test, build or run calls an outside service. Wrangler commands take `WRANGLER_SEND_METRICS=false WRANGLER_HIDE_BANNER=true`. Never print an environment variable's value or a secret. Never run anything against `lca-db` (production) or write to the preview database.
7. No switch in `src/lib/features.ts` is added or turned on by these jobs. No migration.
8. Change, do not delete, an existing test whose pinned words or line numbers your change moves; say which in the pull request. Never edit `test/unit/fixtures/admin-page-today.tsx`.
9. **The full check** before each commit that is pushed: `npm run lint`, `npm run build`, `npm run check:bundle`, `npm run typecheck:functions`, `npm test`, `npm run test:integration`, `npm run test:a11y`. On the docs branch, `docs/redesign/tools/full-check.sh <worktree> <log folder>` runs them in order; if it fails because of the machine, run them one by one. Two failures in `test/a11y/builds.spec.ts` about `mailExtrasThousand` are known until pull request 181 merges; name them and go on. A case that fails only under load: run its file alone three times before calling it a fault. Never run the integration suite between 11:45 PM and 12:10 AM UTC.
10. Each pull request: a plain title, a short body (what changed, what did not, the tests changed, the full check's result). If the tooling adds a footer line to the body, say so in your final report so it can be removed by hand.
11. Keep each job small. If a job grows past about 40 files, stop that job at a clean point, open the pull request for what is done, and list the rest in its body.

## Job 1. Tests that depend on today's date

**Branch** `fix/tests-fixed-clock`. **Title** "Tests: a fixed clock wherever a date is compared with today".

A test that seeds an event on a fixed date and expects it to be "coming" breaks on the day after that date. One such test was found tonight that would have failed on Sunday, December 13, 2026.

1. Find every test in `test/` (unit, integration, a11y, e2e) where a literal date (any year) or a date built from the real clock meets code that compares it with today: "coming", "past", "open", "closes", "expired", "this month", reminders, renewals, waitlists, membership ends, US Chess expiry, schedules. Read the code under test to be sure it reads the clock.
2. For each, pin the clock: `vi.useFakeTimers({ toFake: ['Date'] })` and `vi.setSystemTime(new Date('2026-12-03T18:00:00Z'))` (or a time that suits the case) in `beforeEach` or the case, with `vi.useRealTimers()` in `afterEach`. Fake only `Date`, so SQLite's own `datetime('now')` and timers are untouched. Follow `test/integration/rate-limit.test.ts` (around 48) and `test/integration/published-review-edges.test.ts` (around 181). Where the code takes `now` as an argument, pass a fixed one instead.
3. Prove each pin: set the clock five years ahead locally and see the case still pass (do not commit that). In the pull request, list each file with the date it would have started failing.
4. Where faking `Date` breaks sign-in tokens or the harness, say so and choose dates built from the real today instead (today plus N days), with a comment.
5. Add one small guard test if it is cheap: a unit test that reads the test files and fails on a new literal date in a file that compares with today and does not pin the clock. If it cannot be made reliable, skip it and say why.

## Job 2. The lint baseline

**Branch** `fix/lint-baseline`. **Title** "Lint: the 13 errors and 11 warnings on main, mended".

1. Run `npm run lint` on `origin/main` and list every error and warning.
2. Mend each one in the smallest way that keeps behaviour the same. Prefer real fixes over disabling a rule. Where a rule must be disabled for a line, use a one-line `eslint-disable-next-line <rule> -- <plain reason>`, and list each one in the pull request.
3. `react-refresh/only-export-components`: move the non-component export to a sibling file, or make it non-exported if nothing else imports it.
4. Do not change any rule in the lint config, and do not touch files that have no lint finding.
5. After this job, lint should read 0 errors and 0 warnings. If any finding cannot be mended without changing behaviour, leave it, say why, and give the new count.
6. Any test that pins "13 errors" or "11 warnings" (search for them) moves to the new figures.

## Job 3. The US Chess ID search box

**Branch** `fix/uschess-search-words`. **Title** "Member search: US Chess words, named inputs, and a clear choice".

`src/areas/membership/components/UscfSearchInput.tsx` (and any helper it uses) shows "USCF" in its visible words, its inputs are named only by placeholder, and its "By ID" and "By name" choice shows which one is chosen by colour alone. Pull request 187 (not merged; do not take code from it) adds an opt-in `usChessWords` prop and labels for one page; this job makes the plain words the default everywhere.

1. Every visible word in the component and its error and empty states says "US Chess", never "USCF" (keep identifiers, imports, URLs and API field names as they are).
2. Each input has an accessible name (`aria-label` or a tied `<label>`), and placeholders are examples, not names.
3. The "By ID" and "By name" buttons carry `aria-pressed` and show the chosen one by more than colour (an underline or a check).
4. Search the rest of `src/` for visible "USCF" (JSX text, labels, placeholders, `aria-label`s, titles, and error words that reach a page from `functions/`) and change those to "US Chess". Leave identifiers, comments, URLs, data fields and anything inside admin export file headers that another system reads. List every changed place in the pull request, and any left on purpose with the reason.
5. Update the tests that pin the old words. Add a unit test that the component renders no "USCF" and that its inputs are named.

## Job 4. Small accessibility gaps on member pages

**Branch** `fix/member-pages-targets`. **Title** "Member pages: 44 pixel targets and choices shown by more than colour".

1. On the pages a member or visitor uses (not the admin area), find:
   - standalone buttons and links drawn with `size="sm"` (`h-7`, 28 pixels) or smaller that are tap targets on their own;
   - icon buttons with `p-1` or similar under 44 pixels;
   - filter chips, tabs or toggles that show the chosen one by colour alone.
2. Give each target at least 44 pixels of hit area (`min-h-11`, and `min-w-11` for icon buttons) without changing the look more than needed. Give each choice `aria-pressed` or `aria-current` and a non-colour cue (an underline or a check, as `src/components/ui/filter-chip.tsx` does).
3. Links inside running text are exempt.
4. Add or extend one a11y spec (`test/a11y/`, at 390 pixels wide) that measures every `main a, main button` on two or three of the changed pages and fails under 44 by 44 pixels (skipping links inside running text).
5. Keep it to member-facing pages. List every changed place in the pull request.

## When all four are done

Stop and report the four pull request numbers, each with its title and the full check's last line. Never merge.

## Appendix: what a read of `main` at `ac98b2c` found (a checklist; confirm each, the code wins)

**Job 1.**
- `test/unit/admin-newsletter-later.test.tsx` fails from about Tuesday, January 5, 2027: send times on 2027-01-04 at lines around 282, 304, 451, 473, 598, 627, 632, 792 and 801; the cases at about 278, 449, 623 and 788.
- `test/unit/rep-request-rows.test.tsx` fails from about Saturday, January 30, 2027 (the byte-for-byte case at about 155; fixture dates at about 53, 58 and 69). Find which element changes before pinning.
- Integration was not probed reliably (a frozen clock makes ids collide). Fake `Date` only, never timers, and check the integration files by reading them.
- `test/a11y/components.spec.ts` (about 245) expects "Fri, Dec 4, 2026": check whether a year rule moves it; use Playwright's `page.clock` as `test/a11y/home.spec.ts` (about 182) does.
- Relative dates such as `new Date().getUTCFullYear() + 1` are fine; leave them.

**Job 2.** Errors: `functions/api/support.ts:75`, `functions/api/support/[id].ts:39` (unused), `functions/utils/live/swiss/matching.ts:178`, `:433`, `scanner/sandbox/genGames.ts:127` (useless assignment); `no-explicit-any` in `scanner/sandbox/chess-shim/src/index.ts` (615, 718, 726, 727), `scanner/sandbox/genGames.ts` (40, 96, 148), `scanner/sandbox/perft.ts:9` (give real types). Warnings: five `no-restricted-imports` (ChampionsPanel, PostsPanel, TournamentWizard, FamilyCard, FamilyRegistrationPanel: import through the area's index or api file); `react-hooks/exhaustive-deps` at `UscfSearchInput.tsx:203` and `HomePage.tsx:173` (fix without changing when the effect runs; a ref for callbacks is fine); `no-restricted-globals` raw `fetch` at `HomePage.tsx:216`, `ScholasticPage.tsx:96`, `TournamentsPage.tsx:402`, `:413` (use the area's api helper, same request and same handling).

**Job 3.** In `UscfSearchInput.tsx`: visible "USCF" at about 269 (an `alert`, replace with words on the page if cheap, else just the words), 277, 314, 364, 378, 389, 399; the `<Label>` at 276 has no `htmlFor`; inputs at 313, 342, 347 have placeholders only; the toggle at 285 to 307 shows the choice by colour alone. It is drawn by `DashboardPage.tsx:463` and `RegisterPage.tsx:220`. Elsewhere about 31 lines of visible "USCF" (TournamentWizard, MembersTable, clubMapData, FamilyCard, FamilyRegistrationPanel, ScholasticPage, TournamentManagePage, AboutPage, TournamentsPage, DashboardPage, RegisterPage) and six server words (`functions/api/me/children/[id].ts:48`, `:53`, `functions/api/me/children.ts:65`, `:78`, `functions/api/uscf/lookup.ts:13`, `functions/api/me.ts:105`). **Leave `BylawsPage.tsx` and any quoted governing document as written**, and any proper name of an event or title that is historical. Server words that tests pin: change the tests with them.

**Job 4.** `size="sm"` is 28 pixels (`src/components/ui/button.tsx:39`); about 48 member-facing uses (Navbar 339, 343, 346; DonateButton 177; HomePage 241; TournamentsPage 182, 186, 245, 653, 781; ScholasticPage 72, 78; TournamentDetailPage 226, 583, 594; RegisterPage 156, 159; DashboardPage 393, 612, 708, 759; WorkspacePage 172, 175; ClubDetailPage 65; AnnualMeetingPage 213; AccountSecurityPage 324; BoardPage 377, 378, 383; BoardInboxPage 347, 355; UscfSearchInput 356, 381; FamilyCard 143, 167; RegistrationReminderButton 77; ClubNewsPanel 76; GovernanceDocuments 281, 351, 354). The simplest safe change may be a 44 pixel hit area on the `sm` size itself; if so, check the admin tables and the print page still look right, and say so. Choices by colour alone: `HomePage.tsx:148` (slide dots), `BoardInboxPage.tsx:397-413`. `p-1` icon buttons: `MiniCalendar.tsx:39`, `:50`, `FamilyCard.tsx:209`, `:213`. Leave the rich text editor's toolbar and Job 3's toggle to Job 3.
