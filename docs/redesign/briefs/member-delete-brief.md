# Build brief: the admin's member delete, checked first and all or nothing (K's 1a with 2a)

Written Monday, November 16, 2026. Sources: the two scouts' reports, plus my own reads of `main` at `ccf65c3`, the clubs branch `origin/redesign/ws09-clubs-v` at `5d96486` (checkpoint V, draft pull request 134), and pull request 102's commits `b84ba7d` and `6444da9` (Sunday, October 4, 2026, at 9:03 PM and 9:56 PM UTC). I only read: no file was changed, and nothing was run except reads, searches, and git show, diff and log. I mark anything that goes beyond the scouts with "(mine)".

Root for every path below: `<scratchpad>/main-wt` (main). Files from V are marked "V".

## 0. What is built, and on what

- **K's choices.** The brief assumes K picks 1a and 2a (K1). Under 1a, the delete checks first, refuses in plain words before it removes anything, and removes everything in one all-or-nothing batch. Under 2a, it refuses and says why, instead of deleting anyway and blanking the name.
- **The fault on main.** In `functions/api/admin/members/[id].ts`, `onRequestDelete` (line 20) makes 12 writes one at a time (lines 35-47 and 55). Then it runs one batch (67-75), which ends with the member's delete.
  - Eleven references are never cleared, and the nightly US Chess rating reading alone is one of them.
  - So for most members with history, a foreign key refuses the batch. The handler throws a 500, and the page shows "Request failed (500)".
  - The member stays, but their entries, payments, seats, tickets and their children's link are already gone.
  - Nothing is written to the activity log.
- **Base.** Cut the branch from `main` after V merges (pull request 134), as the lead planned (lead notes, 8:40 AM UTC today). V changes the same handler and the same tests (section 6).
  - Use pull request 102 as the idea and the start of the test file. Do not merge or cherry-pick it: it predates 0066, 0068, 0069, 0070 and the mail batch.
- **No migration.** It is live code with no switch (K9).

## 1. The order of work in `functions/api/admin/members/[id].ts`

Line numbers are V's file unless marked "main".

**Step 1. Who may delete (unchanged).** `requireAdmin` (`functions/utils/auth.ts:143`) lets in an LCA admin with a second factor and answers 401 or 403 as today. It returns the admin's own row (`authResult.member`), which step 6 writes into the activity line.

**Step 2. The member (unchanged).** `SELECT * FROM members WHERE id = ?`, or 404 `Member not found` (pinned by `test/integration/club-tables-edges.test.ts:62-71`).

**Step 3. Your own account (new, mine).** If `authResult.member.id === memberId`, answer 409 with the "own account" words (section 2), with no read.
- This is needed because the activity line in the batch names the admin in `admin_audit_log.actor_id`, which is NOT NULL and has no delete action. A self delete would therefore fail on a foreign key and get the wrong words (K7).

**Step 4. The holds read.** One statement with the member's id bound as `?1`. It writes nothing. Each count reads one reference:

| count | reference read | migration | index |
|---|---|---|---|
| games | `tournament_games.white_member_id` OR `black_member_id` | 0019:70-71 | none (scans the table) |
| entries | `registrations.member_id` | 0003:54 | `idx_registrations_member_id` |
| payments | `payments.member_id` | 0019:44 | `idx_payments_member_id` |
| logged | `admin_audit_log.actor_id` | 0029:19 | `idx_admin_audit_actor` |
| seats, seatsNow | `board_seat_assignments.member_id` (seatsNow adds `ended_at IS NULL`) | 0025:83 | `idx_seat_assignments_member` |
| directing | `tournament_directors.member_id` | 0003:92 | `idx_tournament_directors_member_id` |
| children | `members.guardian_id` | 0036:13 | `idx_members_guardian_id` |

- If any count is above 0, answer 409 with the words built from the counts and `existing.role` (section 2), and stop.
- Every one of these tables predates 0060, so no lagging database lacks one.

**Step 5. The lagging-migration probes (mine; this follows V's idiom at lines 71-78).**
- Each probe is a read that changes nothing, run with `.all()`, in this order:
  - **a. 0060.** `SELECT c.list_id, c.skipped_count, r.sending_at, k.optional_off_at, k.complained_at, h.contact_id FROM email_campaigns c, email_campaign_recipients r, mail_contacts k, mail_list_choices h LIMIT 0`. It builds `mailRows`, which is `leaveSendingNewsletter` (`lists.ts:352`) plus `forgetEmptyContact` (`lists.ts:384`).
  - **b. 0066.** `SELECT c.told_by, c.confirmed_by, r.resolved_by, q.decided_by, q.member_id FROM clubs c, club_reports r, club_rep_requests q LIMIT 0`. It builds `clubClears`, which is today's five statements in today's order.
  - **c. 0068.** It sits under a comment that starts `  // Migration 0068's one reference`. The probe is `SELECT seen_by FROM automation_runs LIMIT 0`, and it builds `runMarksClear`.
  - **d. 0070.** V's block, kept word for word: `approvalsClear`.
- **On a probe failure.** Each catch is `if (!isMissingTableOrColumn(err)) throw err`, followed by the group's existing log line: `NEWSLETTER_ROWS_UNREAD_LOG`, `CLUB_REFERENCES_UNCLEARED_LOG`, `RUN_MARKS_UNCLEARED_LOG` or `APPROVALS_UNCLEARED_LOG`. A missing table or column leaves that group out of the batch. Any other failure is a 500, and nothing has changed.
- **Why probes.** With a single batch, a missing table would refuse the whole delete. Asking first keeps today's "goes on with one log line" true.

**Step 6. The one batch, statement by statement.** D1 runs a batch as one transaction (`lists.ts:242`, `sectionsRepo.ts:574`).

1. **Guard.**
   - The statement: `SELECT json_extract('{}', '$member kept ' || length(m.id)) FROM members m WHERE m.id = ?1 AND (EXISTS …)`, with one EXISTS for each hold in step 4.
   - SQLite raises "bad JSON path" only for a row that the WHERE keeps (`sectionsRepo.ts:84-89`; `draftGuard`, `tournaments/[id].ts:338-343`). So the batch stops if a hold lands after step 4.
   - Seat terms and director rows cascade (0025:83, 0003:92), so without the guard they would vanish silently with the member (scouts).
   - `length(m.id)` rather than the id, so the error text names no one (mine).

   The member's own rows:
2. `DELETE FROM tournament_reminders WHERE member_id = ?`
3. `DELETE FROM tournament_attendee_reminders WHERE member_id = ?`
4. `DELETE FROM uscf_rating_history WHERE member_id = ?` (new)
5. `DELETE FROM scan_usage WHERE member_id = ?` (new)
6. `DELETE FROM club_officers WHERE member_id = ?`
7. `DELETE FROM email_campaign_recipients WHERE member_id = ?` (K6)
8. `DELETE FROM support_tickets WHERE member_id = ?`. Their messages go by the cascade (0005:77) (K5).

   Names on other records are dropped and the rows kept:
9. `UPDATE support_messages SET logged_by = NULL WHERE logged_by = ?` (new). This replaces main's `DELETE FROM support_messages WHERE sender_id = ?` (K5).
10. `UPDATE admin_audit_log SET target_member_id = NULL WHERE target_member_id = ?` (new; `target_label` keeps the words, 0029:11-15) (K3)
11. `UPDATE tournaments SET created_by = NULL WHERE created_by = ?` (new)
12. `UPDATE email_campaigns SET created_by = NULL WHERE created_by = ?` (new)
13. `UPDATE lca_posts SET created_by = NULL WHERE created_by = ?` (new)
14. `UPDATE lca_posts SET updated_by = NULL WHERE updated_by = ?` (new)
15. `UPDATE board_seat_assignments SET appointed_by = NULL WHERE appointed_by = ?` (new)
16. `...clubClears,`: `told_by`, `confirmed_by`, `resolved_by`, `decided_by`, then `DELETE FROM club_rep_requests WHERE member_id = ?`
17. `...runMarksClear,` (`seen_by`, moved into the batch)
18. `...approvalsClear,` (V's)

   The activity line:
19. `INSERT INTO admin_audit_log (id, actor_id, actor_email, action, target_member_id, target_label, detail) SELECT ?, ?, ?, 'member_delete', NULL, ?, ? WHERE EXISTS (SELECT 1 FROM members WHERE id = ?)`
   - The id is made as `audit.ts:94` makes it, with the admin's id and email.
   - The label is `${full_name} <${email}>`, as `role.ts:50` writes it, and the detail is `{"member_id": …}`.
   - It is written only while the member is still there, the way the club save writes its own line (`clubs/save.ts:176-199`) (L2, K4).

   The member:
20. `DELETE FROM members WHERE id = ?`. The check marks go by the cascade (0069:35). On the newsletter page branch, the three `newsletter_issues` writers are set to NULL by the database (0061:29-31).

   After the member, once their address is no longer held:
21. to 24. `...mailRows,` (three newsletter statements, then the empty contact)

If K2 relaxes a hold, add its statement before statement 19, and narrow the read and the guard to match:
- entries only in events that have started: `DELETE FROM registrations WHERE member_id = ?`
- only completed payments hold: `DELETE FROM payments WHERE member_id = ? AND status <> 'completed'`
- only a seat held now holds: `DELETE FROM board_seat_assignments WHERE member_id = ?`
- directors do not hold: `DELETE FROM tournament_directors WHERE member_id = ?`
- children are unlinked: `UPDATE members SET guardian_id = NULL WHERE guardian_id = ?`

**Step 7. After the batch.**
- **The guard raised.** It is recognised by `bad JSON path: '$member kept` in the error or its causes, as `isDraftChanged` does (`tournaments/[id].ts:346-355`). Read the holds again and answer 409 with their words. If that read finds none, use the "another record" words.
- **`FOREIGN KEY constraint failed`.** Answer 409 with the "another record" words, and write one log line that names no one (L6).
- **Anything else.** Rethrow, which gives a 500 with nothing changed.
- **Statement 20 changed no row.** Another delete took the member first. Answer 404 `Member not found`, with no sign-in call. Read its result by its own index, since the mail rows follow it (like `tookEvent`, `tournaments/[id].ts:358`).
- **The sign-in.** Call `deleteSupabaseUser` (`supabase.ts:37`) only for an account row. A `child-` id or a `guest` role has no sign-in (`scripts/apply-memberships.mjs:238-240`), so answer `authDeleted: true` for those (L5, mine).
  - Otherwise the sign-in service's client throws for such an id, returns false, and the page would show a false sign-in line.
- **Answer.** `{ success: true, authDeleted }`, byte for byte as today.

**Within D1's limits.**
- **Statements.** At most 28 in the batch, plus up to 5 if K2 relaxes holds.
- **Parameters.** At most 6 per statement (the activity line). The limit is 100 (`sectionsRepo.ts:110-111`).
- **Queries.** At most 9 counted as batches, or 36 if every statement counts. Either way this is inside the free plan's 50 (`plan.ts:73`): the admin read, the member, the holds, 4 probes, the batch, and one re-read.
- **Outside calls.** Two: the sign-in check (`supabase.auth.getUser`) and the sign-in removal.
- **Time and scans.** The scans with no index read small whole tables: game colours, `target_member_id`, the `created_by` columns and `lca_posts`.

**Code forms to keep, so older record tests hold (mine, from reading them).**
- Write each 0066 statement as `prepare('<exact SQL>')` (`redesign-status-ws09-step4.test.ts:240`, `migration-0066-club-pages.test.ts:224`).
- Keep the four log constants, their `console.warn(...)` lines, and `if (!isMissingTableOrColumn(err)) throw err`.
- Keep V's two approval lines word for word, and write the 0068 block before them (V `redesign-status-ws09-step16.test.ts:273-279`).
- Write the batch as an array literal inside `await context.env.DB.batch([`. Spread every optional group by name, so that no `])` appears before `DELETE FROM members WHERE id = ?` (V `redesign-status-ws09-v-review.test.ts:258-267`).
- Do not write `DELETE FROM members WHERE id = ?` in a comment above the 0066 clears.
- Rewrite comment line 32 on main ("Every table that references this member") so it is true, and drop lines 45-46 on main ("an admin can reattach them": no such tool exists).
- New words in code, comments and the record must use no dash characters, no tool names and not the old initials (`redesign-status-ws09-step13.test.ts:26-34`).

## 2. The refusal's words (all K's, K8)

Every 409 is built from three parts: the lead sentence, then "It has to stay because" with the reasons joined by commas and a final "and", then the next steps that apply.

- **Lead sentence:** "{Name}'s account was not deleted, and nothing was changed."
- **Reason phrases, in this order:**
  1. "they have played {n} game(s)"
  2. "they have {n} entries in events" (one: "1 entry in an event")
  3. "they have {n} payment(s) on record"
  4. "the activity log records {n} thing(s) they did"
  5. "they hold or have held a board seat"
  6. "they are named director of {n} event(s)"
  7. "they are the parent on {n} children's profiles" (one: "1 child's profile")
- **Next steps, in this order, each only when it applies:**
  - Any of reasons 1-5: "Those records stay for good."
  - A seat held now: "To end the seat they hold now, use Board seats."
  - Reason 6: "If they no longer direct those events, remove them as director of each one, then try again."
  - Reason 7: "A child's profile uses its parent's email address. The parent can remove a profile that was never used, from My LCA; a child who has played keeps theirs."
  - Last, when any of reasons 1-5 apply, the role line:
    - for any role other than Member: "To take away what they can do on the site, change their role to Member."
    - for Member: "Their role is already Member, so the account can be left as it is." (reworded from pull request 102's `6444da9`)
- **Example:** "Pat Example's account was not deleted, and nothing was changed. It has to stay because they have 1 entry in an event and the activity log records 1 thing they did. Those records stay for good. Their role is already Member, so the account can be left as it is."
- **Own account:** "You can't delete your own account here. Another LCA admin can, if it needs to go."
- **Another record:** "{Name}'s account was not deleted, and nothing was changed, because another record on the site still points at it. Leave the account as it is, and report this so it can be looked at."
- **Empty name:** if `full_name` is empty, use "This member's account".

## 3. What the admin's page shows

The files are `src/pages/AdminPage.tsx` (`MembersSection`: `confirmDelete` at 369-371, `handleDeleteMember` at 373-376) and `src/areas/membership/api.ts:281-287`.

- **At load: nothing new is drawn and no new request is made (mine).** `test/unit/admin-media-manager.test.tsx:449-466` draws Admin for an LCA admin at `/admin` and `/admin/members`, beside the frozen copy `test/unit/fixtures/admin-page-today.tsx`, and compares markup and requests. Do not edit that copy.
- **The button and dialog.** The trash button (`MembersTable.tsx:329-335`) and the dialog's Cancel and Delete buttons (`ConfirmDialog.tsx:16-17`) are unchanged. Only the question changes: "Delete {Name}'s account? This cannot be undone. If the site keeps records that point at the account, such as games, entries or payments, nothing is deleted and you are told why."
- **One note above the table.** It goes where `ErrorNote` sits (line 392).
  - It is a `<p role="status">`, as `AdminEmailPage.tsx:827` does, drawn only once there is something to say, and cleared when the next delete starts.
  - A refusal or failure uses `ErrorNote`'s red classes (253-258).
  - "Deleted" uses `bg-ok-100 text-ok`, a pair already drawn (`AuditLogPanel.tsx:58`), so the contrast test meets no new pair (mine).
- **What the note says, by answer:**
  - **409 or 403:** the server's words, and the row stays.
  - **200:** the row leaves, with "{Name}'s account was deleted."
  - **200 with `authDeleted` false:** "{Name}'s account was deleted, but their sign-in could not be removed, so they could sign in again and get a new, empty account. Ask whoever looks after the site to remove the sign-in by hand." A sign-in left behind makes a new row at the next sign-in (`functions/utils/admin/members.ts:34-45`).
  - **404:** the row leaves, with "{Name}'s account had already been deleted." Detect it with `err instanceof ApiError && err.status === 404`, as `EmailUnsubscribePage.tsx:30` does.
  - **Anything else:** "{Name}'s account may not have been deleted, because something went wrong. Reload the page to see whether it is still listed." The row stays.
- **The call.** `adminDeleteMember` returns `{ success: true; authDeleted: boolean }` instead of `void`.
- **The activity page.** `AuditLogPanel.tsx` shows "Deleted a member", red like "Deleted ticket" (line 57). Add `'member_delete'` to the `AdminAction` union (`audit.ts:11-61`).

## 4. Every reference to a member, and how this change treats it

There are 29 on main, 30 with V and 33 with the newsletter page branch (P). "Alone" means today's lone statement on main, at the line given. "Blocks" means it is never cleared today, so the delete fails.

| # | reference (schema.ts line; migration) | on delete | today (main) | this change |
|---|---|---|---|---|
| 1 | tournament_games.white_member_id (424; 0019:70) | none | blocks | holds |
| 2 | tournament_games.black_member_id (425; 0019:71) | none | blocks | holds |
| 3 | registrations.member_id (222; 0003:54) | none | deleted alone (35) | holds (K2a) |
| 4 | payments.member_id (405; 0019:44) | none | deleted alone (36) | holds (K2b) |
| 5 | admin_audit_log.actor_id (486; 0029:19, NOT NULL) | none | blocks | holds, always |
| 6 | board_seat_assignments.member_id (473; 0025:83) | cascade | deleted alone (43) | holds (K2c); guard |
| 7 | tournament_directors.member_id (270; 0003:92) | cascade | deleted alone (38) | holds (K2d); guard |
| 8 | members.guardian_id (600, 609-613; 0036:13) | none | set NULL alone (47) | holds (K2e) |
| 9 | admin_audit_log.target_member_id (489; 0029:22) | none | blocks | statement 10 |
| 10 | tournaments.created_by (116; 0003:46) | none | blocks | statement 11 |
| 11 | email_campaigns.created_by (442; 0021:19) | none | blocks | statement 12 |
| 12 | lca_posts.created_by (555; 0037:27) | none | blocks | statement 13 |
| 13 | lca_posts.updated_by (556; 0037:28) | none | blocks | statement 14 |
| 14 | board_seat_assignments.appointed_by (476; 0025:86) | none | blocks | statement 15 |
| 15 | support_messages.logged_by (345; 0026:21) | none | rows removed by the sender delete (41) | statement 9 |
| 16 | clubs.told_by (91; 0066:122) | none | batch (69) | statement 16, behind probe b |
| 17 | clubs.confirmed_by (95; 0066:124) | none | batch (70) | statement 16 |
| 18 | club_reports.resolved_by (756; 0066:147) | none | batch (71) | statement 16 |
| 19 | club_rep_requests.decided_by (773; 0066:161) | none | batch (72) | statement 16 |
| 20 | automation_runs.seen_by (795; 0068:51) | none | set NULL alone (55) | statement 17, behind probe c |
| 21 | uscf_rating_history.member_id (520; 0034:20) | none | blocks | statement 4 |
| 22 | scan_usage.member_id (535; 0035:14) | none | blocks | statement 5 |
| 23 | tournament_reminders.member_id (280; 0005:15) | cascade | deleted alone (39) | statement 2 |
| 24 | tournament_attendee_reminders.member_id (296; 0005:34) | cascade | deleted alone (40) | statement 3 |
| 25 | club_officers.member_id (248; 0003:76) | none | deleted alone (37) | statement 6 |
| 26 | email_campaign_recipients.member_id (567; 0038:25) | none | deleted alone (44) | statement 7 (K6) |
| 27 | support_tickets.member_id (316; 0005:58) | set null | deleted alone (42) | statement 8 (K5) |
| 28 | club_rep_requests.member_id (767; 0066:157) | none | batch (73) | statement 16 |
| 29 | club_check_marks.member_id (808; 0069:35) | cascade | cascade | cascade |
| 30 (V) | tournaments.approved_by (0070:36) | none | V: batch | statement 18, behind probe d |
| 31-33 (P) | newsletter_issues.created_by, updated_by, scheduled_by (0061:29-31) | set null | database | database |

Columns and tables that have no reference to a member:
- **Hold a member's id with no reference:**
  - `support_messages.sender_id` (340) is left as it is on other people's tickets (K5).
  - `site_announcement.updated_by` (461) and `site_announcements.updated_by` (512) are left as they are.
- **Dropped:** `impersonation_log` (0024:6-7) was dropped in 0032:11.
- **Keyed by address, with no member reference:** `mail_contacts` (removed only when it is empty), `mail_list_choices` and `mail_do_not_send` (both untouched: `lists.ts:374-379`), `mail_lists`, and `email_campaign_recipients.contact_id`.
- **No member column:** `contact_messages`.

## 5. Tests

**Rule (mine).** Record tests count the `it(` cases in many of these files:
- step 4 counts `member-delete-club-refs`;
- step 13 counts `automation-runs*`;
- step 14 and V's review count `club-check-emails`;
- checkpoint M counts `member-delete-contact` and `ses-path*`;
- V's step 16 counts `member-delete-approver` (4 cases).

So change existing cases in place, keep every touched file's case count, and put every new case in a new file.

**A. New `test/integration/member-delete.test.ts`.** Start from pull request 102's six cases. Snapshot every referencing table for the member before and after, and mock `deleteSupabaseUser` to count calls.
- **Holds** (each answers 409 with its words, changes nothing and makes no sign-in call):
  - a game as White (the opponent's score in the manage answer is unchanged);
  - a game as Black;
  - an entry, and a withdrawn entry;
  - a membership payment with no entry;
  - activity lines as actor from an admin's role change, from a withdrawal online, and from a club save, with both role lines;
  - a seat held now and an ended seat;
  - a director row;
  - a parent;
  - several holds together, in the fixed order;
  - your own account.
- **Cleared** (each answers 200, the row is kept with the link NULL and its dates kept): references 9 to 15 in the table.
- **Gone** (each answers 200, the rows are gone): references 21 to 25 and 27; another member's ticket stays.
- **The activity line:** exactly one `member_delete` line with the admin as actor, `target_member_id` NULL, the label "Name <email>", and `member_id` in the detail. None is written on any refusal or failure.
- **The answer:** `{"success":true,"authDeleted":false}` byte for byte.
- **Account rows:** a `child-` row and a `guest` row never reach the sign-in call.
- **References 16-20, 26, 28-30** are already held by the existing tests listed below.

**B. The all-or-nothing proofs** (in the new file):
- B1. The last statement made to fail: a test-only `CREATE TRIGGER … BEFORE DELETE ON mail_contacts … RAISE(ABORT, 'made to fail')`, with an empty contact seeded for the member's address.
  - The handler throws `/made to fail/`.
  - Every table is unchanged, the member stays, there is no activity line and no sign-in call.
  - Drop the trigger in `finally`.
- B2. The same proof with the member's own delete made to fail (a trigger on `members`).
- B3. An unknown reference, using a test-only table like pull request 102's `later_feature`: 409 with the "another record" words, nothing changed, one log line.
- B4. A hold landing between the read and the batch. A stand-in D1 inserts, just before the real batch, a seat term, then a director row, then an entry.
  - Each gives 409 with that hold's words, and the new row is kept, not removed by a cascade.
- B5. The member deleted just before the batch: 404 and no activity line.
- B6. A missing table for each probe: one log line, and the delete goes on (the existing tests, mended below).

**C. New unit tests:**
- `test/unit/member-delete-references.test.ts`. Use `openMigratedDb` with `migrationFiles()` and `userTables` (`test/unit/helpers/sqlite.ts`), plus `PRAGMA foreign_key_list` as `migration-0066-club-pages.test.ts:213-224` does.
  - Every foreign key to `members` must equal the test's list of 29 (30 after V), each with its treatment.
  - The handler's text must hold the read, the statement or the cascade for each one.
  - The test fails when a new migration adds a reference.
- `test/unit/member-delete-words.test.ts`, for the exported words builder:
  - singular and plural;
  - the fixed order;
  - both role lines, and the line for a seat held now;
  - the director and parent steps;
  - no dash characters and not the old initials.

**D. New page test `test/unit/admin-member-delete.test.tsx`** (jsdom). Draw `AdminPage` at `/admin/members` with a request stand-in, as `admin-media-manager.test.tsx:127` does. Check:
- the question's words;
- 409: the server's words in a `role="status"` note, and the row kept;
- 200 with `authDeleted` true, and with false;
- 404;
- a 500 with a body that is not JSON;
- 403;
- `adminDeleteMember` returns the answer.

**E. Existing tests, changed in place:**
- **On main:**
  - `test/integration/member-delete-club-refs.test.ts:106-118`: its cause becomes an activity line as actor (409, club references as they were). The creator case moves to A.
  - `test/integration/edges.test.ts:913-950`, kept as one case:
    - a seat holder gets 409, and the seat term and recipient row are kept;
    - a member with no seat is deleted, and the recipient row is gone.
  - `test/integration/club-check-emails.test.ts:460-482`: the holders hold seats (`holder()` at line 78). Remove their terms by hand first, as `club-save-pictures.test.ts:85-86` removes activity rows.
  - `test/integration/automation-runs.test.ts:218-230`: the stand-in now fails `SELECT seen_by FROM automation_runs LIMIT 0` with "database is locked".
  - `test/integration/ses-path.test.ts:687-708`: use `laggingDb({ name: 'list_id', kind: 'column' })` instead of the batch that always throws.
  - `test/unit/club-tables-lagging-run.test.ts`, the stand-in at line 26: give it an email and seed the admin as a member, needed if the activity line is in the batch (L2). The case at 125 deletes `player-one`, who is `player-two`'s parent; delete `player-two` there.
  - `test/unit/automation-runs-lagging-run.test.ts:33`: the same stand-in and seed fix.
- **On V:**
  - `test/integration/member-delete-approver.test.ts`:
    - cases at 90-102 and 117-125 become 409 refusals;
    - the case at 130-141 becomes 409 with the entry kept (line 140 flips);
    - the header at 1-22 is rewritten;
    - case 2 is unchanged.
  - `test/unit/migration-0070-club-event-approval.test.ts:32`: the same stand-in and seed fix.
- **Unchanged:** `club-tables-edges`, `club-save-pictures`, `automation-runs-table`, `member-delete-contact`, `ses-path-edges`, `public-tournament-columns`, `region-grant-handlers:327-337`, `observer.test.ts:63`, `media-manager.test.ts:386` and the edges 403 cases.

**F. The record (mine):**
- A new `REDESIGN_STATUS.md` section and its record test, `test/unit/redesign-status-member-delete.test.ts`, as pull requests 128 and 129 did.
- Pins that move:
  - `redesign-status-ws09-step13.test.ts:231` (the lone `seen_by` `.run()`);
  - V `redesign-status-ws09-v-review.test.ts:268` (`not.toMatch(/created_by = NULL/)`), 269 (the FOREIGN KEY throw text) and 425 ("known fault").
- V's review lines 420-424 still pass, but only because the lines they look for are gone (L12).

## 6. The clubs branch (V) and the order

- **What V changes in the delete file:**
  - adds `APPROVALS_UNCLEARED_LOG` (18-19);
  - adds the 0070 probe and `approvalsClear` (63-78);
  - puts `...approvalsClear,` in the batch just before the member's delete (94);
  - adds a comment line (85-86).
  The 12 lone writes are unchanged.
- **What else V adds:**
  - `test/integration/member-delete-approver.test.ts` (4 cases; the fourth holds the fault, lines 127-129);
  - delete cases in `public-tournament-columns.test.ts:179-190` and `:236-272`;
  - `migration-0070-club-event-approval.test.ts:210-233`;
  - `region-grant-handlers.test.ts:327-337`;
  - three actions in `audit.ts` and `AuditLogPanel.tsx`;
  - `PENDING_COUNT` 104;
  - the record follow-up "A member delete that fails has already deleted (WS09 checkpoint V)." (V `REDESIGN_STATUS.md:5334`).
- **Order:** pull request 133 (the switch-on), then pull request 134 (V), then this change, cut from main after V merges. This change:
  - keeps V's block word for word;
  - rewrites V's three cases;
  - closes V's follow-up with a "Closed in …" tail, as the record closes others.
- **Other branches:** `redesign/ws16-switch-on`, `preview-switches` and `redesign/ws16-page` touch none of these files. P's migration 0061 adds references 31-33, so whichever of P and this change merges second adds them to the coverage test (L11).

## 7. What stays out

- Design B (anonymising, "Former member") and any request-to-be-removed process (K10).
- A self-service account delete, a deactivate or ban, a tool to relink a child to a parent, and any refusal of deleting another LCA admin.
- The same shape elsewhere:
  - the child profile delete (`me/children/[id].ts:94-102` lacks the rating history and scan clears; L8);
  - the club delete (`admin/clubs/[id].ts:415-451`; `REDESIGN_STATUS.md:4803`);
  - the admin's event delete (`tournaments/[id].ts:406-408`).
- Getting back rows lost by earlier failed deletes (Time Travel is 7 days, and a restore replaces the whole database: `migrations/README.md:126-128`).
- Pull request 102's other fixes, the delete button's accessible name, `ErrorNote` for other sections, and any delete on the live site used as a check.

## 8. Questions for the lead

1. **L1. Base:** after V merges (recommended), or on main now with the clubs lead mending V.
2. **L2. The activity line:** inside the batch (recommended: a delete and its line go together; it needs the three unit stand-ins fixed), or after it with `recordAdminAction`, the event delete's pattern (`tournaments/[id].ts:361-367`).
3. **L3. The mail statements:** inside the one batch behind probe a (recommended), or in their own batch after it with every failure swallowed, as today (main 87-92).
4. **L4. The contract:** brief 0.2 (`REDESIGN_SPEC.md:204`) says a pull request that changes an endpoint takes its contract and lowers `PENDING_COUNT` (104 to 103 after V). WS09 step 4 and pull request 129 left changed endpoints pending. Which way?
5. **L5. The sign-in call:** skip it for `child-` and `guest` rows and answer `authDeleted` true (recommended).
6. **L6. A log line for the "another record" refusal,** naming no one (recommended).
7. **L7. The activity page:** a "Deleted members" filter as well as the label? The server reads up to 20 actions per filter (`admin/audit.ts:33`).
8. **L8. The child profile delete's two clears:** a follow-up (recommended) or folded into this change.
9. **L9. The record:** the section's heading; closing V's follow-up; whether to note that `REDESIGN_STATUS.md:4473` ("has lost only the mark of who saw a run") was not so; and telling K that pull request 102's member delete part is replaced.
10. **L10. Branch name,** for example `fix/member-delete`.
11. **L11. P's three references** are added by whichever of P and this change merges second.
12. **L12. V's review lines 420-424:** tighten them to the new shape, or leave them.

## 9. K's choices

1. **K1. 1a and 2a.** Q8 (`REDESIGN_SPEC.md:3435`) is still "assumed, K to confirm".
2. **K2. Holds.** Games and the activity log's own lines hold either way. For the rest (all recommended as shown):
   - (a) any entry, withdrawn ones too, or only entries in events that have started;
   - (b) any payment row, or only completed ones;
   - (c) any seat term, held now or ended, or only one held now;
   - (d) any director row, or none;
   - (e) being a parent refuses, or the children are unlinked as today.
   Unlinking leaves child rows that carry the parent's address and, with an active membership, keep it in the newsletter audience (`lists.ts:91-105`; `me/children.ts:82-89`) (mine).
3. **K3. Activity lines about the member:** keep each with the name and email as written, and drop only the link (recommended).
4. **K4. The delete's own line:** name and email (recommended), the name only, or no line.
5. **K5. Support:** their own tickets go, as today (recommended). Their replies and notes on other people's tickets stay; today they are deleted.
   - Board replies are logged only for observers (`board/tickets/[id].ts:179-185`), and admin replies are written with the sender `'admin'` (`admin/support/[id].ts:75-76`) (mine).
6. **K6. Group email rows already sent to them:** they go, as today (recommended), or they are kept with the link cleared.
7. **K7. Your own account:** refused in words (recommended).
8. **K8. The words** in sections 2 and 3.
9. **K9. Ship with no switch:** only LCA admins meet this. Brief 0.2 asks for K's yes before the merge (Q34), as with pull requests 128 and 129.
10. **K10. Anonymising (2b)** stays out unless K asks for it later.
- Reminder: until this ships, no member with history should be deleted from Admin (docs `HANDOFF.md:141`).

## 10. What I could not check

- Cloudflare's current D1 limits, and whether D1 counts each statement in a batch as a query.
- Whether node:sqlite's `run()` raises the guard inside the unit stand-in's batch. B4 and the lagging tests will show it.
- Whether pull request 102 is open on GitHub.
- How many live members hold each reference.
- The live 500 body.
- All the pins above come from reading the tests. No test, build or lint was run.

### Critical Files for Implementation
- <scratchpad>/main-wt/functions/api/admin/members/[id].ts
- <scratchpad>/main-wt/src/pages/AdminPage.tsx
- <scratchpad>/main-wt/functions/utils/admin/audit.ts
- <scratchpad>/main-wt/test/integration/member-delete-club-refs.test.ts
- <scratchpad>/main-wt/src/areas/membership/api.ts