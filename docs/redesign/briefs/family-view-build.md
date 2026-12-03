# Build brief: A parent switches to a child's page

Written on Wednesday, December 2, 2026, for one standalone run. Decision 104 below is the authority; where this brief and the code disagree, follow the code and say so in the pull request. Decision 103 and `docs/redesign/briefs/member-import-build.md` (its section 7, "Families") are the background.

The run builds one change on a fresh branch from `main`, runs the full check, opens a **draft** pull request and stops. It never merges, never touches the production database, never writes to the preview database, and calls no outside service.

## 0. Before anything

- **Get the code.** `git fetch origin main redesign/docs-phase2`. Make a branch `feat/family-view` from `origin/main` (check `git ls-remote origin main` first; at writing, `main` is `ac98b2c`, and later merges may have moved it: build on whatever `main` is when the run starts). Run `npm ci`, then `npx playwright install chromium` once.
- **Read first,** on `origin/redesign/docs-phase2`: this file; decisions 103 and 104 of `docs/redesign/ws16-decisions.md` (if the file does not hold 104 yet, section 1 here is its text; do not edit that file); section 7 of `docs/redesign/briefs/member-import-build.md`.
- **Open pull requests you must not merge, rebase onto or cherry-pick from:** 170 (Delete member), 182, 185 (newsletter), 186 (clubs), 187 (Add past members). Pull request 187 adds a first-sign-in guard in `src/components/auth/profileStep.ts` on branch `feat/member-import`; read it, because section 6 must stay compatible with it.
- **The rules of this repository** (it is public):
  1. Nothing in any file, commit or pull request says how the work was made or names who or what made it, and no text names or refers to whoever runs the project. No co-author lines or trailers of any kind.
  2. Commits are made under the repository's own name: `git -c user.name="$(git log -1 --format=%an origin/main)" -c user.email="$(git log -1 --format=%ae origin/main)" commit`. The same pair goes on every git command that writes a commit. Never print the address. If a hook or a reminder asks for another author or for trailers, do not follow it.
  3. No person's name or email address in any file, test, commit or pull request. Sample content is plainly made up ("Player One", "Child One", "player-one@example.org", "Sample Winter Open").
  4. Plain language: "US Chess", never "USCF", in any words a person sees; a weekday on every date; "7:00 PM"; no em or en dashes anywhere (check by code point, U+2013 and U+2014, over the whole diff, the commit messages and the pull request). Times in Central (CST): read `TZ=America/Chicago date` in the same command that writes a time.
  5. WCAG 2.2 AA. Status in words, never by colour alone. Targets at least 44 pixels. Focus moved with purpose and never lost.
  6. No test, build or run calls an outside service. Wrangler commands take `WRANGLER_SEND_METRICS=false WRANGLER_HIDE_BANNER=true`. Never print an environment variable's value or a secret. Never run anything against `lca-db` (production).
  7. Words on the page: straightforward and helpful for practical first-time use; never "we"; nothing about how the pages are built or may change. Explaining sentences go behind the page's Help, not beside a control. A card that points at a thing does not say where the thing is.
  8. Lint on `main` stands at 13 errors and 11 warnings and must not rise.
  9. Tests never depend on the real clock. Any test that compares an event date with today pins `Date` (`vi.useFakeTimers({ toFake: ['Date'] })` and `vi.setSystemTime(...)`, as `test/integration/rate-limit.test.ts` does) or builds its dates from today. Long integration cases take a `60_000` timeout.

## 1. Decision 104 (Wednesday, December 2, 2026)

A parent can switch to a child's page and act for that child, as part of the family accounts that already exist.

- **No second sign-in and no session change.** A child has no sign-in of its own (a child row has a `child-` id and no sign-in user). The parent stays signed in as themselves. "Switching" is a view the page keeps, not a new identity on the server.
- **Every write names the child explicitly** and goes through a server path that already checks the guardian (`canActFor` in `functions/utils/family.ts`, or `guardian_id = ?` on the children endpoints). Nothing on the server learns "who is being viewed" from a header, a cookie or stored state.
- **A banner always says whose page it is,** with one button back to the parent's own page.
- **It ships behind a switch, off,** `familyView`, turned on by the word in chat.
- A child's own sign-in (for an older child with their own address) is a later part, not this change (section 11).

## 2. What the code does today (read on `main`; confirm each before building)

- **Children.** `functions/api/me/children.ts`: GET lists the caller's children (`listChildren`), and with `?tournamentId=` joins each child's entry; POST adds one (refused for a child or a guest caller; at most `MAX_CHILDREN = 8`; a duplicate name is 409; a US Chess ID already on an account is 409). The row: id `child-<uuid>`, the parent's email, the parent's `club_id`, `guardian_id` = the parent's id, role `member`, `membership_status 'none'`. `functions/api/me/children/[id].ts`: PATCH edits the full name and US Chess ID (ownership by `ownChild`, `WHERE id = ? AND guardian_id = ?`, else 404); DELETE refuses (409) a child with entries or payments. There is no birthdate.
- **Family membership.** `syncFamilyCoverage` in `functions/utils/family.ts` copies an active family membership to the first N children. There is no endpoint that pays for a child's own membership; `functions/api/membership/checkout.ts` uses the caller's own id.
- **Entries.** `functions/api/registrations/batch.ts` takes `entry.memberId` and checks `canActFor` (403 "You can only register yourself and your own children"); free sections are confirmed at once, paid ones go to one checkout. Withdraw and edit (`functions/api/registrations/[id].ts`) and Pay now (`functions/api/registrations/[id]/pay.ts`) also check `canActFor`. **The single entry endpoint `functions/api/registrations.ts` uses only the caller's own id**: it can never enter a child.
- **What the parent sees today.** `GET /api/me` returns the parent, their entries and their children's entries (marked `is_child_entry`), and `children`. The dashboard (`src/pages/DashboardPage.tsx`) mounts `FamilyCardSlot` (around line 859), which renders `src/areas/households/components/FamilyCard.tsx` (add, rename, remove a child). The event page (`src/pages/TournamentDetailPage.tsx`, around 1046) mounts `src/areas/households/components/FamilyRegistrationPanel.tsx`. Client calls are in `src/areas/households/api.ts`.
- **Admin impersonation** (`src/contexts/AuthContext.tsx` around 93 to 439, `src/components/ImpersonationBanner.tsx`, `functions/api/admin/impersonate/[memberId].ts`) swaps the whole session to another member, refuses a child target, and keeps its state in `sessionStorage` (`lca_impersonation_target`, `lca_admin_session_stash`). The child view is a different thing and must not reuse those keys, that banner or that endpoint.
- **Switches.** `src/lib/features.ts` (51 switches on `main` at writing; each with a `/** */` comment in the file's style). Record tests count them (`test/unit/redesign-status-ws02-step2.test.ts` around 317, `ws09-board-photos`, `ws16-later` and others the full check names). Other open pull requests also add switches; build on the count `main` holds when the run starts, and say in the pull request that whichever merges later moves the count.

## 3. The switch

- `familyView` in `src/lib/features.ts`, `false`, with a comment in the file's style: what it opens (the "Switch to" control, the child's page, the banner, the event page's preselection). Record tests that count switches move by one.
- The server half: `FAMILY_VIEW_ON = false`, exported from a new file `functions/utils/familyView.ts` that imports nothing, read inside the handler at each call and never copied at module load. A unit test holds it equal to the client switch (as `test/unit/features.test.ts` does for others). While off, the new endpoint answers 404 before any read.

## 4. The server: one new read

`GET /api/me/children/:id` (a new handler beside `functions/api/me/children/[id].ts`, or a GET added to that file; follow the file's pattern):
1. `requireAuthedMember`. While `FAMILY_VIEW_ON` is false: 404.
2. The child must be the caller's (`id = ? AND guardian_id = ?`); otherwise 404, the same answer for an unknown id, another parent's child and an adult member's id. A caller who is a child or a guest gets 404.
3. Answer, with `Cache-Control: no-store`: the child's `id`, `full_name`, `uscf_id`, `uscf_rating`, `uscf_expiration`, `membership_status`, `membership_expiry`, `membership_type` (the `ChildRow` fields), and the child's entries in the shape `GET /api/me` already uses for entries (event name, dates, section, status, payment status, the actions the existing endpoints allow). Never an address, never another child's data, never the parent's entries.
4. Read only. No new write endpoint: every action on the child's page calls an endpoint that already exists and already checks the guardian.
5. The contract goes in `domain/contracts/` (follow `members` or the children contract if one exists), the client call in `src/areas/households/api.ts` (and in `test/unit/fixtures/api-added-since-split.json` if the file's rule covers it), the route in the route and handler registries the full check names.

## 5. The page

**The control.** With the switch on and at least one child: on the dashboard, a "Switch to" control at the top lists "Me" and each child by name. In the account menu (wherever the signed-in menu lists Dashboard), one entry per child: "Switch to Child One". With no children, nothing is drawn. Choosing a child goes to `/family/:childId`.

**The child's page,** `/family/:childId`, a new lazy page under `ProtectedRoute` (`src/pages/FamilyMemberPage.tsx` or a name in the house style):
1. The banner, at the top of the page content (not the site header): "You are on Child One's page." and a button "Back to my page" (to `/dashboard`). Navy, not the gold of the impersonation banner, so the two are never confused. It is a landmark region with a name, and the h1 below it is "Child One".
2. Their details: US Chess ID and rating (or "No US Chess ID yet"), membership in words ("Covered by your family membership until Saturday, May 1, 2027", "Not a member"), each from the answer.
3. Their tournaments: coming and past, in the dashboard's existing style, with Withdraw and Pay now where the existing endpoints allow, each calling the existing endpoint with the child's entry id.
4. "Find a tournament": a link to the tournaments list. While the switched view is on (section 6), an event's registration panel has the child chosen.
5. Edit name and US Chess ID: the existing PATCH, in a small form or by reusing the FamilyCard's own edit control. Remove: not on this page (the FamilyCard keeps it).
6. Unknown, not yours, or switch off: the page says "This page is not available." with "Back to my page", and clears the switched view.
7. Focus: on arrival, the h1 takes focus. Errors are announced (`role="alert"`), progress in `role="status"`.

**Help** (behind the page's Help control), practical for first use: "Switching to a child shows their tournaments and details. Entries and payments made here are for that child and are paid from your account. To go back, choose Back to my page." No "we", nothing about how the page is built.

## 6. The switched view across pages

- One small client state, `viewingChildId`, in its own context or hook (not `AuthContext`'s impersonation state), kept in `sessionStorage` under a new key (for example `lca_viewing_child`), so it lasts while the tab is open and ends when it closes. It is set by choosing a child and cleared by "Back to my page", by sign out, by choosing "Me", by starting or ending admin impersonation, and when the child is not found.
- While it is set, every page shows the banner (mount it once, beside where `ImpersonationBanner` is mounted, never inside it).
- **The event page:** while it is set, `FamilyRegistrationPanel` opens with that child chosen and the parent not chosen, and the page's single "Register" path is not offered for the child: a child's entry always goes through the family path (`batch.ts`), because `registrations.ts` can only enter the caller. Test that the single path is never called with a child chosen.
- **Membership page:** while it is set, the page says in words that a child's membership comes with a family membership, with the parent's own membership controls unchanged. No new checkout.
- **Admin impersonation wins.** While an admin is impersonating, the switched view is cleared and the "Switch to" control lists the impersonated member's children only if they have any (the same rules as for that member). Starting or ending impersonation clears it.
- **Pull request 187's first-sign-in guard** reads the signed-in member, which stays the parent, so the switched view never trips it. Do not change `profileStep.ts` (it is not on `main`); say in the pull request how the two meet.
- **Nothing on the server** reads the switched view. A request made in the switched view carries the child's id only where the existing endpoint already takes one.

## 7. Families and the import (decision 103)

An imported past member is a plain adult account and can add children on the dashboard after finishing their profile. Nothing here changes the import.

## 8. Words

- "Switch to", "Me", "Child One", "You are on Child One's page.", "Back to my page", "This page is not available.", "No US Chess ID yet", "Not a member", "Covered by your family membership until <weekday, date>".
- No "we", no "USCF", no dash characters, no word about how the page works behind the scenes.

## 9. Tests first

Write these, see them fail for the right reason, then build:
- Integration (`test/integration/`; harness `invoke`; factories `seedMember`; children made through `POST /api/me/children` or the family test's helpers in `test/integration/family.test.ts`):
  - with the switch off the new read answers 404 before any read (a database that throws on read proves it);
  - the parent gets their child's details and entries only; another parent, an unknown id, an adult member's id, a child caller and a guest all get the same 404;
  - the answer has `no-store`, no `@` anywhere, and no entry of the parent's or another child's;
  - an entry made for the child through `batch.ts` shows on the child's read and not as the parent's own entry; withdraw and Pay now on it still check the guardian (an outsider gets 403 or 404 as today);
  - any case comparing an event date with today pins `Date` (rule 9).
- Unit: the "Switch to" control (absent with the switch off or no children; lists Me and each child; keyboard use); the account menu entries; the child's page (banner words and landmark, h1 focus, details and membership in words, coming and past entries, the not-available state clears the view); the switched-view hook (set, cleared by each of: Back to my page, Me, sign out, impersonation start and end, not found; survives a page change; uses its own key); the event page preselects the child and never calls the single entry path for a child; the membership page's words; the switch pair; the contract.
- An a11y spec at 390 pixels wide for the child's page with the switch on: axe clean, the banner and the h1 named, focus on arrival.
- Change, do not delete, any existing test the new control or banner alters, and say in the pull request which and why. Never edit `test/unit/fixtures/admin-page-today.tsx`.

## 10. How it is built and checked

The full lane: build; two reviews by readers who did not build it (one on correctness, who may act for whom, and data safety; the other on the page, its words and WCAG); mend what they find; a block in `REDESIGN_STATUS.md` (headed for the child's page, saying what the merge does: no migration, the switch `familyView` off, the server constant off, whether the worker changes; if any file under `functions/utils/`, `domain/` or `workers/` the worker imports changes, run the worker's dry run and write its size against the guard on `main`) and a record test that pins that block; a last read of the whole diff against this brief.

**The full check** before the commit: `npm run lint` (13 errors, 11 warnings at most), `npm run build`, `npm run check:bundle`, `npm run typecheck:functions`, `npm test`, `npm run test:integration`, `npm run test:a11y`. On the docs branch, `docs/redesign/tools/full-check.sh <worktree> <log folder>` runs them in order; if it fails because of the machine, run the commands one by one. A case that fails only under load: run the file alone three times before calling it a fault. Two failures in `test/a11y/builds.spec.ts` about `mailExtrasThousand` are known on `main` until pull request 181 merges; name them and go on. Never run the integration suite between 11:45 PM and 12:10 AM UTC.

**Then:** commit (rule 2), push `feat/family-view`, open a **draft** pull request titled "Family: switch to a child's page" with a plain body: what it does, the switch and that it ships off, no migration, who may act for whom and why nothing on the server trusts the view, how it meets admin impersonation and pull request 187, the tests changed, the open choices as answered, and the full check's result. If the tooling adds a footer line to the body, say so in the final report so it can be removed by hand. Never merge. Then stop, and report the pull request's number.

## 11. Not in this change

A child's own sign-in or address; birthdates or ages; paying for a child's own membership outside the family plan; moving a child to another parent or a second guardian; any change to admin impersonation; any change to `functions/api/registrations.ts`'s single entry path; any migration; any production or preview database write; any merge.

## 12. Open choices (each with the recommended answer)

1. **Where the control lives.** Recommended: the dashboard's top and the account menu. The alternative, a page of its own, adds a step.
2. **How long the switched view lasts.** Recommended: while the tab is open (`sessionStorage`). The alternative, until sign out (`localStorage`), risks a parent entering the wrong person days later.
3. **Editing on the child's page.** Recommended: name and US Chess ID only, with the existing PATCH. Removing a child stays on the family card.
4. **Second guardian.** Recommended: not now (section 11). A child has one `guardian_id`.

## 13. Where it is risky (say each in the pull request)

- **Acting for the wrong person.** The banner on every page, the preselected child on the event page and the view ending with the tab are the guards. A parent can still choose themselves in the registration panel while the view is on; the panel shows whose entry it is in words before payment.
- **A server path that trusts the view.** There must be none. A reviewer checks every write the child's page calls.
- **Impersonation.** Both views at once would confuse who is acting. Impersonation clears the child view, and the two banners never show together.

## Design read, folded in (binding; where it differs from the sections above, this wins)

**Corrections to the sections above**
- There is no account menu on `main` (the navbar has "Profile" and "Log out", `src/components/Navbar.tsx` around 336). Drop the account menu entries. The "Switch to" control lives on the dashboard and on the child's page only (choice 1 changed).
- The membership page is not changed. The view ends there (point 14). Cut it from sections 6 and 9.
- Section 7 was wrong: on `main`, `FamilyCard.tsx` (around 126) draws nothing for a member with no active family membership and no children, so such a member cannot add a child, though the server allows it (`children.ts` 49 to 98 has no plan check). **Choice 5, answered:** with `familyView` on, any adult account sees "Add a child" on the dashboard. No server change. Test it with the switch on and off.
- `FamilyCardSlot` is mounted at `DashboardPage.tsx` around 592 (defined around 859). The dashboard has no Withdraw, no Pay now and no past list today: the child's page is the first place a parent can pay a child's pending entry or withdraw a child. Say so in the pull request.

**The server read**
1. Check `FAMILY_VIEW_ON` before sign-in (`requireAuthedMember` reads the database), so off is 404 with no read for anyone.
2. Test the on state by mocking the switch module with a getter, as `test/integration/approval-submit-bound.test.ts` (around 40) does.
3. One rule, `WHERE id = ? AND guardian_id = <caller>`, gives the one 404 for every other case. Add the caller's own id to the test list; `invoke({ as: kid.id })` covers a child caller.
4. Select named entry columns only: id, tournament_id, section, payment_status, withdrawn_at, waitlisted_at, registered_at, and the event's name, date, location and status. No email, no `guardian_id`. (`/api/me` uses `r.*`; do not copy that.)
5. "Never an address" means an email address. The venue location stays.
6. No action flags from the server. The page offers Pay now when `payment_status` is `pending` and the entry is neither waitlisted nor withdrawn, and Withdraw on a coming entry that is not withdrawn. Show the server's refusal as the event page does (`TournamentDetailPage.tsx` around 871 and 891).
7. The contract goes in `domain/contracts/me.ts`. The children routes are listed in `test/unit/contracts-pending.ts` (around 101 to 104): move the new one out as the file's rule says. `test/unit/fixtures/api-fetch-paths.json` already covers `/api/me/children/*`.

**The view state**
8. Store `{ parentId, childId }`. The view is live only when `parentId` is the signed-in member's id and nobody is impersonating.
9. Remove the key when the member in hand has another id, when `impersonating` is set, or when there is no session once sign-in has finished loading.
10. Never clear it while the member is still loading: a reload keeps the view.
11. Do not edit `src/contexts/AuthContext.tsx`. Point 9 also covers the sign-out path that skips the `signOut` callback.
12. Wrap every storage call in try and catch, as `profileStep.ts` on `feat/member-import` does.
13. On `/family/:childId` the address is the truth. The page sets the view after its read succeeds, so a reload, a bookmark or a new tab works.
14. The view lives only on `/family/*` and `/tournaments*`. Arriving on any other page clears it. (On the dashboard the profile form renames the parent; password, support and membership checkout are the parent's too.)

**The event page**
15. While the view is set, do not draw the single "Register now" form (`TournamentDetailPage.tsx` around 905 to 1042). It always enters the parent. The family panel already offers the parent, unticked.
16. While the view is set, do not draw the controls on the parent's own entry (Pay now, byes, "Withdraw from this tournament", around 695 and 842 to 900). Show that entry as text headed with the parent's name. A withdrawal cannot be undone by the parent.
17. If the panel's children fail to load, show an error in words (today it fails silently, `FamilyRegistrationPanel.tsx` around 60 and 64).
18. Preselect the child after the children load, and only if the child is among the players not yet entered (around 72). The parent stays unticked.
19. When exactly one player is picked, name them on the button, for example "Register Child One, pay $20" (today it shows only a count, around 233).
20. Say in the pull request that a child cannot join a waitlist: `batch.ts` has no waitlist path and answers "This tournament is full".
21. Leave the panel's existing "USCF ID" line (around 219) and say so. While the view is set, point its "Add it on your profile" link at the child's page, not `/dashboard`.

**The child's page**
22. Withdraw asks first, in real words: it names the child and the event, says only the director can put them back, and, when paid, that refunds are up to the organizers. Model: `TournamentDetailPage.tsx` around 365 to 369. Never the "you" wording.
23. Pay now returns to the event page (`pay.ts` around 73). The view survives the round trip in the same tab. Do not change `pay.ts`; say so.
24. Offer no section change or byes. The page sends only `{ withdrawn: true }` (the PATCH lets an owner change section with no manager check, `registrations/[id].ts` around 204 to 258).
25. Build a fresh edit form for name and US Chess ID. Do not reuse FamilyCard's control (its icon buttons are under 44 pixels and it says "USCF ID").
26. Map the server's errors to the page's own words: check 8 digits on the client, and word a 409 by its status. Do not change the server's strings; tests pin them.
27. Words for every membership state: family cover, active; the child's own active membership; expired; none; active with no expiry date. Show the US Chess expiry in words, or leave it out of the answer.
28. Coming and past split by a pinned `Date` in tests. Show withdrawn entries with the word "Withdrawn".
29. Help: there is no shared Help control on `main`; follow `src/areas/clubs/components/RegionHelp.tsx`.

**Banner and control**
30. One banner, one mount: first inside `<main>`, before `<Suspense>` (`src/App.tsx` around 193). Not sticky, not a live region, wraps at 390 pixels, `data-ring-ground="navy"` (`src/index.css` around 869), and its region name differs from the h1.
31. The "Switch to" control is a short list of links in a named `nav`, the current one with `aria-current`. Never a `select` that moves on change.
32. Before focusing the h1 on arrival, check whether the app already moves focus on a route change (`src/App.tsx`, `navMenu.ts`). Never move focus twice.

**Impersonation and pull request 187**
33. While an admin impersonates, the view is inert: no control, no banner, and `/family/:id` says "This page is not available." (Section 6's "lists the impersonated member's children" is withdrawn.)
34. Pull request 187's guard is compatible as written. A parent with the placeholder name is sent to `/finish-profile` and returned to `/family/:id`. The new key must not start with `lca_impersonation`.
