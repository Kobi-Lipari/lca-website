# Admin home: job buttons, guide and labels (work list W26)

Before and after pictures for the code on branch `claude/ov-adminhome`. All of it is behind the existing `adminHome` switch, which stays off. No new switch was added.

## What changed, in plain words

- **Six job buttons.** The five small underlined links on the admin home are now a grid of buttons with icons, two to a row on a phone and three to a row from 640 px. The sixth button, "How do I…?", opens the guide. The guide button shows for view only roles too.
- **A guide page** at `/admin/guide`, also a row in the sidebar under Overview. One short entry per admin screen: what it is for, when to use it, what to check afterward. A screen the signed in person cannot open has no entry.
- **A help line on each admin page.** The first sentence of the page's entry sits under its title. The rest (when to use it, what to check afterward) is behind "More about this page". It replaces the old gray description line on pages that had one. It is on the sidebar's pages and on Sponsors, Site photos, Site settings and Mail archive.
- **One title on the home.** The page's title reads "Admin home" and the second "Admin panel" is gone. Other admin pages keep "Admin panel" over their own section title.
- **Labels.** "Members & export" is "Members and export". "Automations & health" is "Scheduled jobs", in the sidebar and on its page.
- **Annual meeting row.** It is back in the grouped sidebar (Content group), for whoever may edit the meeting, so `/admin/meeting` opens its editor with the switch on. This was a blocker named in the preview report.
- **The words are in one file:** `src/areas/admin/adminGuide.ts`. They are a draft for the owner to read and change. A unit test (`test/unit/admin-guide.test.ts`) holds them to the copy rules.

## The pictures

All are in `img/`. Names read `<before or after>-<page>-<width>-<light or dark>.webp`, at 390, 820 and 1280 wide.

| Pictures | What they show |
|---|---|
| `before-admin-*` | Today's Admin with the switch off: the sidebar page, opening on Members. |
| `after-admin-home-*` | The new Admin home with the switch on: the title, the six buttons, the queue, scheduled jobs and latest changes, and the grouped sidebar (a select on phones and tablets). |
| `after-guide-*` | The guide page. |
| `after-page-help-*` | Scheduled jobs, with "More about this page" opened under its title. |
| `after-queue-*` | Needs attention on a phone and wider, for the card rows already on main. |

![Admin home at 390, light](img/after-admin-home-390-light.webp)
![Scheduled jobs with More about this page open, 1280, light](img/after-page-help-1280-light.webp)

## How the pictures were made, and what they can and cannot show

- Both sides are the same code built twice with the site's browser test build (`vite build --mode a11y`): once with the `adminHome` switch off and once on. Both used the switches the test build turns on for the new look, header, footer and so on.
- Nobody can sign in here. A made up admin session was planted in the browser, and the admin calls (queue, scheduled jobs, audit lines, members) were answered in the browser with made up data. Every name is made up.
- **The two sides show different data states.** The before pictures open on Members, where the made up member list is not shaped the way the page expects, so the page shows its error line over a partly drawn table. This is the stand in's fault, not the page's. Only the frame and the layout compare.
- Pages not pictured: Members, Clubs, Board seats, Site banners and the other pages with the help line were not drawn. The data they need was not made up. The help line is the same part on each.
- The live server's real queue rows (payout requests, event reports, representative requests) were not seen. They were read in the code (`functions/utils/admin/queue.ts`).

## What was checked

- App and functions type checks, and lint on every changed file, pass.
- All unit tests pass (1,085 files). New or changed: `admin-home-page.test.tsx` (one title, six buttons, guide, Annual meeting row, labels, help line, switch off unchanged) and the new `admin-guide.test.ts`.
- Browser specs on the build with the switch on, 320, 390 and 1280 wide, light and dark where the build has dark: `admin-home.spec.ts` (now also the guide and Scheduled jobs pages, the two column buttons, "More about this page" opened, 320 wide) and `admin-lists-names.spec.ts` (28 tests, run against both the switch on and the switch off builds). `scopes.spec.ts` for the admin fixtures too. Axe found nothing; every control is at least 44 px; no sideways scroll.
- `check:chunks` fails on the browser test builds both before and after, with the same file count (405 against a limit of 385 meant for the site build). This change adds no file. The site build itself was not run through it here.

## What is still open before `adminHome` can go on

From the preview report's `adminHome` section:

1. **Annual meeting row: done here.** The Newsletter has no row of its own, but its address works, and with the one Email page on its Write tab has it. Not a blocker.
2. **Queue on phones: done before this** (W14, on main). The email notices that become queue rows (payout request, event report, listing problem, club report at 14 days, representative request, club event to approve) show a source tag, a title and the waiting time, and open the screen where they are handled. Their titles come from the ticket subject, the club name or the event name.
3. **Someone must watch the queue.** With `ADMIN_HOME_ON` the email notices stop. An admin who only reads mail would miss them. This is the association's decision.
4. **The server half and the tests.** `ADMIN_HOME_ON` in `functions/utils/admin/queue.ts` must change in the same change as `adminHome` (a unit test holds the pair). Turning the switch on fails 18 existing tests in 5 files (the pair test, the media manager page tests that draw today's page beside a frozen copy, `admin-president-new-tournament`, `wizard-refresh`, `status-page`). They need updating with the switch, not before.
5. **The owner's read of the guide words.** They are a draft.

## Small things noticed, left as they were

- The home card and the Scheduled jobs page still head their list "Automations", and the queue's source tag says "Automation". The entry named only the sidebar label and the page title. Renaming those too would make the screen read the same everywhere, and needs the tests that name "Automations" changed with it.
- The sidebar row says "Audit log" and its page title says "Admin activity".
- The Email page (`/admin/mail`) and the Newsletter page draw their own frames and have no help line yet.
