# Hand-over: leading the website build (Mon Dec 14 2026)

Covers Sat Dec 12 to Mon Dec 14 (Central time). Written at about 11:15 AM Mon;
a refresh before 3:30 PM updates the "in flight" section. Check GitHub before
acting: GitHub is the record, this page is the summary.

Public repository: no secrets, no account numbers, no people's names, no talk of
how the work is produced. Cite decisions by number (latest is 127).

## 1. Main right now

- Head `256c375e`, merged Mon 10:07 AM (PR 384). Every merge since Sat passed the
  three checks, deployed, and passed the probes (home 200, /api/media-manager
  401, membership confirm 400, mail sender OPTIONS 204).
- The repo's GitHub Pages (Jekyll docs) build failed once on Mon 9:20 AM on a
  GitHub API 503. That is GitHub's side; the live site (Cloudflare Pages) was fine.

## 2. Merged Sat Dec 12 to Mon Dec 14

| PR | What | Merged |
|---|---|---|
| 360 | Speed: layout jumps, caching, hero and champion pictures | Sat 7:27 AM |
| 361 | Pager: no color fade under reduced motion | Sat 8:41 AM |
| 363 | Missing /assets file answers 404 with no-store | Sat 11:03 AM |
| 362 | Governance documents: clean HTML on save and on display | Sat 12:21 PM |
| 367 | Contact and support forms: abuse limits | Sat 12:30 PM |
| 374 | Delete an event and everything under it in one batch | Sat 1:11 PM |
| 368 | Small fixes from the design review | Sat 1:42 PM |
| 375 | Answer 503 while the sign-in service is down (members stay signed in) | Sat 1:58 PM |
| 376 | New page starts at the top, focus on its heading | Sat 2:17 PM |
| 379 | Unlink audit rows read in write order (flaky test fix) | Sun 9:55 AM |
| 381 | Menu sheet row: focus goes to the new page's heading, not back to Menu | Mon 9:20 AM |
| 380 | Accessibility check split into parts that run side by side | Mon 9:26 AM |
| 385 | Registration confirmation is a real dialog (redo of 372) | Mon 9:32 AM |
| 373 | Partner events stay listed until their last day ends (Central) | Mon 10:02 AM |
| 384 | Guided join and renew path, behind `joinPath` (off) | Mon 10:07 AM |

Behaviour notes: after 376, the phone Log out button leaves focus on the page
heading. After 363, every /assets request runs a Pages Function (no
`_routes.json`); at 30 to 50 files per empty-cache visit the free 100,000 a day
limit allows about 2,000 to 3,000 such visits a day. Watch Functions usage in
Cloudflare; if it nears the limit, the closed PR 370 (drop the one-year cache rule
instead) is the fallback.

Closed without merging (superseded, do not reopen): 364 (redone as 375), 365 and
366 (duplicates of 368 and 367), 370 (see above), 372 (redone as 385), 383 (refolded
as 397), 387 (refolded as 398).

## 3. In flight right now: K's picked features going ON (K, Mon 10:18 AM)

K asked for his picked features switched on on the live site so he can test them,
with pictures and a walkthrough of the live site. Merge in this order, each only
when all three checks are green, probes after each:

1. **397** navy header and footer family (decision 1B), switch `navyFamily`. Refold
   of 383. Checks were running at 11:15 AM.
2. **386** "Questions parents ask" on the Scholastic page (3B), switch `parentGuide`.
3. **398** admin Site settings page with eight runtime switches, switch
   `siteSettings`. Refold of 387. No migration (uses the existing `site_settings`
   table and the admin audit log).
4. **399** turns on `navyFamily`, `joinPath`, `parentGuide`, `siteSettings` and the
   server twin `SITE_SETTINGS_ON`. Stacked on 398. Nothing else is switched on.

Each of 386, 397, 398 bumps the switch count pins (now 90 on main after
`joinPath`; 92 after 397 and 386, 93 after 398). If one merges out of order, bring
main into the next and recompute the pins honestly.

Known gap: no accessibility build reads the navy header or the parent guide with
the switch on (the a11y builds keep the four off unless a build names them, as
with `homeV2`).

After 399 is live: a walkthrough of the live site with browser screenshots of each
part and what it should do. No account creation and no payment in the
walkthrough; K does those steps himself.

Site settings limits to tell K when it is on: an email pause longer than a day can
write off group send rows older than a day on resume; the pause does not cover
"Email all entrants" or registration-open notices; per-event settings live on the
settings page, not on each tournament page.

## 4. Open pull requests (all drafts)

"Approved" means K's own yes to merge. Nothing merges without it.

| PR | What | Checks (Mon ~11 AM) | K's approval | Next |
|---|---|---|---|---|
| 397, 386, 398, 399 | see section 3 | running | yes (Mon 10:18 AM) | merge in order |
| 369 | Lighter homepage behind `homeLighter` (off) | green | no | K's pick; stays off |
| 371 | Card payments: second path for missed webhooks, paid checks for every checkout type, paid section moves, admin "card payments to check" page | Accessibility red (Sun, one browser flake, before the CI split); needs main brought in | yes, but only after the cleanup drafts are finished | bring main in, rerun |
| 377 | Guard the production migration run (restore point, schema check, deploy waits) | green | yes, after cleanup | merge after cleanup |
| 378 | Under-18 entrants on public rosters as first name and last initial (`rosterShortNames` on) | Accessibility red on an old head (Menu focus race, fixed by 381) | yes, after cleanup | bring main in, rerun |
| 382 | One email address pattern and one set of HTML escapes (email preview now uses the 280 px logo) | green | asked, no answer | wait |
| 388 | Pin Node 22, move shadcn to dev packages | green | cleanup | see below |
| 389 | One-page runbook (part of top-10 item 9) | green | cleanup | see below |
| 390 | Small logo in the email preview, remove unused pictures | running | cleanup | see below |
| 391 | One radix-ui package for every dialog and primitive | green | cleanup | see below |
| 392 | One set of weekday and month names (about 28 Intl date calls left on purpose: time zones) | running | cleanup | see below |
| 393 | Manage page presets and fee helpers to their own file | green | cleanup | see below |
| 396 | Manage page Details, Registration and Rounds tabs to their own files (stacked on 393) | green | cleanup | see below |
| 394 | One-page status file plus decisions index 1 to 127; old file kept under docs/history | Build and test red: `status-page.test.ts` "names in the workstream table only switches that exist" reads `main` as a switch | asked, no answer | fix the test or the table, then wait |
| 395 | Refuse Pay now on a withdrawn entry; admin address check ignores case | Accessibility one part still queued | asked, no answer | wait |

Cleanup drafts (388 to 393, 396): K started these Mon 9:40 AM. They are "the
smaller findings". K has not yet said to merge them; ask him once they are all
green. The newsletter editor is already split, so its send code is left alone.

Merge order catch: 394 changes the status file every switch PR edits. Whichever of
369, 378, 397, 386, 398, 399 merges after 394 needs main brought in, its status
record edit moved to the archive path or dropped, and its switch added to the
page's On/Off line.

## 5. K's decisions (Dec 12 to 14)

- **Sat 2:36 PM, design picks:** header and footer 1B navy bar; decision 127 logo
  plate NOT picked; join 2A one question per screen; parent guide 3B "Questions
  parents ask"; all eight site settings toggles (email pause, roster short names,
  rep event posting, member import, Facebook feed stale note, event-day card,
  Instagram, live pages per event). All built behind OFF switches.
- **Sun 9:55 AM:** yes to 379 and 372 (merged as 385). Prioritize the accessibility
  test speedup.
- **Sun 11:49 AM:** "Yes to all three": 381 first, then 380, then 373 when green.
  All merged Mon.
- **Mon 10:06 AM, code health review top 10:**
  - go ahead on #5 migrate-db safety (377), #6 payment notice recovery (371), #7
    `rosterShortNames` on (378);
  - start #9 (error reporting, uptime check, a real health check; runbook is 389);
  - all of these ONLY after the smaller-findings cleanup is finished;
  - #8 second sign-in step for email and export roles: deferred a few months while
    officers get used to the site;
  - #3 delete `scripts/cleanup-tournaments.sql` and the
    `.github/workflows/recover-board-seats.yml` workflow: K asked what he needs to
    do; told it is a small PR that merges on his yes. Awaiting his yes.
  - yes to merge 384 (merged 10:07 AM).
- **Mon 10:18 AM:** switch his picked features on on the live site (section 3).
  Live tournament switches stay off.
- **Pending K's answer:** 382, 394, 395 merges; package installs so helpers can
  take screenshots (join path, navy family, parent guide). PR checks are the test
  run until he answers.
- Earlier, still standing: Supabase session length unchanged; LCA no longer prints
  physical membership cards; homepage V2 live since Fri Dec 11, K wants it lighter.

## 6. Feature switches on main (`src/lib/features.ts`)

ON (user facing): `newLook`, `themeHeritage`, `newNav`, `siteSearch`, `newHome`,
`homeV2`, `newEventPage`, `newClubs`, `clubEmailHidden`, `dashboardTabs`,
`dashboardRail` (126), `pageHeaderSeal` (127), `feedStaleNote`, `memberImport`,
`familyView`, `nameParts`, the club, board and mail switches already true.

Stay OFF unless K says: `newLive`, `publishRounds`, `tdConsole`, `consoleOutbox`,
`resultReports`, `roundAlerts`, `followerAlerts`, `householdCheckout`,
`newTournaments`, `lazyAuth`, `homeLighter`. The live tournament cluster has never
run at a real event.

OFF and waiting on a K decision: `rosterShortNames` (378), `instagram` (needs two
Cloudflare secrets from K), `eventDayCard`, `newMembership`, `newAbout`,
`mailOnePage`, `mailRequestsTab`, `manualEvents`, `selfServeAdmin`.

Going ON today via 399: `navyFamily`, `joinPath`, `parentGuide`, `siteSettings`.

## 7. CI

- The Accessibility check is now 10 parts in parallel plus a summary job that keeps
  the required name "Accessibility (Playwright and axe)". About 10 minutes, was
  about 80 to 120. Parts: a11y-on 1 to 4 of 4, a11y-off 1 to 2 of 2, clubs and
  tournaments, email and seal, news home and masthead, live scholastic membership
  and follows.
- Build and test (about 30 minutes) is now the slow job.
- Required checks unchanged: Build and test, Accessibility (Playwright and axe),
  Cloudflare Pages.
- Right after the parts finish, the summary check can be missing for a moment; a
  merge script that stops on "missing Accessibility" is fine to restart.
- Long-lived test servers crashed twice on Sun (esbuild deadlock inside wrangler);
  the split keeps each server up about 10 minutes, which should end that.
- Known flakes seen this weekend (one re-run each, then root cause):
  `members-numbered-pages` focus test, `scholastic-fonts` layout shift at font
  swap, `dashboard-tabs` browser target error, `registration-dialog.spec.ts:126`
  disposed response, `search.spec.ts:59` arrow key landing.

## 8. Waiting on K (his steps)

1. Delete stale branches on GitHub: `claude/review-code`, `claude/speed-b`,
   `handover/lead-dec-11`, `handover/lead-2026-12`, `cleanup/node-pin-shadcn-dev`,
   and the branches of the superseded PRs listed in section 2. The proxy refuses
   branch deletes from here.
2. Yes or no on #3 (delete `cleanup-tournaments.sql` and `recover-board-seats.yml`).
3. Turnstile site key (Pages build variable) and secret: club forms are broken on
   live until he enters them.
4. Facebook feed stale since Dec 7.
5. Instagram: `INSTAGRAM_ACCESS_TOKEN` and `INSTAGRAM_ACCOUNT_ID` in Cloudflare.
6. Stripe secret for a daily payment check in the worker (371 follow-up), and a
   refunds option pick in `docs/refunds.md` on the 371 branch.
7. Migration 0095 (irreversible); next free migration number is 0111.
8. Coach pages; R2 buckets `lca-scans` and `lca-scans-preview`; wallet and push
   keys (credential form only); a Cloudflare rate-limit rule on /api/search;
   rename "Untitled Pelicans Chess Tournament" and fix "TBD, LA" in the admin;
   monthly gifts.
9. 385's PR text ends with a footer line copied from 372 that breaks the
   public-repo rule; editing PR bodies is not allowed from here, so K removes it.

## 9. Queue (in order)

1. Finish section 3 (merges, then the live walkthrough with pictures).
2. Finish the cleanup drafts (388 to 393, 396), fix any red check, ask K to merge.
3. Then, per K's Mon 10:06 AM yes: 377, 371 (bring main in), 378 (bring main in),
   each merged when green.
4. Then start #9: error reporting, an uptime check, a real health check; extend the
   runbook (389).
5. If K says yes: the small PR deleting `cleanup-tournaments.sql` and
   `recover-board-seats.yml`.
6. Speed follow-ups from the Mon speed check (no K decision needed, draft PRs):
   point the home hero preload at slide 3 (it lists slide 1) and write it in every
   mode; draw the home champions band from the existing 320 px WebP copies (273 KB
   to about 70 KB); header logo from the 56/112 px copies instead of the 400 px
   file; short Cache-Control on /api/clearinghouse, /api/champions, /api/posts;
   longer cache for `public/` photos. `lazyAuth` would save 52 KB on every page but
   stays off (88 tests assume the old mock; plan in the Dec 12 handover, item J).
7. Remaining Dec 12 plan items not started: lazyAuth test harness (J), meeting
   pages and Zoom buttons (M), analytics options for K (M), offline director
   console slices (N), monthly gifts (ask K first), before/after pictures re-run (Q).

## 10. Reviews

Private review reports exist (code health and UI/UX, Dec 12; money and sign-in,
Dec 14). K has them. Do not push findings to this repository. The Dec 14 money and
sign-in review found nothing critical or high; 371 fixes most of what it found,
and 395 fixes one small item.

## 11. Standing rules

- Nothing in files, commits, branch names or PR text refers to how the work is
  produced, to tools or to people by name; no trailers of any kind.
- Commit author equals origin/main's latest author.
- No GitHub comments and no PR body edits after opening. No force pushes; if a
  branch has a bad commit message, refold it clean on a new branch.
- No secrets, account numbers or member data anywhere.
- Fold helper work as clean squashes onto latest main, open a draft PR.
- Merge only with all three checks green AND K's own yes for that PR. If a merge
  is refused by a permission check, stop; do not retry or work around it.
- One re-run of a failed job at most, then find the root cause. Never skip or
  loosen tests; recompute pins honestly.
- GET-only probes after every merge.
- No package installs without K's yes.
- Message K only for decisions or blocks; plain words, Central time with the
  weekday, numbered options with the recommendation first, "US Chess" not "USCF".
