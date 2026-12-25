# Website status

Last checked: Thursday, December 17, 2026, against `main` at `0248add3`.

This page is the short, current picture of the site. It replaces the long redesign record, which is kept as history in [`docs/history/REDESIGN_STATUS-2026-11-18.md`](docs/history/REDESIGN_STATUS-2026-11-18.md). Numbered decisions are listed one line each in [`docs/decisions.md`](docs/decisions.md); the latest decision is 129. A unit test (`test/unit/status-page.test.ts`) holds the switch lists, the migration numbers and the decision count on this page equal to the code, so a change to any of them updates this page in the same pull request.

## How the site runs

- **Pages and server:** React and TypeScript built with Vite, served by Cloudflare Pages; the server is Pages Functions under `functions/`, with shared rules in `domain/`.
- **Data:** Cloudflare D1, with hand-written SQL migrations in `migrations/`. Every merge to `main` deploys the site and applies new migrations to the live database.
- **Services:** sign-in through Supabase, payments through Stripe, mail through Amazon SES, the spam check through Turnstile, maps through Google Maps.
- **Checks on every pull request:** Build and test, Accessibility (Playwright and axe, in parts that run side by side), and the Cloudflare Pages preview.

## Switches

Switches live in `src/lib/features.ts`. Code behind an off switch is on `main` but not shown to visitors. Switches with a server half are turned on together with their server constant (a test holds each pair equal), one at a time, with a check of the live site after each.

**On:** `aboutChampions`, `adminFrame`, `adminHome`, `becomeSponsor`, `calmSurfaces`, `cancelEvent`, `centeredForms`, `championsPage`, `changeSection`, `checkInList`, `clubCards`, `clubEmailHidden`, `clubKeepers`, `clubPageHeader`, `clubPhotos`, `clubProfile`, `clubsListFirst`, `clubsOwnMap`, `clubsStickyMap`, `controlRoom`, `dashboardRail`, `dashboardTabs`, `donatePresets`, `eventDayCard`, `eventRegister`, `eventRow`, `familyView`, `feedStaleNote`, `goldForAction`, `governanceTidy`, `headerNoChampions`, `helpReplies`, `heroLook`, `heroPhoto`, `homeLighter`, `homeOnce`, `homeV2`, `joinPath`, `largerText`, `letterPictures`, `loadingShapes`, `mailArchive`, `mailAsk`, `mailLater`, `mailLists`, `mailOnePage`, `mailPage`, `mailPageSend`, `mailRequestsTab`, `mailSendWiden`, `mailTools`, `mailTournaments`, `memberImport`, `memberPayments`, `membershipChooser`, `nameParts`, `navyFamily`, `newAbout`, `newClubs`, `newEventPage`, `newHome`, `newLook`, `newMembership`, `newNav`, `newNews`, `newsTidy`, `newTournaments`, `pageHeaderPhotos`, `pageHeaderSeal`, `parentGuide`, `payAfterEntry`, `phoneHeaderCompact`, `quietHeader`, `regionEvents`, `rosterShortNames`, `roundsResultsFirst`, `scoreboard`, `serifTitles`, `sitePhotos`, `siteSearch`, `siteSettings`, `sponsorLadder`, `sponsors`, `tabBarHome`, `themeHeritage`, `walkInCheckIn`, `whoIsPlaying`.

**Off:** `clubTournaments`, `consoleOutbox`, `eventStrip`, `eventStripLive`, `externalTags`, `festivals`, `followerAlerts`, `footerColophon`, `gpSeries`, `hallTvPolish`, `homeChampions`, `homeChampionsV2`, `homeClubsV2`, `homeDoorsV2`, `homeFeatured`, `homeLive`, `homeMembershipV2`, `homeNewsV2`, `homeRecap`, `homeResults`, `homeSearch`, `homeSidePanel`, `homeTopV2`, `homeTrustLine`, `homeWeek`, `householdCheckout`, `instagram`, `jobRuns`, `lazyAuth`, `liveMarker`, `manualEvents`, `mastheadTucked`, `memberCardQr`, `membershipRequirementSwitch`, `myLcaRail`, `newDashboard`, `newLive`, `newScholastic`, `newsLeadCard`, `orgNews`, `publishRounds`, `resultReports`, `roundAlerts`, `scanner2`, `scheduledChanges`, `seasonSchedule`, `selfServeAdmin`, `sitePauses`, `standingDirectors`, `tdConsole`, `themeScholastic`, `tournamentQuickFilters`, `wellnessView`.

`newLive`, `publishRounds` and `householdCheckout` stay off until a real event has been run through them as a dry run.

## Workstreams

Status words: **on** (live), **built** (on `main`, switch off), **partial**, **waiting**.

| Workstream | Status | Switches |
| --- | --- | --- |
| WS01 design system and accessibility | on; the navy header and footer on | `newLook`, `themeHeritage`, `navyFamily` |
| WS02 navigation and search | on | `newNav`, `siteSearch` |
| WS03 home page | on; the lighter homepage on, some home rows built | `newHome`, `homeV2`, `homeLighter`; the `home*` rows that are off |
| WS04 event discovery | on; the quick filters built | `newTournaments`, `tournamentQuickFilters` |
| WS05 event page | on; lifecycle migration waiting | `newEventPage` |
| WS06 registration and households | built | `householdCheckout` |
| WS07 live mode | built | `newLive`, `publishRounds`, `resultReports`, `roundAlerts`, `followerAlerts` |
| WS08 director and admin tools | built; site settings on | `tdConsole`, `consoleOutbox`, `adminHome`, `selfServeAdmin`, `manualEvents`, `siteSettings` |
| WS09 clubs | on | `newClubs`, `clubKeepers`, `regionEvents`, `clubPhotos` |
| WS10 results archive and news | on; the association's own posts held back | `newNews`, `orgNews` |
| WS11 scholastic hub | built; the parent guide on | `newScholastic`, `themeScholastic`, `parentGuide` |
| WS12 membership and giving | built; the guided join path on, monthly gifts not started | `newMembership`, `joinPath` |
| WS13 My LCA dashboard | on, the event-day card with it; card QR built | `dashboardRail`, `eventDayCard`, `memberCardQr` |
| WS14 governance and board | built | `newAbout`, `aboutChampions` |
| WS15 scanner 2.0 | built; waiting on its storage buckets | `scanner2` |
| WS16 mail and newsletter | on | the `mail*` switches |

## Migrations

The highest migration on `main` is 0113; the next free number is 0114. Numbers 0062, 0063, 0064, 0080, 0083, 0084, 0088, 0095, 0096, 0099 and 0104 are not used. 0095 is held for the event page lifecycle: it is not written, cannot be undone once applied, and waits for a go-ahead and a careful review. Migration rules are in `migrations/README.md`.

## Waiting on the association

- A go-ahead for migration 0095 (event page lifecycle).
- A decision on coach pages, for team and coach entries.
- Keys for wallet passes and web push, and for the Instagram feed, entered as Cloudflare secrets.
- The two storage buckets for scanner 2.0, before its storage is turned back on.
- A real-event dry run before `newLive`, `publishRounds` and `householdCheckout`.
- WS16 step 12, not before Sunday, December 27, 2026.

## Where else to read

- [`docs/decisions.md`](docs/decisions.md): every numbered decision, one line each.
- [`docs/redesign/REDESIGN_SPEC.md`](docs/redesign/REDESIGN_SPEC.md): the redesign brief.
- [`docs/offline-console.md`](docs/offline-console.md), [`docs/member-card-qr.md`](docs/member-card-qr.md), [`docs/security-headers.md`](docs/security-headers.md).
- [`docs/handover.md`](docs/handover.md): for new volunteers; [`docs/backup.md`](docs/backup.md): backup and restore.
- [`docs/runbook.md`](docs/runbook.md): the everyday jobs, and what to do when something on the live site breaks.
- [`migrations/README.md`](migrations/README.md): migration rules and order.
