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
- **Not on main yet:** household checkout (`householdCheckout`, migrations
  0105 to 0107), open as PR 343 when this was written (section 2).

## 2. Open pull requests and pushed branches

Open at the time of writing:

| PR | What | Do |
|----|------|----|
| 343 | Household checkout: one payment for several family members' entries and memberships, an admin page for orders held for review, migrations 0105 to 0107. Switch and server constant OFF. Passed three independent reviews; its own fixture bug is fixed. | Merge once CI is green (one unit test in the clubs page file flaked once; see section 9). Keep the switch off until the switch-on checklist in section 6. |
| 336 | Old copy of the alerts work, superseded by the combined merge that carried it. | Close without comment. |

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
- `claude/household-spec-fix`: one-file fixture fix, already carried into PR 343.
- `claude/ws06-household`: the household work as originally built; PR 343 is its
  clean fold. Abandon after 343 merges.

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
- WS06 registration and households: household checkout in PR 343 (off). Wallet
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
- Batch F (PR 343): household checkout. Open.
- Batch G (PR 344): chunk grouping and `check:chunks`. Merged.

## 4. Migrations

Migrations apply to the live database automatically when their PR merges to
main (`migrate-db.yml`); there is nothing to run by hand. After a merge, look at
the migrate run to be sure it finished.

- Applied or applying with merged work: 0093, 0094, 0097, 0098, 0100, 0101,
  0102, 0103, 0108, 0109 (and everything before).
- Arrive with PR 343: 0105, 0106, 0107.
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
