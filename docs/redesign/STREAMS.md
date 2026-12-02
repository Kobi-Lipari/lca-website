# Two streams of work, side by side

Decided on Thursday, November 12, 2026 (decision 58 in `ws16-decisions.md`, then the answer "lets do A"): one more stream of work runs beside the mail work, each in its own session, on its own machine, with its own copy of the code and its own branch. A third stream is added only after each of the two has merged a checkpoint cleanly. This file is the one place both streams read for who holds what. Either stream may add to its own part; a change to the shared rules is put up for decision first.

## The streams

- **The mail stream** (the redesign's lead since the start; a fresh lead took it over by decision 89 of Monday, November 30, 2026). WS16: the switch-on, the cutover and the newsletter's own page (checkpoint P) are merged; next come sending later (checkpoint Q, on a fresh branch from `main`), then checkpoint N (steps 9 to 11), checkpoint O (step 12) and later R. Its documents: `HANDOFF-mail.md` and the two sheets it names, `HANDOFF.md` for the history, every `ws16-*` file, the roadmap page, the setup checklist, the address map and the design canvas. It is the second to merge: the clubs stream's checkpoints S and T merged on Sunday, November 15, 2026, UTC, ahead of this stream's checkpoint P, so this stream brings `main` in and moves the counts, the snapshot numbers and the meeting lines before it opens its next checkpoint's pull request.
- **The clubs stream** (opened beside the first on Thursday, November 12, 2026 at 10:41 PM UTC; one names each stream's lead to the other). WS09, clubs as living listings: its plan first, then its build on `redesign/ws09-clubs`, cut from `main` when the build starts. Its documents: `HANDOFF-ws09.md` and every `ws09-*` file.

## What cannot be done side by side

- **The looks and words.** Every checkpoint is a draft pull request with pictures, and merges on a go-ahead. Each stream asks in its own session and keeps its asks short.
- **Merges into `main`.** One at a time. Before a stream opens a checkpoint's pull request it brings `main` into its branch and runs its full gate again. No merge on the switch-on day, on the cutover day, on the first newsletter's day, or while a newsletter is sending (the mail plan's fence F1); the mail stream's `HANDOFF-mail.md` says where those days stand, and once sending later is live the same holds near any scheduled send.
- **The preview's database.** There is one. A stream runs the guarded `npm run db:migrate:preview` only at its own checkpoint and says so first.

## Files both streams change, and the rule for each

- **`REDESIGN_STATUS.md`.** Each workstream writes only inside its own section. A figure that counts the whole repository (the number of switches, of contracted methods, of migrations) is written as it stands on the stream's own branch; the stream that merges second brings its figures up after it has brought `main` in.
- **`src/lib/features.ts` and the tests that count its switches.** Each stream adds its own switches at the end of its own group. The second to merge moves the counts.
- **Migration numbers.** The mail stream holds 0061 to 0064. The clubs stream starts at 0065, if the repository's own rules allow a gap in the numbers; its plan checks that first and says what it found.
- **`domain/contracts/registry.ts`, `test/unit/contracts-pending.ts`, `test/unit/fixtures/api-added-since-split.json`, `src/App.tsx`, `src/areas/admin/api.ts`.** Each stream adds its own lines; the second to merge resolves the meeting of the two and runs its gate again.
- **Files one stream holds for now.** The mail stream holds `src/pages/AdminEmailPage.tsx`, `src/pages/AdminPage.tsx`, `src/components/layout/Navbar.tsx`, everything under `functions/utils/mail/` and `domain/mail/`, `functions/utils/admin/campaigns.ts`, `workers/daily-emails/`, `test/a11y/builds.spec.ts` and `test/a11y/signedIn.ts`. If the clubs stream needs a change in one of them, it says which and why in `HANDOFF-ws09.md`, and the two agree on who makes it and when.
- **`src/pages/TournamentManagePage.tsx` and the region event pages** are the clubs stream's (agreed on Tuesday, December 1, 2026); a line the mail work needs there is asked of that stream.
- **The docs branch, `redesign/docs-phase2`.** Each stream edits only its own files (above) and brings the branch up to date before each push.

## Where the two meet in the work itself

- A club's own sending, a representative's sending and a club's tournament send-out are the mail work's later part and are built with WS09's club pages: the clubs stream plans where they go and does not build them without the mail stream's word on the engine's side.
- WS08's admin home, which comes after both, moves Group email and the clubs work's queues into one place; neither stream rebuilds Admin's frame before it.
