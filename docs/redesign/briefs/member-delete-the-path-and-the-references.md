Summary: on main (ccf65c3), the member delete makes twelve writes one at a time before its one batch. It writes nothing to the activity log. Its batch still fails on nine kinds of reference that ordinary use creates; the nightly US Chess rating record alone is enough. A failed delete therefore keeps the account and loses the member's entries, payments, seats, tickets and family link, and the admin sees "Request failed (500)". Pull request 102 (branch origin/audit/integrity-and-tests, Sunday, October 4, 2026) already wrote an all-or-nothing version. It was never merged, but the brief's Q8 assumes it is there.

Read-only: no file was changed. The only commands run were reads, searches, and git show, diff, log and merge-base.

## 1. The delete path as written (main, ccf65c3)

**functions/api/admin/members/[id].ts, `onRequestDelete` at line 20**
- 23: `requireAdmin`. This admits an LCA admin with a second factor only (functions/utils/auth.ts:143-151).
- 26-28: `SELECT * FROM members WHERE id = ?`. Line 30 answers 404 "Member not found".
- Nothing else is read before the first write. There is no check of games, the activity log or any other reference.
- These run ALONE, each its own statement:
  1. 35: `DELETE FROM registrations WHERE member_id = ?`
  2. 36: `DELETE FROM payments WHERE member_id = ?`
  3. 37: `DELETE FROM club_officers WHERE member_id = ?`
  4. 38: `DELETE FROM tournament_directors WHERE member_id = ?`
  5. 39: `DELETE FROM tournament_reminders WHERE member_id = ?`
  6. 40: `DELETE FROM tournament_attendee_reminders WHERE member_id = ?`
  7. 41: `DELETE FROM support_messages WHERE sender_id = ?`. This takes their replies and notes on anyone's ticket.
  8. 42: `DELETE FROM support_tickets WHERE member_id = ?`. Each ticket's messages go by cascade (migrations/0005:77).
  9. 43: `DELETE FROM board_seat_assignments WHERE member_id = ?`. Migration 0025:78-79 says these rows are "Never deleted".
  10. 44: `DELETE FROM email_campaign_recipients WHERE member_id = ?`
  11. 47: `UPDATE members SET guardian_id = NULL WHERE guardian_id = ?`
  12. 55: `UPDATE automation_runs SET seen_by = NULL WHERE seen_by = ?`. This is inside a try. A missing table logs RUN_MARKS_UNCLEARED_LOG (58); any other error is rethrown (57).
- So the task's "ten single-statement deletes" are ten deletes plus two lone updates (47 and 55). All twelve stay done when the batch fails.
- The ONE BATCH, 68-75:
  - 69: `UPDATE clubs SET told_by = NULL WHERE told_by = ?`
  - 70: `UPDATE clubs SET confirmed_by = NULL ...`
  - 71: `UPDATE club_reports SET resolved_by = NULL ...`
  - 72: `UPDATE club_rep_requests SET decided_by = NULL ...`
  - 73: `DELETE FROM club_rep_requests WHERE member_id = ?`
  - 74: `DELETE FROM members WHERE id = ?`
- Catch at 76-80:
  - Only "no such table" or "no such column" is caught (functions/utils/clubs/migrationLag.ts:14-16). That logs CLUB_REFERENCES_UNCLEARED_LOG and deletes the member alone (79).
  - A foreign key failure is rethrown (77).
- Only after success, a second batch at 89: `leaveSendingNewsletter`'s three statements (functions/utils/mail/lists.ts:357-372) and `forgetEmptyContact` (lists.ts:387-391). A bare `catch` at 90-92 swallows any error and logs NEWSLETTER_ROWS_UNREAD_LOG.
- 97: `deleteSupabaseUser`, the sign-in account (functions/utils/supabase.ts:37-63). It never throws.
- 99: answers `{ success: true, authDeleted }`.

**Audit log:** nothing is written, at any time, on success or failure.
- The file imports no audit helper (lines 2-7).
- The closed list of actions in functions/utils/admin/audit.ts:11-61 has no member delete action.
- No trigger fires on a member delete. The member triggers are on INSERT and UPDATE only (migrations/0057:25-51).
- Console lines:
  - the three constants at lines 10, 13 and 16, written only in the cases above;
  - supabase.ts:47 and :57, "Could not delete Supabase user <id>: ...", which prints the member's id.
- On a foreign key failure the handler writes no line of its own.

**On failure:** the error leaves the handler and nothing catches it, because no _middleware file exists anywhere under functions/. The runtime answers 500. The tests hold it as a throw: test/integration/member-delete-club-refs.test.ts:115 `rejects.toThrow(/FOREIGN KEY constraint failed/)`.

**The page**
- src/pages/AdminPage.tsx, routes /admin and /admin/:section (src/App.tsx:257-258). Members is the default section (AdminPage.tsx:140).
- Button: a trash icon titled "Delete member" (src/areas/admin/components/MembersTable.tsx:331).
- Question (AdminPage.tsx:374): `Delete member "${m.full_name}"? This will remove all their data. This cannot be undone.` The buttons are "Cancel" and "Delete" (src/areas/admin/components/ConfirmDialog.tsx:16-17).
- Call: `adminDeleteMember`, src/areas/membership/api.ts:281-287, typed `Promise<void>`.
- On success: the row leaves the list (AdminPage.tsx:375) and no message is shown.
  - authDeleted is never read. The handler's comment at [id].ts:94-96 says it is "Reported so the admin can see it", so the comment and the page disagree.
- On failure: the catch in `confirmDelete` (AdminPage.tsx:370) puts the error in the red note above the table (ErrorNote at 253-258, placed at 392).
  - `handleResponse` (src/lib/http.ts:49-53 for a body that is not JSON, 57-60 for JSON with no `error`) makes that text "Request failed (500)".
  - The member stays in the list and nothing says rows were removed. A second try fails the same way.

## 2. Every reference to members(id), in migration order

**Foreign key enforcement**
- The repo says D1 always enforces foreign keys:
  - migrations/README.md:14 "with foreign keys on (D1 always has them on)";
  - migrations/README.md:74-75 "`PRAGMA foreign_keys` cannot switch foreign keys off in a D1 migration";
  - test/unit/helpers/sqlite.ts:7 "D1 always enforces foreign keys".
- This matches what I know of D1: on by default, and `defer_foreign_keys` only postpones the checks. I could not read Cloudflare's pages from here.
- The runtime code never changes it: there are 0 PRAGMA hits in functions/ and workers/.
- Only migrations touch it:
  - foreign_keys OFF/ON: 0003:1/111, 0005:1/87, 0025:20/106, 0026:13/30, 0027:12/33;
  - ON only: 0001:5 and 0002:4;
  - defer_foreign_keys: 0019:10, 0033:17, 0038:12, 0040:11, 0046:22.
- Test helpers:
  - test/unit/helpers/sqlite.ts:53 turns keys on and drops PRAGMA lines;
  - the integration runtime enforces them (see the FOREIGN KEY assertions in section 3).

**References.** Final shape of each column; "none" means no delete action is written.
- 0001:48, recreated 0003:46, `tournaments.created_by`, none. NOT handled; blocks.
- 0001:55, recreated 0003:54, `registrations.member_id`, none. Deleted alone at line 35.
- 0001:64, then 0003:64, rebuilt 0019:44, `payments.member_id`, none. Deleted alone at 36.
- 0001:76, then 0003:76, `club_officers.member_id`, none. Deleted alone at 37.
- 0003:92, `tournament_directors.member_id`, CASCADE. Deleted alone at 38.
- 0003:103-104, rebuilt 0019:70-71, `tournament_games.white_member_id` and `black_member_id`, none. NOT handled; blocks.
- 0005:15, `tournament_reminders.member_id`, CASCADE. Deleted alone at 39.
- 0005:34, `tournament_attendee_reminders.member_id`, CASCADE. Deleted alone at 40.
- 0005:58, `support_tickets.member_id`, SET NULL. Deleted alone at 42, so the tickets go instead of being kept.
- 0005:78, `support_messages.sender_id`, no reference at all. Deleted alone at 41.
- 0021:19, `email_campaigns.created_by`, none. NOT handled; blocks.
- 0021:31, rebuilt 0038:25, `email_campaign_recipients.member_id`, none. Deleted alone at 44.
- 0024:6-7, `impersonation_log.admin_id` and `target_member_id`, none. The table was dropped in 0032:11.
- 0025:83, `board_seat_assignments.member_id`, CASCADE. Deleted alone at 43.
- 0025:86, `board_seat_assignments.appointed_by`, none. NOT handled; blocks.
- 0026:21 (ALTER), `support_messages.logged_by`, none. Not cleared, but every note is written with sender_id equal to logged_by (functions/api/board/tickets/[id].ts:131-138), so line 41 removes those rows. No code writes a row that would be left, so this is not a live blocker.
- 0029:19, `admin_audit_log.actor_id` (NOT NULL), none. NOT handled; blocks.
- 0029:22, `admin_audit_log.target_member_id`, none. NOT handled; blocks.
- 0034:20, `uscf_rating_history.member_id` (US Chess ratings), none. NOT handled; blocks.
- 0035:14, `scan_usage.member_id`, none. NOT handled; blocks.
- 0036:13 (ALTER), kept in the rebuilds 0040:31 and 0046:49, `members.guardian_id`, none. Cleared alone at 47.
- 0037:27-28, `lca_posts.created_by` and `updated_by`, none. NOT handled; blocks.
- 0060, the mail work: no member reference at all.
  - `mail_contacts` (0060:22-28) is keyed by address;
  - `mail_list_choices` points at contacts and lists (0060:45-46);
  - `mail_lists.club_id` points at clubs (0060:57);
  - `mail_do_not_send` has no reference (0060:31-36);
  - `email_campaign_recipients.contact_id` has no reference (0060:60).
  - The contact is removed by address after the member is gone (line 89).
- 0066:122 and 124 (ALTER), `clubs.told_by` and `clubs.confirmed_by`, none. Cleared in the batch at 69-70.
- 0066:147, `club_reports.resolved_by`, none. Batch, 71.
- 0066:157, `club_rep_requests.member_id`, none. Batch, 73.
- 0066:161, `club_rep_requests.decided_by` (rep request approvals), none. Batch, 72.
- 0068:51, `automation_runs.seen_by`, none. Cleared alone at 55.
- 0069:35, `club_check_marks.member_id`, CASCADE. Removed by the cascade; no statement needed.
- Branch origin/redesign/ws16-page, 0061:29-31, `newsletter_issues.created_by`, `updated_by` and `scheduled_by` (the newsletter letters' writers), SET NULL. Cannot block.
- Branch origin/redesign/ws09-clubs-v, 0070:36 (ALTER), `tournaments.approved_by` (event approvals), none. Cleared in the batch on that branch.

Columns that hold a person's id with no reference: `site_announcement.updated_by` (0022:12), `site_announcements.updated_by` (0031:42) and `support_messages.sender_id`. They cannot block the delete, and after it they point at nothing.

functions/db/schema.ts carries the same references, for example 116, 222, 345, 424-425, 442, 476, 486, 489, 520, 535, 555-556, 756, 767, 773, 795 and 808.

## 3. Tests of the delete

**On main**
- **test/integration/member-delete-club-refs.test.ts**
  - 79: a member named in every place 0066 adds is deleted; dates and outcomes are kept, their own request goes, and the answer is `{"success":true,"authDeleted":false}`.
  - 95: other members' references are unchanged.
  - 106-118: a member who created an event throws "FOREIGN KEY constraint failed", stays, and keeps the club references, which shows the batch rolling back. It seeds no entry or payment, so it never sees the loss.
  - 120: a plain member is deleted.
  - 131: a club's rep, a member and a visitor are refused with 403, 403 and 401.
  - 147 and 169: before 0066, the delete goes on with one log line that names no one.
  - 187: any other batch failure is rethrown and the member stays.
- **test/integration/edges.test.ts**
  - 913-950, "deleting a member clears every reference": covers a seat and a campaign recipient only.
  - 952-963: the answer carries authDeleted.
  - 313 and 361: an auditor and a director get 403.
- test/integration/observer.test.ts:63 and test/integration/media-manager.test.ts:386: refused with 403.
- test/integration/member-delete-contact.test.ts:67-168: the mail contact is kept or removed by forgetEmptyContact's rules.
- test/integration/automation-runs.test.ts:186-218 and test/integration/automation-runs-table.test.ts:223-250: seen_by is cleared and the rows kept; a missing table is logged; any other failure stops the delete.
- test/integration/club-check-emails.test.ts:460-480: the check marks go by the cascade.
- test/integration/club-tables-edges.test.ts:26-71: a member named in many club rows is deleted; a second delete answers 404.
- test/integration/club-save-pictures.test.ts:87: deleting a rep who saved a club page answers 200.
- test/integration/ses-path.test.ts:646-701 and test/integration/ses-path-edges.test.ts:533-570: the sending newsletter's rows and counts.
- test/unit/club-tables-lagging-run.test.ts:116-182 and test/unit/automation-runs-lagging-run.test.ts:103-135: runs on a database built to 0060 only, and on one built from every migration.
- Text checks of the file: test/unit/migration-0066-club-pages.test.ts:79-83, test/unit/redesign-status-ws09-step4.test.ts:234-250 and test/unit/redesign-status-ws09-u-review.test.ts:269.
- No test on main checks entries or payments after a failed delete.

**Branch origin/redesign/ws09-clubs-v (5d96486), test/integration/member-delete-approver.test.ts**
- 90-102: an admin who approved through POST /api/admin/tournaments/[id]/approval gets an activity row ('tournament_approved'), so their delete throws FOREIGN KEY, they stay, and approved_by stays.
- 104-113: an approver the log does not name is deleted; approved_by becomes NULL and approved_at is kept.
- 117-125: a club rep with one activity row throws and stays.
- 130-141: this case holds the fault as today's behavior. A member with an entry and an activity row throws and stays, and line 140 expects the entry to be gone. Lines 127-129 read: "main's behaviour today and a known fault, not this checkpoint's: the rows the delete removes one statement at a time go before the batch that fails, so the member stays and their entry is gone." A fix must turn line 140 around.

**That branch's change to the delete path** (git diff origin/main...origin/redesign/ws09-clubs-v)
- APPROVALS_UNCLEARED_LOG at lines 18-19.
- A read-only probe, `SELECT approved_by FROM tournaments LIMIT 0`, at 73.
- `UPDATE tournaments SET approved_by = NULL ...` built at 74 and placed in the batch just before the member's delete, at 94.
- The twelve lone writes are unchanged.
- Other delete cases on that branch: test/integration/public-tournament-columns.test.ts:182-272, test/unit/migration-0070-club-event-approval.test.ts:159-217 and test/integration/region-grant-handlers.test.ts:333.

**Pull request 102, not on main**
- Commits b84ba7d ("Member delete: all or nothing, and no longer blocked by a rating on file", Sunday, October 4, 2026, 9:03 PM UTC) and 6444da9 (9:56 PM UTC).
- On origin/audit/integrity-and-tests and pull/102. It forked from main at 4c1a466 (Friday, October 2, 2026); `merge-base --is-ancestor` says neither commit is in main.
- What it does:
  - refuses with 409 before any write when the member has a game or an activity row as actor;
  - puts every statement in one batch;
  - deletes the rating history and scan counts;
  - sets NULL on admin_audit_log.target_member_id, tournaments.created_by, email_campaigns.created_by, lca_posts.created_by and updated_by, board_seat_assignments.appointed_by and support_messages.logged_by;
  - turns any other FOREIGN KEY failure into a 409 that ends "Nothing was changed."
- Its test is test/integration/member-delete.test.ts on that branch, six cases at lines 38-150.
- It predates 0066, 0068, 0069, 0070 and the mail batch.

**Brief against code:** docs/redesign/REDESIGN_SPEC.md:3435 (Q8) says "Member delete is refused with a plain message for a member with games, as PR 102's change does, and nothing is anonymised (assumed, K to confirm)." Main has no such refusal.

## 4. D1 all-or-nothing

**What the repo records**
- functions/utils/mail/lists.ts:242: "in one db.batch, which D1 runs as one transaction and counts as one query".
- functions/utils/events/sectionsRepo.ts:574: "Runs queries as one D1 batch (one transaction)."
- sectionsRepo.ts:110-111: "D1 binds at most 100 parameters to one statement."
- functions/utils/mail/plan.ts:
  - :73 "On the free plan, inside 50 outside calls and 50 queries an invocation";
  - :83 "On Workers Paid, inside 10,000 outside calls and 1,000 queries";
  - :86 "the 30 seconds waitUntil lasts after the answer".
- REDESIGN_STATUS.md:4543 calls a batch "one transaction on D1's one writer".
- member-delete-club-refs.test.ts:106-118 shows a rollback in the test runtime.

**From what I know of D1** (not checked against Cloudflare's pages, since outside requests are not allowed):
- A batch runs its statements in order as one transaction, and an error in any of them rolls back the whole batch. BEGIN and COMMIT are not accepted, so batch is the way to get a transaction.
- Per statement: at most 100 bound parameters and 100,000 bytes of SQL. A query may run up to 30 seconds, and a row or value is at most 2 MB.
- I know of no cap on the number of statements in a batch.
- I am not sure whether Cloudflare counts a batch as one query or counts each statement. The repo says one.
- By my count, a delete batch of about 30 one-parameter statements stays inside the free plan's 50 queries either way.

**How the site uses batch elsewhere** (29 files under functions/ and workers/ call `.batch(`)
- functions/api/me/children/[id].ts:95-102: every write of the child profile delete is in one batch.
- functions/api/admin/tournaments/[id].ts:430-433: the creator's event delete is one batch led by `draftGuard` (338-343).
  - draftGuard is a SELECT that raises "bad JSON path" when the draft has changed, which rolls the batch back. `isDraftChanged` (346-355) tells that error apart from others.
  - The admin's path at 406-408 is "One statement at a time, in today's order, as before."
- functions/utils/clubs/save.ts:176-199: the club save writes its activity row inside the save's own batch.
- functions/api/admin/board-seats.ts:191-201: seat changes are batched so a seat never has two live holders.
- functions/utils/mail/lists.ts:261: a newsletter send is one batch, each statement guarded on the first.

## 5. Other paths that remove a person's rows

- **A member deleting their own account:** does not exist. functions/api/me/ has only children.ts, children/[id].ts, media-manager.ts, payout-request.ts and tournament-creation.ts, and there is no wrapper in src/. The brief asks for none.
- **A merge of two accounts:** does not exist in functions/, src/, domain/, scripts/ or workers/.
  - scripts/apply-memberships.mjs only links a guardian and changes emails (1149, 1199), and deletes nothing.
  - It does write activity rows naming each member as the target (116, 960-990).
- **Child profile delete, functions/api/me/children/[id].ts:65-112:**
  - It refuses with 409 for a child who has an entry or payment (75-84), then runs one batch (95-102).
  - Nothing runs alone before that batch, so a failure loses nothing.
  - It can still answer 500 on the same references, mainly the rating history of a child with a US Chess ID, or an activity row naming the child.
- **Club delete, functions/api/admin/clubs/[id].ts:415-451: same shape.**
  - Four lone writes: 425 (members.club_id set NULL), 427 (tournaments.club_id set NULL), 428 (club_officers deleted), 429 (club_news deleted).
  - Then a batch (437-443) that fails for a club owning a mail list (`mail_lists.club_id`, 0060:57, no action).
  - The club stays, its officers and news are gone, and its members and events are unlinked. REDESIGN_STATUS.md:4803 records the failure.
- **Admin's event delete, functions/api/admin/tournaments/[id].ts:406-408:** six deletes one at a time, entries first (313-320).
  - Every reference to tournaments is CASCADE, SET NULL or deleted earlier (0003:91, 0005:16 and 33, 0019:66, 0049:16, 0052:27 and 52).
  - So nothing I found fails its last statement; only a request cut part way would leave it half done.
- **Scheduled jobs:** none removes a person's account rows, and none has this shape.
  - workers/daily-emails (crons "0 12 * * *" and "*/5 * * * *", wrangler.toml:19) deletes only:
    - a reminder claim it gives back (src/index.ts:258);
    - pending recipient rows the gate refused (functions/utils/admin/campaigns.ts:605);
    - a monthly check mark it gives back (functions/utils/clubs/monthlyCheck.ts:181).
  - Membership expiry only updates rows (functions/utils/membership/membershipExpiry.ts:40).
  - workers/clearinghouse-sync ("0 6 * * *") deletes stale outside listings (index.ts:121-125).
- **cleanup-tournaments.sql** at the repository root deletes every event, entry, game, reminder and event payment. Nothing in the repository runs it.

**What I could not check:**
- whether pull request 102 is open or closed;
- Cloudflare's current D1 limits;
- how many live members hold each reference.

Each of these needs an outside request or a remote query, which this task rules out.

## References that can make the last batch fail today (main, ccf65c3)

1. **`admin_audit_log.actor_id` (0029:19).** Any member who did something that is logged:
   - an admin's or observer's work;
   - a rep's or director's event, pairing, announcement, director, officer, waitlist or club page save (functions/utils/clubs/save.ts:176-199);
   - a seat holder's ticket reply or delete (functions/api/board/tickets/[id].ts:181, 247);
   - any plain member who withdrew from an event online, logged as the actor (functions/api/registrations/[id].ts:117, 146-151, 312). This includes a parent withdrawing a child.
2. **`admin_audit_log.target_member_id` (0029:22).** A member who was:
   - given a new role, club, name or membership (members/[id]/role.ts:49, club.ts:55, name.ts:61, membership.ts:75);
   - impersonated (impersonate/[memberId].ts:69);
   - seated or unseated (board-seats.ts:137, 203);
   - made or removed as a director (directors.ts:117, 146) or officer (officers.ts:87, officers/[officerId].ts:38);
   - offered a waitlist place (waitlist.ts:98);
   - withdrawn, reinstated or repriced (registrations/[id].ts:148, 192);
   - touched by scripts/apply-memberships.mjs.
3. **`uscf_rating_history.member_id` (0034:20).** Any member with a US Chess ID, after one nightly run. workers/daily-emails/src/index.ts:444-447 and 458 call snapshotMemberRatings, which reads every member with an ID (functions/utils/membership/ratingSnapshots.ts:67-68) and inserts a reading (152).
4. **`tournament_games.white_member_id` and `black_member_id` (0019:70-71).** A member who played a game paired on the site.
5. **`tournaments.created_by` (0003:46).** A member who created an event (functions/api/admin/tournaments.ts:150).
6. **`email_campaigns.created_by` (0021:19).** A member who sent a Group email (functions/api/admin/campaigns.ts:124) or a newsletter (functions/utils/mail/lists.ts:264).
7. **`scan_usage.member_id` (0035:14).** Any signed-in member who scanned a scoresheet (functions/api/scan/index.ts:36, 59).
8. **`lca_posts.created_by` and `updated_by` (0037:27-28).** An admin who wrote or edited a news post (functions/api/admin/posts.ts:36).
9. **`board_seat_assignments.appointed_by` (0025:86).** An admin who gave someone a board seat (functions/api/admin/board-seats.ts:193-196).

Not live blockers:
- `support_messages.logged_by` (0026:21) is removed by line 41.
- On the clubs branch, `tournaments.approved_by` is cleared, but the approver is still blocked by item 1.
- On the mail page branch, the newsletter writers are SET NULL, but whoever presses send is still blocked by items 1 and 6.