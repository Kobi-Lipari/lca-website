# Build brief: Delete member, made safe

Written on Tuesday, December 1, 2026, for one standalone run. Decisions 94 and 95 in `docs/redesign/ws16-decisions.md` (branch `redesign/docs-phase2`) are the authority; where this brief and the code disagree, follow the code and say so in the pull request.

The run builds one change on a fresh branch from `main`, runs the full check, opens a **draft** pull request and stops. It never merges, never touches the production database, and never writes to the preview database.

## 0. Before anything

- **Get the code.** `git fetch origin main redesign/docs-phase2`. Make a branch `fix/member-delete` from `origin/main` (check `git ls-remote origin main` first; at writing, `main` is `a475a73`). Run `npm ci`, then `npx playwright install chromium` once.
- **Read first,** on `origin/redesign/docs-phase2`: this file; `docs/redesign/briefs/member-delete-brief.md` (the earlier design: the holds read, the guard statement, the own-account refusal, the sign-in rule; its line numbers are stale); `docs/redesign/briefs/member-delete-what-should-happen.md` (its claim that `newsletter_issues` has no delete action is out of date: migration 0061 is on `main`). Read the unmerged branch `origin/audit/integrity-and-tests` (`680e5ef`) for its handler and `test/integration/member-delete.test.ts` as ideas only. It shares no history with `main`: never merge, rebase or cherry-pick from it.
- **The rules of this repository** (it is public):
  1. Nothing in any file, commit or pull request says how the work was made or names who or what made it, and no text names or refers to whoever runs the project. No co-author lines or trailers of any kind.
  2. Commits are made under the repository's own name: `git -c user.name="$(git log -1 --format=%an origin/main)" -c user.email="$(git log -1 --format=%ae origin/main)" commit`. The same pair goes on every git command that writes a commit. Never print the address.
  3. No person's name or email address in any file, test, commit or pull request. Sample content is plainly made up ("Player One", "Sample Winter Open", "Example Chess Club").
  4. Plain language: "US Chess"; a weekday on every date; "7:00 PM"; no em or en dashes anywhere. Times in Central (CST): read `TZ=America/Chicago date` when writing one.
  5. WCAG 2.2 AA. Status in words, never by colour alone.
  6. No test, build or run calls an outside service. Wrangler commands take `WRANGLER_SEND_METRICS=false WRANGLER_HIDE_BANNER=true`. Never print an environment variable's value or a secret. Never run anything against `lca-db` (production).
  7. Words on the page: straightforward and helpful for practical first-time use; never "we"; nothing about how the pages are built or may change. Explaining sentences go behind the page's Help, not beside a control. Button words never suggest something happens that does not.
  8. Lint on `main` stands at 13 errors and 11 warnings and must not rise.

## 1. What is wrong today

`functions/api/admin/members/[id].ts`, `onRequestDelete` (about line 23), LCA admins with a second factor only (`requireAdmin`):
- Lines about 38 to 58 run ten deletes and two updates one at a time (registrations, payments, club officers, tournament directors, both reminder tables, support messages and tickets, board seats, campaign recipients; guardian and `automation_runs.seen_by` set to NULL).
- Lines about 88 to 96 then run one batch ending in the member's delete. Foreign keys refuse it for almost any real member: `tournament_games` (white and black), `admin_audit_log.actor_id` (NOT NULL), `admin_audit_log.target_member_id`, `tournaments.created_by`, `email_campaigns.created_by`, `lca_posts.created_by` and `updated_by`, `board_seat_assignments.appointed_by`, `support_messages.logged_by`, `uscf_rating_history.member_id`, `scan_usage.member_id`. The catch only absorbs missing tables or columns, so the answer is a 500, after the lone statements have already removed the member's entries, payments, seats and tickets.
- Nothing is written to the activity log.
- The page (`src/pages/AdminPage.tsx` about 397, `MembersTable.tsx` about 331) confirms with "This will remove all their data" and ignores `authDeleted`.

Confirm each of these on `main` before building; they were read on `f937aca` and `a475a73`.

## 2. What is decided (decision 95)

The words: "Do 1 but with a prompt that states the event and log names and allow me to delete those too or put other owners etc.", then, on the three points put back: "1. 1 2. 1 3. 1". So:

**A delete that shows what stands in the way, with a dialog.**
1. The admin presses Delete. The page sends `DELETE` with no body, as today. If nothing needs a choice, the member is deleted in one step (so every existing caller and test that deletes a plain member keeps working). Otherwise the server changes nothing and answers 409 with `{ blockers, fingerprint }`: a list by kind, each item named (event names and dates, the activity log lines with their dates and words, child accounts by name), up to about 20 named items per kind with a count of the rest.
2. The dialog shows the list. Where a kind has a choice, each item has its choice. The gold button reads "Delete member" and is enabled only when every required choice is made. A plain button "Cancel" closes it.
3. The page sends `DELETE` again with `{ choices, fingerprint }`. The server checks again and does everything in one all-or-nothing step, or nothing.

**Per kind** (facts read on `main`; confirm them):

| What | What happens |
|---|---|
| Games played (`tournament_games` white or black) | Never deleted or blanked. If the member has any game, the delete is refused, and the dialog offers **"Turn off their account instead"** (section 3). |
| Activity log lines where the member acted (`admin_audit_log.actor_id`, NOT NULL; `actor_email`, NOT NULL, shown by `AuditLogPanel.tsx` about line 325) | Kept. Migration 0075 makes `actor_id` and `actor_email` nullable and adds `actor_label`. On delete: `actor_label` gets the member's full name, `actor_id` and `actor_email` become NULL. The log page shows `actor_label` when there is no address. |
| Activity log lines about the member (`target_member_id`) | Automatic: `target_member_id` NULL; `target_label` already holds the words. |
| Events the member created (`tournaments.created_by`) | Per event: **give to** another LCA admin or to that event's director (default: the admin doing the delete), or **delete the event**. Delete is offered only when the event has no registrations, payments or games. Reuse the event delete's own list of statements (`EVENT_DELETES`, `functions/api/tournaments/[id].ts` about line 339; export it). |
| Child accounts (`members.guardian_id`) | Per child: choose a **new guardian** (an existing member, not the one being deleted). Required. |
| Payments (`payments.member_id`, already nullable since 0019; `status` is pending, completed or failed; no foreign key to registrations, which it names by `reference_id`) | Completed and failed payments are kept as records: `member_id` NULL, and the member's full name in a new `payments.payer_name` column (migration 0075). A **pending** payment (an open checkout) blocks the delete with no choice: "A payment is still in progress. Try again later." |
| Registrations (`registrations.member_id`, NOT NULL, with the 0053 triggers) | Deleted, paid or not: the payment row keeps the money record. For an event not yet finished this frees the place. No rebuild of `registrations`. |
| Support: the member's own tickets and the messages on them | Deleted, as today (the column would SET NULL; deleting is the choice here, since they are the member's own words). |
| Support: replies the member wrote on other people's tickets (`support_messages.sender_id`, no foreign key) | Kept. Today's delete by `sender_id` erases them; stop that. Set `sender_id` to NULL if the column allows it; if not, leave it and list it in the pull request. |
| Rating history, scan usage, both reminder tables, tournament directors, club officers, board seats, campaign recipients, the member's own club rep requests, club check marks | Deleted (several already cascade). Listed in the dialog as counts. |
| Other names on records (`email_campaigns.created_by`, `lca_posts.created_by`/`updated_by`, `board_seat_assignments.appointed_by`, `support_messages.logged_by`, `clubs.told_by`/`confirmed_by`, `club_reports.resolved_by`, `club_rep_requests.decided_by`, `tournaments.approved_by`, `automation_runs.seen_by`, `site_announcement(s).updated_by`, `newsletter_issues` names) | Set to NULL automatically. Listed in the dialog as counts. A sent campaign is never deleted. |

**The guardian's own removal of a child** (`functions/api/me/children/[id].ts`) fails the same way when an activity log line names the child as its target. In that path's batch, set `admin_audit_log.target_member_id` to NULL for the child, as above (`target_label` keeps the words). The clubs stream's pull request 160 adds `DELETE FROM club_officers WHERE member_id = ?` to the same batch; if 160 has merged first, keep its line. Any other reference that would still make that path fail (games, rating history and so on) is listed in the pull request, not fixed here.

Check the full list of references against `migrations/` and `functions/db/schema.ts` on `main`; any reference not in this table is listed in the pull request with what was done and why.

**Kept from today's handler:** the newsletter and mail contact step after the batch (lines about 103 to 113) stays after the batch; the four exported log constants (lines about 10 to 19) stay, since tests import them.

**Kept from the earlier brief:** an admin cannot delete their own account; sign-in removal (`deleteSupabaseUser`) runs last, after the batch succeeds, and is skipped for ids starting `child-` and for role `guest` (answer `authDeleted: true` for those); when `authDeleted` is false the page says so in words: "The member was deleted, but their sign-in could not be removed. If they sign in again, a new empty account is made."

## 3. "Turn off their account instead"

For a member with games. It is the same `DELETE` with body `{ turnOff: true, fingerprint }` (no new method). In one batch: `members.role` set to `member` by a direct update (not `updateMemberRole`, which also changes sign-in data); the member's board seats ended if `board_seat_assignments` has an end column, otherwise deleted; their `club_officers` and `tournament_directors` rows deleted; the activity line `member_turn_off` written. Then the sign-in account is removed, by the rules above. The member row and name stay, so results stay whole.

Members have no inactive state on `main` (`schema.ts` about 595 to 614), so the page cannot show that an account is turned off, and a later sign-in with the same address makes a fresh `member` row (`functions/utils/admin/members.ts` about 34 to 46). Accept both for now and say them in the pull request. The dialog's words for this choice: "Turn off their account instead. They can no longer sign in. Their name stays on results."

## 4. Safe in one step

- **No new method and no new handler file.** The handler count is 119 (`test/unit/routes.test.ts`). `DELETE admin/members/[id]` is in the pending contracts (`test/unit/contracts-pending.ts` about line 48), so its answer may change; adding a method would need a contract.
- **The page client:** keep `adminDeleteMember(memberId)` and its signature (the frozen `test/unit/fixtures/admin-page-today.tsx` calls it, and `admin-media-manager.test.tsx` holds the live page equal to that copy; keep the table's markup the same). `handleResponse` and `ApiError` in `src/lib/http.ts` (about 57 to 62) drop a 409's body, so the new client calls read the blockers themselves. New client names go in `test/unit/fixtures/api-added-since-split.json`.
- **The fingerprint** is, per kind and per state that matters (payments by status, events by whether they are empty), the count of rows and the largest rowid.
- **The write** is one `DB.batch`. Its first statement is a guard that recomputes the fingerprint in SQL and aborts the batch when it differs, by the `json_extract` bad-path way used in `functions/api/tournaments/[id].ts` (about 364 to 381) and described in `member-delete-brief.md`. The guard selects from a one-row source (not from the member's row), so it still fires when the member is already gone. It also checks, in SQL: each event chosen for delete is still empty; each new owner exists and is an LCA admin or that event's director; each new guardian exists and is not the member; no payment of the member is pending; and, for a delete with no body, that nothing needs a choice. Bind the choices as one JSON value read with `json_each`: D1 allows at most 100 bound values in one statement.
- **Missing tables or columns** from lagging migrations are found by reads before the batch, never inside it. Today only 0070 is read first (line about 73); 0068 is a lone update in a try (about 57 to 62) and 0066 is caught when the batch fails (about 97 to 101): change all three to reads first. Add 0075: if it is not yet applied, any delete that needs `actor_label` or `payer_name` answers 409 "Try again in a few minutes." (pages can deploy before `migrate-db.yml` applies it). The step-1 read also copes with missing 0061, 0069 and 0074 tables.
- **Any failure** answers 409 with "Nothing was changed." and the reason in words.
- **The activity lines** `member_delete` and `member_turn_off` are written inside their batch: both are added to the closed `AdminAction` union in `functions/utils/admin/audit.ts` and to the activity page's labels; actor is the admin; for a delete, `target_member_id` NULL and `target_label` the member's full name; detail holds the role, the counts per kind and each choice made (event ids with new owners or "deleted", children with new guardians). No email address. Use `auditId` for the id.

## 5. Migration 0075

Number 0075 is held for this change (decision 95; the clubs stream takes 0076 or later). Change the paragraph in `migrations/README.md` (about lines 76 to 84) that names the next numbers so it says so. Make the file with `npm run db:generate -- member delete --custom --number 0075` (`db:generate` refuses `DROP TABLE` otherwise) and keep the `drizzle/meta` snapshot in step.

It does three things: `admin_audit_log` is rebuilt with `actor_id` and `actor_email` nullable and a new `actor_label TEXT`, keeping every row and index; `payments` gets `payer_name TEXT`. Test the migration on a database from `test/unit/helpers/sqlite.ts` (`openMigratedDb`) with sample rows before and after. Update `functions/db/schema.ts`; `npx drizzle-kit generate` must then report no changes. Move the figures that count migrations: `drizzle-baseline.test.ts` (about 96, 201, 204), `redesign-status-ws09-regions` (about 217), `redesign-status-ws09-step16` (about 353), `redesign-status-ws16-p2-senders` (about 91), `redesign-status-ws16-p2-templates` (about 250), and any other the full check finds.

## 6. Tests first

Write these, see them fail for the right reason, then build:
- Integration (`test/integration/`; harness `invoke` takes `{ method, as, params, body, aal, env }`, and `aal: 'aal1'` is an admin without a second factor; factories `seedMember`, `seedAdmin`, `seedTournament`, `seedRegistration`, `seedTournamentDirector`, `seedSeat`, `seedClub`, `seedMailContact`; there is no factory for payments or games, so insert those rows directly): a member with nothing in the way is deleted by a DELETE with no body, with one activity line; a member with something in the way gets 409 with the list and nothing changes; a member with games is refused; an event given to a new owner and an event deleted; a non-empty event cannot be deleted; children reattached; completed payments kept with `payer_name` and no `member_id`; a pending payment blocks; registrations removed and the place freed; the log lines kept with `actor_label` and no address; replies on other people's tickets kept; a stale fingerprint refused with "Nothing was changed."; a member already gone refused by the guard; a choice naming a member who is not an admin refused; more than 100 choices work; own account refused; `child-` and guest skip sign-in; "Turn off their account instead" keeps the name on results, removes roles and seats, and writes its line; a non-admin and `aal1` refused; 0075 missing answers "Try again in a few minutes."
- Change, do not delete, the cases that pin today's fault: the three in `member-delete-approver.test.ts` (about 90, 117 and 130), `club-rep-requests.test.ts` (about 726 to 731), `club-suggest-club.test.ts` (about 779 to 786), and any in `member-delete-club-refs.test.ts` and `member-delete-contact.test.ts` whose answer changes. About 21 other integration files and `test/unit/automation-runs-lagging-run.test.ts` (about 95) delete plain members with no body and must keep passing unchanged. Say in the pull request which cases changed and why. Never edit `test/unit/fixtures/admin-page-today.tsx`.
- Unit: the dialog (each kind shown, choices required before the button enables, focus held inside the dialog and returned on close, errors announced through a live region, radio groups labelled) and the migration.

## 7. How it is built and checked

The full lane: build; two reviews by readers who did not build it (one on correctness and data safety, one on the page, its words and WCAG); mend what they find; a block in `REDESIGN_STATUS.md` (in the WS16 part, headed for Delete member, with what the merge does: one migration, the worker not redeployed unless a file under `functions/utils/`, `domain/` or `workers/` changes, in which case run the worker's dry run and write its size against 160 KiB, gzip 48 KiB) and a record test that pins that block; a last read of the whole diff against this brief.

**The full check** before the commit: `npm run lint` (13 errors, 11 warnings at most), `npm run build`, `npm run check:bundle`, `npm run typecheck:functions`, `npm test`, `npm run test:integration`, `npm run test:a11y` (no `PW_CHROMIUM_PATH` on a home computer). On the docs branch, `docs/redesign/tools/full-check.sh <worktree> <log folder>` runs them in order, but it was written for a Linux machine; if it fails for that reason, run the commands one by one. Known cases that fail only under load: run the file alone three times before calling it a fault. Never run the integration suite between 11:45 PM and 12:10 AM UTC.

**Then:** commit (rule 2), push `fix/member-delete`, open a **draft** pull request with a plain title ("Delete member: one safe step, with a dialog for what stands in the way") and a plain body: what was wrong, what it does now, the migration, the tests changed, anything in section 2's table found different on `main`, and the full check's result. If the tooling adds a footer line to the body, leave a note in the final report so it can be removed by hand. Then stop, and report the pull request's number.

## 8. Not in this change

Group email, the Newsletter page, the mail worker, the clubs pages (beyond the references above), any production or preview database write, any merge.
