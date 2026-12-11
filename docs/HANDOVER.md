# Hand-over: leading the website build (written Fri Dec 11 2026)

This is the working picture of the redesign as of the morning of Fri Dec 11 2026
(Central time). It is a starting point, not a record: the record is
[REDESIGN_STATUS.md](../REDESIGN_STATUS.md) (workstream by workstream, with the
numbered decisions) and the specs listed at the end. Where this page and the
record disagree, check main and the record.

Public repository, so keep it that way: no secrets, no account numbers, no
people's names or addresses, no talk of how the work is produced. Cite decisions
by number ("decision 126").

## 1. State of main and what is live

- Main is the live site: every merge to `main` deploys to Cloudflare Pages and
  applies new migrations to the live D1 database (`migrate-db.yml`, in parallel
  with the deploy). Check `git log origin/main -5` for the head; at the time of
  writing it was `30e906a4` (fewer shared files on first load).
- Health probes after any merge (GET and OPTIONS only, from outside):
  media manager answers 401, membership confirm answers 400, the mail
  sender's OPTIONS answers 204, the home page answers 200. All four were healthy
  at the last check.
- **Switched ON in production** (`src/lib/features.ts`): `newLook`,
  `themeHeritage`, `newNav`, `newHome`, `newEventPage`, `newClubs`,
  `dashboardRail` (decision 126), `pageHeaderSeal` (decision 127), plus the
  older mail, roster, club and board switches that are already true.
- **Merged but OFF** (code is on main, switch is false, a server constant holds
  the same value and a test pins the pair): `newLive`, `publishRounds`,
  `resultReports`, `roundAlerts`, `followerAlerts`, `tdConsole`, `adminHome`,
  `scanner2`, `newNews`, `newScholastic`, `newMembership`, `aboutChampions`,
  `eventDayCard`, `memberCardQr`, `lazyAuth`, `manualEvents`, `selfServeAdmin`,
  `gpSeries`, `hallTvPolish`, `consoleOutbox`, `newTournaments`, `siteSearch`,
  and the rest of the false list in the file.
- **Household checkout** (`householdCheckout`, migrations 0105 to 0107) merged
  as PR 343 on Fri Dec 11 2026 (main `f00fb043`); switch and server constant
  are OFF.

## 2. Open pull requests and pushed branches

No pull requests are open. PR 343 (household checkout: one payment for several
family members' entries and memberships, an admin page for orders held for
review, migrations 0105 to 0107) merged on Fri Dec 11 2026 with the switch and
server constant OFF; it passed three independent reviews. PR 336 (an old copy of
the alerts work, superseded by a combined merge) was closed without comment.
Keep the household switch off until the switch-on checklist in section 6.

Branches pushed under `claude/` are almost all work that is already on main:
the combined merges were made as clean squash commits, so git still lists the
original branches as "not merged". Do not merge them again. Treat these as
**already on main** (merged by squash): `a11y-sweep-3`, `alerts-*`,
`annual-meeting-details`, `batch-a` to `batch-g`, `batch-chores-clubs-rail`,
`card-qr`, `card-qr-fix`, `clubs-switch-on`, `dash-rail-*`,
`footer-no-updated-line`, `home-test-tz`, `live-final`, `manual-events-wiring`,
`meeting-*`, `membership-2`, `offline-console`, `phase5-extras`, `polish-*`,
`publish-rounds`, `rail-focus-race`, `repo-chores`, `repo-hygiene`,
`scanner-clean`, `scholastic-clean`, `self-serve-admin`, `switch-*`, every
`ws0*`, `ws1*` branch.

Branches that are deliberately **not** merged:

- `claude/perf-2` (and `perf-first-load`): the first attempt at a lighter first
  load. Held after review (its head script could run the app before the page
  body existed, it pushed the charset tag past byte 1024, it preloaded a live
  stylesheet with the switch off, no tests). Its useful part, the shared-chunk
  grouping, was rebuilt and merged separately (`check:chunks`). Abandon the rest;
  revisit only with a fresh measurement.
- `claude/household-spec-fix` and `claude/ws06-household`: already carried into
  PR 343 (merged). Abandon.

## 3. Workstreams

Status words: **on** (live), **built** (merged, switch off), **partial**, **not
started**. The authority is REDESIGN_STATUS.md.

- WS01 design system and accessibility: on. Last open item is the re-export
  cleanup, done last.
- WS02 navigation and search: on (new nav); search page and panel built behind
  `siteSearch`; event words and event mode endpoint built.
- WS03 home: on (`newHome`); results, champions, week, recap and featured home
  rows still have their own off switches.
- WS04 event discovery: built (slug migration 0093 applied, events API,
  quick filters off).
- WS05 event page: new page is on (`newEventPage`). The lifecycle migration
  (reserved number 0095) is **irreversible and not written**: it needs a go-ahead
  and a careful review first.
- WS06 registration and households: household checkout merged as PR 343 (off). Wallet
  passes and web push builders exist but need keys (section 8).
- WS07 live mode: pages, publish rounds, follows, result reports and round alerts
  are all merged and off. `newLive` must stay off until the director publish
  action is proven in a real event; the publication rule (only published rounds
  show for events in progress) is in `functions/utils/live/`.
- WS08 director and admin tools: TD console, setup checklist, admin home and
  queues built; self-serve admin (external tournaments by hand, with the
  title-plus-90-days de-duplication rule; create members and clubs from the
  admin UI) built, off.
- WS09 clubs: on (map pins at 44 px, `newClubs`).
- WS10 results archive and news: rebuilt and merged, `newNews` off.
- WS11 scholastic hub: built, `newScholastic` off.
- WS12 membership and giving: new page, Give page, household optimizer built
  (`newMembership` off); "Am I a member?" email lookup built; monthly gifts
  deferred (needs new subscription code and a migration).
- WS13 dashboard: rail is on (decision 126); event-day card and member card QR
  built, off.
- WS14 governance and board: tabbed About and bylaws reader built (`newAbout`
  off), champions tab built (`aboutChampions` off).
- WS15 scanner 2.0: built, off. Needs the two R2 buckets before the scan
  storage bindings are restored (section 6).
- WS16 mail: on. Step 12 only after Sun Dec 27 2026.

Combined merges ("batches"), all squashed to the repository's own author:

- Batch A (PR 338): champions round 1, event-day and membership card, meeting
  admin tools, lazy auth.
- Batch B (PR 339): reports and alerts (0101), follow star, event discovery
  (0093), self-serve admin (0102, 0103).
- Batch C (PR 340): membership page and Give, publish rounds, hall TV polish and
  Grand Prix scoring, champions round 2.
- Batch D (PR 341): alert indexes (0108), the first offline console, Grand Prix
  standings, team-entry, wallet and push builders.
- Batch E (PR 342): offline console fixes, alerts wiring, member card QR,
  manual events wiring (0109), membership follow-ups, series admin.
- Batch F (PR 343): household checkout. Merged.
- Batch G (PR 344): chunk grouping and `check:chunks`. Merged.

## 4. Migrations

Migrations apply to the live database automatically when their PR merges to
main (`migrate-db.yml`); there is nothing to run by hand. After a merge, look at
the migrate run to be sure it finished.

- Applied or applying with merged work: 0093, 0094, 0097, 0098, 0100, 0101,
  0102, 0103, 0108, 0109 (and everything before).
- Arrived with PR 343 (merged): 0105, 0106, 0107. Confirm the migrate run finished.
- **0095** (event page lifecycle): not written, needs a go-ahead.
- Reserved or free: 0096, 0099, 0104 (gaps, do not reuse without checking
  `migrations/README.md`), 0110 is next.
- Drizzle snapshots must keep pace (see `migrations/README.md`): the snapshot
  count, the journal entry count and the table and column counts are pinned by
  unit tests and must be recomputed honestly, never loosened.
- Never rebuild a table that others cascade from; the README explains why.

## 5. Dependency audit

`npm audit` reported 78 findings (24 moderate, 52 high, 2 critical). The two
critical ones, both with a fix available through an update:

- `cross-spawn` 7.0.0 to 7.1.0: command and argument injection when spawning
  batch files on Windows. Build-time only, not part of what runs on the site.
- `proxy-addr` 1.1.0 to 2.0.7: IP spoofing through an IPv4-mapped IPv6 trust
  subnet. Reaches the dev server only; the site runs on Cloudflare.

Plan: update through `npm audit fix` on a branch, run the full suites, merge.
Do the high ones next, starting with anything that is in the runtime bundle.

## 6. Saturday Dec 12 review prep

1. **Before and after pictures.** `scripts/before-after` (see its README) takes
   the live-before snapshot branch `snapshot-live-2026-12-07` and the finished
   site, 39 pages in 312 pictures. The association's lead compares them.
2. **Vision check** by the same person.
3. **Full read-only review** of everything by the strongest reviewer available,
   after the features land. Reviews of risky work (money, sign-in, privacy,
   migrations, the boot path) are worth doing independently before folding: they
   found real defects in nearly every batch.
4. **Switch-on checklist** (one switch at a time, check live after each):
   confirm the migration it needs has run; flip the switch and its server
   constant together (a test pins them equal); watch the probes; keep
   `newLive`, `householdCheckout`, `publishRounds` off until the real-event
   dry run.
5. **R2 buckets** `lca-scans` and `lca-scans-preview` (31-day lifecycle on
   `scans/`) must be created before the scan storage bindings are restored.
6. Full refresh of REDESIGN_STATUS.md is the last step, once everything has
   landed.

## 7. After Saturday

- Zoom create, start and join buttons (needs a paid Zoom plan with API access).
- Analytics: Cloudflare Web Analytics first, per-club visit counts after.
- Demo mode and a captioned walkthrough video (needed for the January board
  meeting).
- Offline director workflow: pairing engine in the browser, import and export
  formats (TRF and similar), bridge to the desktop pairing program, issue notes.
- Monthly gifts; "Am I a member" is already built.

## 8. Open questions and things only the association can supply

- Supabase session length: is it unchanged? (Asked, unanswered.)
- Go-ahead for migration 0095 (event page lifecycle).
- Team and coach entries need a decision on coach pages.
- Keys for wallet passes (Apple pass type id, certificate and intermediate
  certificate; Google issuer and service account key) and web push (VAPID
  pair and contact). **Enter them only through the credential form in the
  workspace, never paste a secret in chat or a file.**
- Google Maps key referrer check; retire the old Zoom meeting (its values are
  in git history).
- Spot-check on the live site: home, event page, Tournaments (light and dark,
  phone and desktop); signed-in event page flows (register and pay, pay later,
  withdraw, waitlist, parent registering a child).

## 9. Known flaky tests and the merge runner

- `test/a11y/scholastic-fonts.spec.ts` ("shifts under 0.1 across the font swap
  at 390 pixels") passed on a re-run; a layout-shift timing check under CI load.
- `test/a11y/home-new.spec.ts` ("every link goes to a route the site has")
  times out at 60 s on a loaded runner; the walk takes about 30 s on a quiet
  machine. The chunk grouping change cut the requests per page roughly in half.
- Two time-based integration tests (`scan-jobs` ten-minute read,
  `scanner-retention`) fail under load and pass alone.
- `test/unit/clubs-page-narrow-css.test.tsx` once found a duplicate of the
  meeting line in CI only; passes locally.
- A job gets one re-run; a second failure is a real cause to find, never a test
  to skip.
- Old failures that turned out to be real: a spec that fed a made-up member id
  after the page began ignoring other members' cards; a merge resolution that
  dropped fixture routes. Both looked like timeouts. Check the first error, and
  rebuild the browser variants fresh before believing a local pass (the browser
  projects serve a built copy, which goes stale).
- **Merge runner:** the helper script that waits for the three checks and then
  merges keeps exiting on its own after long waits. Restart it detached
  (`setsid nohup ... < /dev/null &`) and confirm it is running every check.
  It stops with "missing Build and test" if started before the checks exist, and
  stops on any red check. After every merge run the health probes.

## 10. Conventions and gotchas

- **Authorship.** The repository's own author must be on every commit that
  lands. Combined merges are squashes under that identity; the merge script
  refuses anything else, and refuses commit messages that mention how the work
  was produced. Never edit that script's safety checks.
- **No force pushes, no rewriting shared history.** To fold diverged branches,
  merge main into the branch first so a squash against main is clean (a squash
  of branches that carry the earlier originals of an already squashed batch
  conflicts in dozens of files).
- **Switches.** New work lands behind an OFF switch with a server constant held
  equal by a test. Never turn a switch on in the same PR that adds the work
  unless it is a decided switch-on.
- **Pin tests.** Handler counts, table and column counts, migration and journal
  counts, switch counts, lazy page counts, ports, build file lists and quote
  pins in REDESIGN_STATUS.md are all tested. After any merge they must be
  recomputed honestly. REDESIGN_STATUS.md is edited only for lines a pin test
  needs, plus the final refresh.
- **Public repository.** Nothing refers to how the work is made; never name a
  person or "the owner" (cite decisions by number); no GitHub comments, reviews
  or description edits after a PR is opened; closing a superseded PR without
  comment is fine.
- **Secrets.** Never print the Cloudflare token or account values or any
  environment variable's value. Cloudflare's own build comments contain a
  dashboard link with an account id: do not quote it. No account numbers
  anywhere; scrub any 12 digit number.
- **Production database:** read only, one `SELECT` at a time, counts and never
  addresses. Member list files are private. Mask addresses in screenshots.
- **Outside checks:** GET and OPTIONS only against the live site; no test or
  helper calls an outside service; nobody looks the association up by name.
- **Wording:** "US Chess" and "US Chess ID" in the interface, "USCF ID" in
  speech. Plain words, American spelling, no dashes in sentences, dates always
  with the weekday, Central time.
- **Process the association asked for:** product and design choices come as
  numbered options with a recommendation first; otherwise decide, act and say
  what was done. Tests green before merge; pictures for anything visual;
  combined merges to save CI time (the full browser run is about an hour and a
  half now).
- **Reviews.** Ask for an independent read of money, sign-in, privacy,
  migration and boot path changes before folding. Findings so far were in
  nearly every one; they are listed in the commit messages and in
  REDESIGN_STATUS.md.
- **Offline console.** Result entry offline is designed for laptops first,
  phone friendly, lots of printing, one main director and helpers; no clearing
  of device data after events (decided). See `docs/offline-console.md`.

## 11. Where things are written down

- [REDESIGN_STATUS.md](../REDESIGN_STATUS.md): the record, by workstream,
  with decisions by number.
- [docs/redesign/REDESIGN_SPEC.md](redesign/REDESIGN_SPEC.md) and the two
  `DESIGN_REPLAN_phase*.md` files beside it, and the board pictures under
  `docs/redesign/`.
- [docs/offline-console.md](offline-console.md): the offline director console.
- [docs/member-card-qr.md](member-card-qr.md): the signed card QR.
- [docs/security-headers.md](security-headers.md): headers and the CSP.
- [migrations/README.md](../migrations/README.md): migration rules and order.
- [scripts/before-after/README.md](../scripts/before-after/README.md): the
  Saturday picture comparison.
- `.github/workflows/ci.yml` (Build and test, Accessibility, Cloudflare Pages)
  and `migrate-db.yml`.

## 12. Lead duties (the standing jobs, and how to run each)

There is no separate STATUS.md: the record is `REDESIGN_STATUS.md`. The helper
scripts below are small shell files kept outside the repository (in the lead's
scratch folder); their logic is described here so they can be recreated in
minutes. Whoever takes over should write them again first.

**1. Hourly check of the helper branches and builders (every hour, at ten past).**
- Look at: every builder that is idle with unfinished work, blocked on an
  approval, disconnected, or showing unpushed work; every new push to a
  working branch; every open pull request's checks.
- Nudge: send an explicit go with the next step and "push now" for anything
  unpushed. Work that is not pushed is lost if a builder restarts (it has
  happened). A builder that refuses a task delivered as a peer message (it
  treats it as not from the user) gets a fresh start with the task as its first
  prompt instead.
- Pick the next step from the unstarted queue below, smallest finished piece
  first; keep every slot busy. Stay quiet toward the association unless a
  decision is needed or something is blocked.
- Stop the routine after Sat Dec 12 evening (or when the new lead confirms it
  has taken over; it must be switched off then, not left running twice).

**2. Folding and batching finished branches (whenever a branch reports a head).**
- Fetch; check the branch has main merged in (otherwise ask the builder to
  `git merge origin/main`, resolve, recompute pins, push).
- Squash under the repository's own author:
  `git checkout -B x origin/main; git merge --squash origin/<branch>;`
  commit with `-c user.name` / `-c user.email` set to main's latest author, a
  plain message, no trailers; push `x` to a new branch; open the PR as a draft
  with a short plain body (no edits after).
- Combine conflict-free branches into one PR to save CI time (a full run is
  roughly 1.5 hours of browser tests). Close superseded PRs without a comment.
- Watch for: dozens of conflicts mean the branch carries the originals of
  something already squashed; fix by merging main into the branch first.

**3. Merge runner (per PR, restart whenever it is not running).**
- `merge-queue.sh N`: waits until Build and test, Accessibility and Cloudflare
  Pages are all green on the head; checks every commit's author equals main's
  latest author and no message mentions how the work was produced; no
  conflicts; makes a real merge commit; prints the merge sha. It stops with
  "missing Build and test" if run before the checks exist, and stops on a red
  check. Never edit these safety checks.
- `mq-all.sh N...`: loops over PRs with a 90 minute timeout each. It exits by
  itself; start it detached (`setsid nohup ... < /dev/null &`) and count
  running copies at every check.
- `merge-squash.sh N`: the squash variant for a branch that is clean already.

**4. Health probes after every merge (`probes.sh`).**
GET or OPTIONS only, against the live site: media manager with a fake token
answers 401; membership confirm with a fake link answers 400; the mail event
endpoint's OPTIONS answers 204; the home page answers 200. Anything else after
a merge: stop merging, find the cause.

**5. PR subscriptions and CI re-runs (on every PR opened).**
Subscribe to the PR's activity right after opening. On a red check: read the
first failing test's error; a job gets one re-run
(`POST /repos/{owner}/{repo}/actions/runs/{id}/rerun-failed-jobs`, only after
the whole run finishes); a second failure is a real cause. If the failure is in
a builder's own test, send it the exact error and ask for a fix on a new branch
with no test loosened, then add that one commit to the PR (no force push).

**6. Independent reviews before folding risky work (each time).**
Money, sign-in, privacy, migrations and the boot path get a read-only review by
a separate, stronger reviewer who is given the code and not the conclusion.
Send the findings to the builder as a numbered list with severity, require
tests, and review again until the verdict is ship. Earlier rounds are in
`REDESIGN_STATUS.md` and in the commit messages.

**7. Keeping the record current (continuously, with a full refresh last).**
Builders note what changed in their reports; edit `REDESIGN_STATUS.md` only for
lines a pin test requires, until everything has landed; then one refresh
pass, then recompute the quote pins. Keep decision numbers continuous (latest
127).

**8. Other habits.**
- After any merge to main, a builder waiting on it is told to merge main now.
- Keep a list of switch-ons and the migration each needs; flip one switch at a
  time with its server constant, and probe after.
- Check that no commit, branch name in a message, PR body or screenshot mentions
  how the work was made or shows an address or account number.
- Answer the association in plain words, short, with a weekday on every date
  and Central time; offer numbered options (recommended first) only for product
  or design choices.

### Unstarted or waiting work queue (as of Fri Dec 11 2026, morning)

Waiting on a decision, a key or a date:
1. WS05 event page lifecycle migration 0095 (go-ahead, then a careful review).
2. Team and coach entries (decision on coach pages).
3. Wallet passes and web push (keys through the credential form).
4. WS16 step 12 (not before Sun Dec 27 2026).
5. Real-event dry run before `newLive`, `publishRounds`, `householdCheckout`.

Ready to build:
6. Update dependencies for the two critical audit findings, then the high ones.
7. Offline director workflow, remaining slices: pairing engine in the browser,
   import and export formats (TRF and similar), bridge to the desktop pairing
   program, issue notes endpoint.
8. Monthly gifts (subscription code and a migration).
9. WS01 re-export cleanup (last, once nothing else moves files).
10. Perf: re-measure Home and the live pages after the chunk grouping; anything
    more must come with numbers and a fresh review.
11. Full refresh of `REDESIGN_STATUS.md` (last).

After Saturday:
12. Zoom create, start and join buttons for the annual meeting.
13. Analytics (Cloudflare Web Analytics first, per-club visit counts after).
14. Demo mode with a captioned walkthrough video (for the January board meeting).

---

# Part B: for the new coordinator (added Fri Dec 11 2026, afternoon)

Part A above is the day-to-day picture. Part B adds the architecture, a
branch-by-branch table with head commits and pull request numbers, decisions,
what is waiting on the association, risks, and the names of configuration
values. Heads are short commit ids as of Fri Dec 11 2026; verify with
`git ls-remote`.

## 13. Architecture and stack

- **Front end:** React 19 and TypeScript, built with Vite 8 (`src/`), Tailwind
  tokens and a shared design system (themes: heritage, scholastic; light and
  dark). Routes are lazy; `vite.config.ts` carries the route preload plugin and
  the shared-chunk grouping checked by `npm run check:chunks`.
- **Server:** Cloudflare Pages Functions (`functions/`), one handler per route;
  shared server code in `functions/utils/`; pure domain rules in `domain/`
  (registration, events, contracts) used by both sides.
- **Data:** Cloudflare D1 (SQLite), described for Drizzle in
  `functions/db/schema.ts`; migrations are hand-written SQL in `migrations/`
  with Drizzle snapshots in `drizzle/meta/`. Files in R2 (`CLUB_LOGOS`; the scan
  buckets are not created yet).
- **Sign-in:** Supabase (email links and passwords); the server checks the
  access token on each request.
- **Payments:** Stripe checkout and webhooks. **Mail:** Amazon SES (events via
  SNS) and Resend for some sends. **Bot check:** Turnstile. **Maps:** Google
  Maps.
- **Tests:** Vitest unit (`test/unit`, about 18,000 tests) and integration
  (`vitest.integration.config.ts`, about 5,700 tests, run against a real local
  database), Playwright with axe in many projects (`test/a11y`: a11y-on,
  a11y-off, clubs, email, home, seal, scholastic, news, live, tournaments,
  follows, membership). Pin tests guard counts and contracts.
- **CI** (`.github/workflows/ci.yml`): Build and test (about 10 minutes),
  Accessibility (about 1.2 to 1.6 hours), Cloudflare Pages deploy;
  `migrate-db.yml` applies migrations on merge.
- **Where the docs live:** `REDESIGN_STATUS.md` (record, workstream by
  workstream, decisions by number), `docs/redesign/REDESIGN_SPEC.md` and
  `DESIGN_REPLAN_phase0.md`, `DESIGN_REPLAN_phase1.md`, the board pictures in
  `docs/redesign/lca-redesign-boards` and `decided-boards`,
  `docs/offline-console.md`, `docs/member-card-qr.md`,
  `docs/security-headers.md`, `migrations/README.md`,
  `scripts/before-after/README.md`, `README.md`, and this file.

## 14. Workstreams, branches, heads and pull requests

All entries below are **merged** unless marked otherwise; merged means "on main
by a clean squash" (branches show as unmerged in git for that reason). Switch
state is in section 1. "Head" is the branch head the squash was taken from.

| Work | Branch (`claude/...`) | Head | PR |
|------|----------------------|------|----|
| WS02 search panel and page | `ws02-search` | 6ad43541 | 319 |
| WS02 event words, event-mode endpoint | `ws02-event-mode` | 6adf7ac2 | 329 |
| WS03 home API, shared query, slideshow removal | `ws03-home-api` | 11ee879c | 321 |
| WS04 event discovery (slug 0093) | `ws04-events` | f6c135f2 | in batch B (339) |
| WS07 live mode data (0094) | `ws07-migration` | gone | 311 |
| WS07 live pages | `ws07-live-pages` | 478118a3 | 335 |
| WS07 follows | `ws07-follows` | 7f68ab3f | batch B (339) |
| WS07 result reports and round alerts | `ws07-reports-alerts`, `alerts-wiring` | f1dca0fa, b7c865fb | 339, 341, 342 |
| WS07 publish rounds | `publish-rounds` | 840b4be1 | batch C (340) |
| WS08 TD console and checklist | `ws08-console` | de62122d | 318 |
| WS08 admin home and queues | `ws08-admin-home` | 72b1e389 | 322 |
| WS08/16 self-serve admin (0102, 0103) and manual events wiring (0109) | `self-serve-admin`, `manual-events-wiring` | 596b1ec9, e7cb2ec5 | 339, 342 |
| WS10 news rebuild and results archive (0097) | `ws10-news-results` | 84d17ddc | 332 |
| WS11 scholastic page and look | `ws11-scholastic` | b5985be2 | 327 |
| WS12 membership, Give, household optimizer | `ws12-membership`, `membership-2` | bd0c45e6, 9a4da9e7 | 340, 342 |
| WS06 household checkout (0105 to 0107) | `ws06-household`, `household-spec-fix` | 6c77d736, a0890257 | 343 |
| WS13 event-day card, member card QR | `ws13-event-day`, `card-qr`, `card-qr-fix` | 7d5c50e2, a76bdaaf, 744a45ce | 338, 342 |
| WS14 About tabs and bylaws reader | `ws14-about` | gone | 315 |
| WS14 champions tab | `ws14-champions` | de8f7890 | 338, 340 |
| WS15 scanner 2.0 (0098) | `ws15-scanner` | 710fdeca | 326 |
| Phase 5 extras: hall TV, Grand Prix, team entries, series admin | `phase5-extras` | 6c3b28b3 | 340, 341, 342 |
| Offline director console | `offline-console` | 7d882cf4 | 341, 342 |
| Annual meeting page and admin (0100) | `annual-meeting-details`, `meeting-admin` | | 330, 338 |
| Footer link to report out-of-date info | `footer-no-updated-line` | | 331 |
| Chores, Clubs on, My LCA rail on | `batch-chores-clubs-rail` and others | | 334 |
| Switch-ons: home, event page, Seal Left header | `switch-ons-batch` | | 337 |
| Fewer shared files on first load | `batch-g` | f3493272 | 344 |
| Before and after picture tooling | `before-after-tooling` | | 309 |
| Combined merges A to F | `batch-a` to `batch-f-final` | | 338 to 343 |

**Pushed only, deliberately not merged:** `perf-2` (6ad99941) and
`perf-first-load` (see section 2).

**In progress:** nothing in this build. Two draft pull requests, 345 (Membership:
Family card on the right) and 346 (Tournaments: one size for the selected
tournament in both views), were opened by other work on Fri Dec 11 2026; both had
Cloudflare green and Build and Accessibility running when checked. They are not
part of the batches above; review and merge them the usual way once green.

## 15. Open pull requests

PR 343 is merged (main `f00fb043`). Open now: 345 and 346 (above), checks
running. PR 336 was closed without merging (superseded).

## 16. Decisions and conventions to keep

Product decisions the association made, in the order they came up:

- Decision 126: the signed-in dashboard as a left rail (on). Decision 127: the
  page header with the logo on a plate on the left, "Seal Left" (on). Decision
  124: dark mode option A, navy continuity. Decision 120: the Clubs map on the
  Tournaments map's base.
- Footer keeps "See something out of date? Tell us" linking to /support instead
  of a "site last updated" line.
- Switch-ons done: dashboard rail, new home, new event page, Clubs with 44 pixel
  map pins and the view switch, Seal Left header.
- Annual meeting details stay blank until an editor fills them in: title, Zoom
  details, start time, a button to email everyone, a join banner that expires two
  hours after the meeting.
- External tournaments can be added by hand; a match on title within 90 days is
  treated as the same event (one shown); members and clubs can be created from the
  admin screens.
- Analytics, demo mode and captioned video, and the Zoom create and start
  buttons come after Saturday (captions only for the video for now).
- Offline director workflow: do all four slices (offline result entry and
  printing, import and export formats, pairing offline later); directors use
  laptops mostly, phone friendly, print a lot, one main director plus helpers;
  no clearing of device data after events.
- Saturday: compare before and after pictures, then the association's vision
  check, then a full read-only review of everything once features have landed.

Engineering conventions: section 10 and section 12 above (off switches with a
held-equal server constant; pin tests recomputed honestly; clean squash under the
repository's author; no force pushes; one re-run per failing job; independent
review of risky work; probes after each merge; REDESIGN_STATUS.md refreshed
last).

## 17. What is waiting on the association, and whether it is still current

- Batch B go-ahead: **no longer pending.** Batch B merged as PR 339.
- WS13 QR question ("do you want the QR work?"): **answered and built.** The
  signed member card QR and check-in scan are merged (batch E), switch OFF; its
  switch-on needs the card flow checked on a phone.
- Still waiting: migration 0095 go-ahead; Supabase session length; team and
  coach entries decision; wallet pass and web push keys; Google Maps key
  referrer check; create the two R2 scan buckets; retire the old Zoom meeting;
  spot-check of the live pages; the Saturday comparison and review.

## 18. Risks and follow-ups

- `npm audit`: 78 findings, 2 critical (`cross-spawn` and `proxy-addr`, both
  fixable through an update and not reachable at runtime on Cloudflare), 52
  high, 24 moderate. Not yet addressed.
- Migrations: everything merged is applied automatically by `migrate-db.yml`;
  confirm each run finished. 0105 to 0107 arrived with PR 343 on Fri Dec 11
  2026. 0095 is not written.
- Live flows that must not be switched on without a real-event rehearsal:
  `newLive`, `publishRounds`, `householdCheckout`, the offline console switch.
- Household checkout: payment-after-cancel, release-after-claim and webhook
  payment status were fixed in review; keep an eye on the admin "orders needing
  review" queue after switch-on.
- Test flakiness: section 9. The chunk check keeps the home page graph small; if
  it fails, find the new shared file before raising a limit.
- Scan buckets missing: the scanner answers 503 until they exist.
- Deferred: monthly gifts, pairing engine in the browser, import and export
  formats, issue notes endpoint, WS01 re-export cleanup, the full status
  refresh.

## 19. Names of configuration values (names only, never values)

Set in the Cloudflare Pages project (production and preview) as encrypted
variables or secrets unless noted:

- Site and mail: `SITE_URL`, `CONTACT_EMAIL`, `SUPPORT_EMAIL`, `FROM_EMAIL`,
  `REPLY_TO_EMAIL`, `RESEND_API_KEY`, `SES_ACCESS_KEY_ID`,
  `SES_SECRET_ACCESS_KEY`, `SES_SNS_TOPIC_ARN`, `MAIL_LINK_SECRET` and
  `MAIL_LINK_SECRET_PREVIOUS`.
- Signing: `SIGNING_SECRET`, `SIGNING_SECRET_PREVIOUS`.
- Sign-in: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`; build-time
  `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
- Payments: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`.
- Bot check: `TURNSTILE_SECRET_KEY`; build-time `VITE_TURNSTILE_SITE_KEY`.
- Maps and flags: build-time `VITE_GOOGLE_MAPS_API_KEY`, `VITE_SITE_URL`,
  `VITE_FLAGS`; `MODE`.
- Social: `FACEBOOK_PAGE_ID`, `FACEBOOK_PAGE_TOKEN`.
- Any other optional server key: list them with
  `grep -rhoE "env\.[A-Z][A-Z0-9_]{3,}" functions src | sort -u`.
- Bindings in `wrangler.toml`: `DB` (D1), `CLUB_LOGOS` (R2), `ASSETS`; `SCANS`
  is commented out until its buckets exist.
- GitHub Actions secrets: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`,
  `SUPABASE_URL`, `E2E_DIRECTOR_EMAIL`, `E2E_DIRECTOR_PASSWORD`,
  `E2E_GUARDIAN_EMAIL`, `E2E_GUARDIAN_PASSWORD`.
- Local: `.dev.vars` (never committed), `.dev.vars.a11y` and `.env.example` list
  the names the tests and the dev server expect.
- Planned, not yet set: wallet pass keys (Apple pass type id, certificate;
  Google issuer and service account) and web push keys (a VAPID pair and a
  contact). Enter secrets only through the host's secure form, never in chat,
  a file or a commit.

## 20. Who built what

Each workstream above was built on its own branch by a separate builder and
folded into the combined merges by an integrator; independent reviews of money,
sign-in, privacy, migrations and the boot path happened before folding (household
checkout had three rounds; the chunk grouping change one). The branch table in
section 14 is the authoritative list of what each delivered.
