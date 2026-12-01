On main (ccf65c3), the member delete removes ten kinds of a member's rows one statement at a time and only then tries to delete the member. 11 of the 29 columns that point at a member are never cleared. One of them is the US Chess rating history that the nightly run writes for every rated member. So for nearly anyone with history the last batch is refused: the admin gets a server error, the member stays, and those rows are gone. The brief's only ruling (Q8, still "assumed, to confirm") is to refuse with a plain message and anonymise nothing. Pull request 102 built that on Sun, Oct 4, 2026 and it never merged. I recommend design A. Design B is worth keeping as a separate, later change.

Roots (absolute):
- MAIN = <scratchpad>/main-wt (main at ccf65c3)
- DOCS = <scratchpad>/docs-wt (docs branch at 0116d40). Its docs/redesign/REDESIGN_SPEC.md is byte for byte MAIN's copy (checked with cmp), so the brief's line numbers hold for both.
- Read with git show from MAIN, none of them on main: origin/redesign/ws09-clubs-v 5d96486 (checkpoint V, pull request 134); origin/audit/integrity-and-tests 6444da9 (pull request 102); origin/redesign/ws16-page a18be7e (the newsletter's own page).
- Nothing was changed. No build, test, browser or outside request was run.

## 0. The fault, as the code has it

MAIN/functions/api/admin/members/[id].ts
- Lines 23 to 24: `requireAdmin`. Lines 26 to 30: reads the member, or answers 404.
- Lines 35 to 44: ten deletes, each run alone: registrations, payments, club_officers, tournament_directors, tournament_reminders, tournament_attendee_reminders, support_messages by sender_id, support_tickets, board_seat_assignments, email_campaign_recipients.
- Line 47 sets the children's guardian_id to NULL, and line 55 sets automation_runs.seen_by to NULL. Each runs alone.
- Lines 67 to 75: the one batch. It holds four name clears, the member's own rep requests, and `DELETE FROM members`.
- Lines 76 to 80: `if (!isMissingTableOrColumn(err)) throw err`. A refused batch therefore throws (a 500) after everything above it has already run.
- Lines 87 to 92: the newsletter rows and the empty mail contact, reached only after the member is gone. Lines 97 to 99: the sign-in is removed last, and the answer is `{ success: true, authDeleted }`.
- Line 32 says "Every table that references this member". That is not true of the schema.

Every column that points at a member, in MAIN/functions/db/schema.ts (which test/unit/schema-drift.test.ts holds to the migrations):

| Column (schema.ts line) | On delete | What main's delete does |
|---|---|---|
| registrations.member_id (222) | none | deleted alone (35) |
| payments.member_id (405) | none | deleted alone (36) |
| club_officers.member_id (248) | none | deleted alone (37) |
| tournament_directors.member_id (270) | cascade | deleted alone (38) |
| tournament_reminders.member_id (280) | cascade | deleted alone (39) |
| tournament_attendee_reminders.member_id (296) | cascade | deleted alone (40) |
| support_messages.logged_by (345); sender_id has no key | none | every message they sent is deleted alone (41), including a board member's replies and notes on other people's tickets |
| support_tickets.member_id (316) | SET NULL | deleted alone (42), and their threads go with them by cascade (339) |
| board_seat_assignments.member_id (473) | cascade | deleted alone (43) |
| email_campaign_recipients.member_id (567) | none | deleted alone (44), sent rows too |
| members.guardian_id (600, 609 to 613) | none | set to NULL alone (47) |
| automation_runs.seen_by (795) | none | set to NULL alone (55) |
| clubs.told_by, clubs.confirmed_by (91, 95) | none | set to NULL in the batch (69, 70) |
| club_reports.resolved_by (756) | none | set to NULL in the batch (71) |
| club_rep_requests.decided_by (773) | none | set to NULL in the batch (72) |
| club_rep_requests.member_id (767) | none | deleted in the batch (73) |
| club_check_marks.member_id (808) | cascade | goes with the member |
| tournaments.created_by (116) | none | **never handled: refuses the batch** |
| tournament_games.white_member_id, black_member_id (424, 425) | none | **never handled** |
| email_campaigns.created_by (442) | none | **never handled** |
| board_seat_assignments.appointed_by (476) | none | **never handled** |
| admin_audit_log.actor_id (486, NOT NULL) | none | **never handled** |
| admin_audit_log.target_member_id (489) | none | **never handled** |
| uscf_rating_history.member_id (520, NOT NULL) | none | **never handled** |
| scan_usage.member_id (535, NOT NULL) | none | **never handled** |
| lca_posts.created_by, updated_by (555, 556) | none | **never handled** |

Checkpoint V adds a thirtieth column, tournaments.approved_by (V's migrations/0070_club_event_approval.sql line 36), and clears it inside the batch.

Who is held today, so their batch is refused after the loss:
- Anyone who played a game.
- Every rated member with a US Chess ID the nightly run has reached. MAIN/functions/utils/membership/ratingSnapshots.ts:65 to 73 reads every member with an ID, and line 121 writes a first reading whenever none is stored. It runs daily (workers/daily-emails/src/index.ts:443 to 446 and 458).
- Anyone who created an event (tournaments.ts:180 writes `tournament_create` as well).
- Anyone who saved a club page (clubs/save.ts:176 to 182, `club_edit`).
- Anyone who sent Group email (admin/campaigns.ts:124) or a newsletter (utils/mail/lists.ts:264).
- Anyone who wrote a news post (admin/posts.ts:36) or filled a board seat (board-seats.ts:194).
- A player who withdrew online. They are both actor and target: registrations/[id].ts:117 and 146 to 151, written at 312.
- Anyone an admin changed or named: role.ts:49, membership.ts:75, name.ts:61, club.ts:55, directors.ts:117 and 146, officers.ts:87, board-seats.ts:137 and 203, waitlist.ts:98, impersonate/[memberId].ts:69.
- Anyone who used the scanner.

What the loss breaks:
- A game counts in standings only while its White player has an entry (MAIN/functions/utils/events/tournament-manage.ts:57). Removing a player's entries drops every game they had White, with their opponent's result and any prize read from those standings.
- The US Chess report lists its players from entries (MAIN/functions/api/admin/tournaments/[id]/rating-report.ts:57 to 60), and the directors' US Chess IDs from director rows (197 to 201).

Already on record:
- V's REDESIGN_STATUS.md line 5334: "the LCA admin gets an error, a 500, the member stays, and the rows removed earlier are gone".
- V's test/integration/member-delete-approver.test.ts lines 127 to 141 holds this as "a known fault", and line 129 says the case changes when the delete is mended.
- MAIN test/integration/member-delete-club-refs.test.ts lines 106 to 118 expects the throw.
- DOCS/docs/redesign/HANDOFF.md line 7: "until then no such member should be deleted from Admin".
- Rows a past failed delete removed come back only through D1 Time Travel, which is 7 days on the Free plan, and "A restore replaces the whole database" (MAIN/migrations/README.md lines 126 to 128).

## 1. What a delete is for, and what must survive it

**Purpose**
- The brief has no sentence on what an admin's member delete is for, and no process for a person asking to be removed.
- MAIN/src/pages/AdminPage.tsx line 374: "Delete member "${m.full_name}"? This will remove all their data. This cannot be undone."
- Commit 9c97175 (Fri, Sep 4, 2026): "Make deleting a member actually delete them". It also says: "Delete reset the member rather than removing them, and left an orphaned login behind every time."
- MAIN/REDESIGN_STATUS.md line 5630 calls it "a person whose account an LCA admin deletes at their request".
- Brief REDESIGN_SPEC.md line 3435 (Q8): "Member delete is refused with a plain message for a member with games, as PR 102's change does, and nothing is anonymised (assumed, to confirm)."
- DOCS/docs/redesign/uschess-fix-brief.md line 50: "Deleting a member who has played games removes their registrations, then fails because games still refer to the member. The opponent is left with a loss and no opponent number. Make the delete all-or-nothing ... This is its own PR and needs the choice between refusing and anonymising." Line 62 puts the same question up for decision.
- DOCS/docs/redesign/brief-1.4-notes.md line 85 lists it under "Open questions" (line 76). HANDOFF.md lines 346 and 350 say the same, and line 76 says pull request 102 "cannot merge".
- **The brief and the code disagree.** Q8 says the delete refuses "as PR 102's change does". Main has none of pull request 102. Its commits b84ba7d and 6444da9 (Sun, Oct 4, 2026) are only on origin/audit/integrity-and-tests and pull/102, and the history of [id].ts on main never contains them.

**Payments and receipts (money records, Stripe)**
- Brief line 3328 (D14): "One receipt system for every payment".
- Brief line 1290: "Receipts can be re-sent from My LCA ("Send me this receipt again") and from the admin's payment row", and the receipt carries "the Stripe reference".
- Brief line 1440, on a child: "DELETE only by the sole active guardian, and only with no registrations or payments."
- MAIN/functions/api/admin/tournaments/[id]/walk-ins.ts lines 107 to 108: "Cash/check payment recorded for reconciliation".
- MAIN/functions/api/registrations/[id].ts lines 170 to 173: "marking a card payment "refunded" here moves no money in Stripe, and marking it "pending" would hide that it was paid."
- No sentence anywhere says payments must outlive an admin's member delete. Main deletes them (line 36), and pull request 102's batch deleted them too (its line 60).

**Registrations and results of events already played**
- Brief line 1313: "Registrations, payments, pairings, rating at entry, results, reminders and the card QR all point at that id, so nothing moves when a login is added or a guardian changes."
- Brief line 1836: "every report stays on the record with names and times, under the TD's entry, with an optional note, and nothing is deleted."
- Brief line 3317 (D3): "Results, standings, winners and recaps congratulate kids by name."
- MAIN/functions/api/admin/tournaments/[id]/manage.ts line 60: "Withdrawn players are included: their played results stand."
- MAIN/functions/api/me/children/[id].ts lines 73 to 74: "A child who has played keeps their record: games, standings and rating reports point at this row. Only a profile that was never used can go."

**US Chess rating reports**
- The same comment at children/[id].ts line 73 covers rating reports.
- rating-report.ts lines 57 to 60 and 197 to 201 (above).
- The rating history is the member's own curve: MAIN/migrations/0034_uscf_rating_history.sql lines 9 to 11, "every day this does not run is a point that cannot be recovered afterwards". Nothing but the member's own chart reads it.

**Audit log**
- MAIN/migrations/0029_admin_audit_log.sql lines 11 to 15: "actor_email and target_label are deliberately denormalised copies taken at the time of the action. An audit trail that reads "someone changed someone's role" after the member rows have since been edited or deleted is not an audit trail".
- MAIN/functions/utils/admin/audit.ts line 46: "Board seats: logged so the officer history can always be rebuilt."
- MAIN/migrations/0047_repair_cascade_losses.sql lines 5 to 28 rebuilt lost director rows from the log.
- The log's action list (audit.ts lines 11 to 61) has no member delete, so a delete leaves no line.

**Club and board history**
- MAIN/migrations/0025_board_seats.sql lines 78 to 79: "Never deleted. Ending a term is UPDATE ... SET ended_at = datetime('now'), which leaves a permanent officer history behind." **The code disagrees:** [id].ts line 43 deletes those rows, and schema.ts line 473 cascades them.
- [id].ts lines 60 to 64: "the club pages' last save and last check keep their dates and lose the name, a report or a rep request this member decided keeps its outcome, and the member's own rep requests go".
- schema.ts lines 90 and 94, "No delete action: the member delete sets it to NULL first", and lines 714 to 718 say the same.
- REDESIGN_STATUS.md line 3838 says it again.
- MAIN/src/pages/YourClubPage.tsx lines 96 to 97: "A saver whose account is later deleted loses told_by but keeps last_confirmed_at".
- 0068_automation_runs.sql lines 19 to 22: the member delete "sets it to NULL on that member's rows and keeps the rows."

**Emails already sent**
- [id].ts lines 32 to 34 aim only at "an in-flight campaign's recipient list", but line 44 deletes sent Group email rows as well.
- Newsletter rows carry no member (utils/mail/lists.ts lines 278 to 279, `member_id` NULL), so sent newsletter rows stay. Only the untried rows of a sending newsletter go (lists.ts lines 342 to 349; [id].ts lines 82 to 86).
- I found no brief sentence on keeping sent mail rows.

**Do-not-send list and contacts**
- DOCS/docs/redesign/ws16-brief-section.md line 150 (D34): opt-outs are kept "In the site's own database, per list ... so they survive any change of sender."
- MAIN/functions/utils/mail/lists.ts lines 374 to 379: "A contact that holds any of them stays: a choice and a stop-all are the person's own word, and a report's mark must outlive the account."
- REDESIGN_STATUS.md lines 5431 and 5487 say the same.
- The delete never touches mail_do_not_send. That table is keyed by address (schema.ts lines 701 to 711) and written only by bounces (utils/mail/sesEvents.ts line 147). So a person who unsubscribed stays unsubscribed today.

**The newsletter's letters they wrote**
- On main, a newsletter is an email_campaigns row whose created_by has no delete action, so its sender is held.
- On origin/redesign/ws16-page (not on main), migrations/0061_newsletter_issues.sql lines 29 to 31 use ON DELETE SET NULL. Its schema comment: "A member's id is held by the three _by columns alone, each emptied when that account is deleted, so the name shown is read from members at each read and never copied here."
- That branch's functions/utils/mail/issues.ts line 21: "No row is deleted."

**Households and guardians**
- Today a household is only members.guardian_id. No member_guardians table exists in code.
- MAIN/functions/api/me/children.ts lines 82 to 83: "The child's email is the parent's".
- [id].ts lines 45 to 46: children "simply stop having a parent attached; an admin can reattach them." **The code disagrees:** no admin page or endpoint sets guardian_id. Only scripts/apply-memberships.mjs line 1196 does.
- Brief line 1263: each child is a members row, "kept for life". Its links "are never deleted".
- Brief line 1314: "A guardian can remove the login while she is under 18, and her history stays."
- Brief line 1315: "The last active guardian of a child with no login cannot leave."
- Brief line 1328: "if the owner closes their login, the longest-standing guardian becomes owner."
- Brief line 2785: "they keep all their history."

## 2. Who may delete, what the page asks and says, softer ways

**Who may delete**
- MAIN/functions/utils/auth.ts lines 133 to 151: `requireAdmin` admits only lca_admin, "with a second factor verified for this session". Lines 157 to 169 give the refusal: "Two-factor authentication is required for admin access. Set it up in your account security settings."
- auth.ts lines 197 to 198: observers and officers "cannot change roles, delete accounts".
- Brief line 2800: "Deletes, roles, memberships, refunds and group email stay with LCA admins."
- The tests hold this: test/integration/edges.test.ts lines 306 to 319 (auditor 403), 352 to 369 (director 403) and 371 to 376 (second factor), plus media-manager.test.ts line 386 and observer.test.ts line 63.
- Nothing refuses deleting yourself or another LCA admin ([id].ts lines 20 to 30 read no role). By contrast, Log in as is disabled for admins (MembersTable.tsx line 323).

**What the page asks**
- MembersTable.tsx line 107 (`canEdit`) and lines 329 to 335: a trash button titled "Delete member".
- AdminPage.tsx lines 373 to 376 show the sentence above. ConfirmDialog.tsx lines 16 to 17 give Cancel and Delete.

**What the page says after**
- On success the row leaves the list and nothing is said (AdminPage.tsx line 375). `authDeleted` is never read, because src/areas/membership/api.ts lines 281 to 287 returns `Promise<void>`.
- On failure, AdminPage.tsx line 370 shows the error.
- A thrown handler's 500 has a body that is not JSON. src/lib/http.ts lines 49 to 53 then most likely shows "Request failed (500)". This was not seen in a browser.

**Softer ways that exist today**
- Membership set to expired or none: admin/members/[id]/membership.ts lines 20 to 22.
- Role set to Member (role.ts), club cleared (club.ts), or a rename (name.ts lines 58 to 62). A rename logs the old name and the email, which adds a row that blocks a later delete.
- Ending a seat (board-seats.ts lines 131 and 148), and removing a director or an officer.
- The person's own stop-all: mail/preferences/[token].ts line 167.
- There is no deactivate, no ban of the sign-in, and no anonymize anywhere in functions, src, domain or workers. An admin adding an address to do-not-send by hand is "part two" (schema.ts line 705) and is not built.

## 3. How the site treats a person who is gone

**A name kept as text beside an id**
- admin_audit_log.actor_email and target_label (schema.ts lines 487 and 490). The audit page reads them as written (AuditLogPanel.tsx lines 284 and 288).
- support_tickets.name and email, beside a member_id that is ON DELETE SET NULL (0005 lines 57 to 60; schema.ts lines 316 to 318).
- email_campaign_recipients.email (568) and tournament_reminders.email (282).
- No column like created_by_name exists.

**Names read live, with a fallback**
- Ticket notes: "Logged by {m.logged_by_name ?? 'a board member'}" (BoardInboxPage.tsx line 376; board/tickets/[id].ts lines 83 to 85).
- Seat history: `h.member_name ?? 'Unknown'` (BoardSeatsPanel.tsx line 244; board-seats.ts lines 64 to 75).
- Games: a LEFT JOIN (manage.ts lines 53 to 54). The results page shows the raw id (ResultsEntry.tsx lines 155 to 156), and the print page shows blank (TournamentPrintPage.tsx lines 83 to 84).
- A withdrawal's label falls back to 'Player' (registrations/[id].ts line 121).

**SET NULL**
- In the database: support_tickets.member_id, and on the newsletter page branch the three _by columns.
- In the delete's code: lines 47, 55 and 69 to 72, and approved_by on V.

**Words for someone who is gone**
- "The account this link was sent to is no longer on the site." (functions/api/clubs/confirm/[token].ts lines 56 to 57).
- No "former member" words exist on main.

## 4. Privacy asks in the brief

**A member asking to be removed**
- The brief has nothing on this. The only Privacy setting is "Show me on Who's coming lists" (line 2781), and there is no self-service delete.
- Rule 0.1.3 (line 166) is "Collect only what's needed." The record cites it to remove an empty mail contact (line 5431).

**A child's record at a parent's ask**
- Brief line 1440 (above): a child is deleted only by the sole active guardian, and only with no entries or payments.
- Brief line 1319: "LCA stores no birthdate, grade or age, and no child email unless the child takes a login at 13 or older."
- Today, children/[id].ts lines 75 to 84 refuse with "${child.full_name} has tournament history, so their profile can't be removed. Contact us if you need it changed." It deletes an unused child in one batch (lines 94 to 102).
- So what can be erased is a never-used profile. Anything with an entry or a payment is kept. Nothing in the brief erases a played child's name.

**Side finding**
- That child delete's batch does not clear uscf_rating_history or scan_usage. A child with a rating on file therefore gets a server error, with nothing changed.

## 5. Two designs

### Design A: check first, refuse in plain words, otherwise one all-or-nothing batch

**What a person meets**
- Before, the confirm asks: "Delete Pat Example's account? This removes their sign-in, their reminders and their US Chess rating history on this site. If they have played, paid, held a board seat, or done anything the activity log records, the account is kept, nothing is changed, and you are told why." The buttons stay Cancel and Delete.
- A refusal (409) shows in the error note. AdminPage.tsx line 370 already shows the server's `error`.
  - "Pat Example's account was not deleted. Nothing was changed. It is kept because:"
    - "they played 14 games in 3 events, and results, standings and US Chess rating reports are built from those games;"
    - "they have 2 payments on record, which LCA's books and Stripe both keep;"
    - "they have 5 entries in events;"
    - "the activity log records 6 things they did, such as changes made as an admin, a director or a club rep, or withdrawing from an event online;"
    - "they held a board seat: Treasurer, from Sat, Jan 4, 2025 to Wed, Dec 31, 2025;"
    - "they are named director of 2 events;"
    - "they are the guardian of 2 children's profiles, which use their email address."
  - Then one closing line: "To take away their access, change their role to Member instead." or "Their role is already Member, so the account can be left in place." Both are from pull request 102's 6444da9.
- For a reference nobody listed: "Pat Example's account was not deleted, because other records still point at it. Nothing was changed."
- After success: "Pat Example's account was deleted." When `authDeleted` is false, it adds: "Their sign-in could not be removed, so they could sign in again and get a new, empty account. Remove the sign-in by hand in the sign-in service." This matters because functions/utils/admin/members.ts lines 14 to 39 recreates a member row at the next sign-in.

**How each reference is treated**
- **Holds** (refuse), subject to the choices:
  - tournament_games, both colours.
  - payments.
  - registrations: all of them, or only in events that have started.
  - admin_audit_log.actor_id. It cannot be cleared, since schema.ts line 486 is NOT NULL.
  - board_seat_assignments.member_id.
  - tournament_directors.
  - children whose guardian_id is this member.
- **Name dropped, row kept** (in the batch):
  - admin_audit_log.target_member_id. target_label keeps the words, as pull request 102 did.
  - tournaments.created_by, and approved_by on V.
  - email_campaigns.created_by.
  - lca_posts.created_by and updated_by.
  - board_seat_assignments.appointed_by.
  - support_messages.logged_by and sender_id.
  - The four club clears, and automation_runs.seen_by.
  - support_tickets.member_id: keep the ticket, or delete it as today (a decision).
- **Goes with the member:**
  - uscf_rating_history, scan_usage, tournament_reminders, attendee reminder marks, club_check_marks, their rep requests, club_officers.
  - Campaign rows not yet sent. Sent rows are the call.
  - The empty contact and the untried newsletter row, as today.
- **Untouched:** mail_do_not_send, contacts holding a choice, a stop-all or a mark, and contact_messages.

**Cost**
- [id].ts is rewritten:
  - The holds are read in one batch of counts.
  - The batch opens with a guard statement that fails it if a hold appeared since the read. This is the pattern of `draftGuard`, MAIN/functions/api/admin/tournaments/[id].ts lines 322 to 343 and 426 to 436, and it is needed because seat terms and director rows cascade rather than refuse.
  - The lag probes for 0066, 0068 and V's 0070 are read before the batch, as V does with `SELECT approved_by FROM tournaments LIMIT 0`.
  - A FOREIGN KEY failure becomes the unknown-reference refusal.
- A small helper builds the words, with weekday dates.
- AdminPage.tsx lines 373 to 376 change, and api.ts lines 281 to 287 change to return the answer.
- Optional: a `member_delete` action in audit.ts and its label on the audit page, and the endpoint's contract, which is still on test/unit/contracts-pending.ts line 48.
- No migration and no new page. Roughly 150 to 250 lines.
- It can only be built after V merges, because V changes the same file. Pull request 102's two commits are a tested starting point.

**Tests that would hold A**
- A new test/integration/member-delete.test.ts. Pull request 102 has a six-case start. It should cover:
  - Each hold alone answers 409 with its words and every table unchanged. That includes games as White and as Black, a payment, an entry, an actor row from each path (a withdrawal online among them), a seat term, a director and a guardian.
  - Several holds together, listed in a fixed order.
  - The role line and the already-Member line.
  - A member named only by references that can be cleared: deleted, every row kept with its link NULL and its dates kept.
  - What goes with the member.
  - A test-only table, like pull request 102's `later_feature`, answering "Nothing was changed".
  - A hold that lands between the read and the batch, stopped by the guard.
  - A replay answering 404.
  - `{"success":true,"authDeleted":false}` kept byte for byte (member-delete-contact.test.ts lines 68 to 79).
- A new unit test that reads every foreign key to members(id) from a database built from all migrations. The helpers are in test/unit/helpers/sqlite.ts, and migration-0066-club-pages.test.ts line 216 reads keys the same way. It fails until each key is named in the delete's list with its treatment. This test's absence is what let 11 columns go unhandled.
- Updates to existing tests:
  - edges.test.ts lines 913 to 950, which flips if seat terms hold.
  - member-delete-club-refs.test.ts lines 106 to 118.
  - V's member-delete-approver.test.ts lines 89 to 141.
  - The record tests that pin the old shape: redesign-status-ws09-step13.test.ts lines 230 to 233 and 409 (they require the seen_by clear as its own `.run()` before the batch), redesign-status-ws09-step4.test.ts lines 239 to 241, redesign-status-ws09-u-review.test.ts line 269, and migration-0066-club-pages.test.ts lines 78 to 84.
  - The two lag tests.
- A page test: a 409 shows the words and keeps the row, a success removes the row and says so, and `authDeleted` false shows the sign-in line.

### Design B: delete anyway, blank the name where history must keep a row

**What a person meets**
- Before, the confirm asks: "Remove Pat Example from the site? Their name, email address, photo and sign-in are removed. Their games, entries and payments stay on record under "Former member", so past standings, US Chess reports and LCA's books still add up. Their email choices stay, so they are not sent optional email again. This cannot be undone." The buttons are Cancel and Remove.
- After: "Pat Example was removed. Past results now show "Former member"."
- If the sign-in cannot be removed first: "Pat Example was not removed, because their sign-in could not be removed. Nothing was changed. Try again later."
- Everyone else sees "Former member" in standings, pairings and seat history.

**How each reference is treated**
- The members row stays under the same id, so no reference ever refuses. Every row and link stays: games, entries, payments, log lines as actor and as target, seat terms, director rows and authorship.
- The row is blanked: full_name becomes "Former member" and email becomes '' (the column is NOT NULL). The US Chess ID is the call. The rating fields, photo, club and membership are cleared, and the role is set to member.
- Only what is theirs alone is deleted: rating history, scans, reminders, rep requests, officer rows, unsent campaign rows and the empty contact.
- The mail tables are untouched.

**Cost**
- A migration for `members.removed_at`. It is additive, which the README's rule 1 allows. Its number comes from the mail stream's 0061 to 0064, and 0061 is already used on the newsletter page branch.
- The sign-in path, utils/admin/members.ts lines 30 to 33, writes the email back into an existing row at every sign-in, so it must refuse a removed row.
- Every reader that lists or mails people must leave the row out: the directory, search, export, entrants lists, rosters, Group email and newsletter audiences, reminders, and Log in as. Today 48 server files hold 86 queries that read members. Readers that only show a name need nothing, because they would show "Former member".
- The US Chess report's ID check (uschess-fix-brief.md line 22) fails a blank ID.
- It reaches files that both streams hold. Several times A's size.

**Tests that would hold B**
- For a player with games: standings, tiebreaks, prizes and the report are the same as before apart from the name.
- Every reference row is kept.
- The removed row is missing from each list and from every send.
- A sign-in with a surviving sign-in account neither revives the row nor writes the email back.
- A second removal changes nothing.
- A unit test that every column of members is either blanked or listed as kept.
- The mail contact with a choice and the do-not-send row are kept.

## 6. Recommendation

Design A, built as its own small change after V merges. Reasons:
- It ends the loss for everyone, and it no longer blocks a member just for having a rating on file.
- It follows the brief's working assumption (Q8), the lead's recommendation in HANDOFF.md line 7, the child delete's rule (children/[id].ts lines 73 to 84) and brief line 1440.
- It keeps every record the code says must outlive an account: 0025, 0029 and lists.ts lines 374 to 379.
- It needs no migration.

B is the only way to honor a removal request from someone with history. It contradicts Q8's "nothing is anonymised", so it waits for a decision.

## 7. To decide

1. Q8: refuse (A) or anonymise (B). If A, whether B should follow for a person's own request.
2. What holds under A: games, payments, entries (any, or only in events that have started), activity-log rows as actor, board seat terms, director rows, being a guardian.
3. Log lines about the member: keep the name and email as written then (target_label, for example role.ts line 50) and drop only the link, as pull request 102 did.
4. Their own support tickets: delete them as today, or keep them with the link cleared, as the schema's SET NULL intends.
5. Group email rows already sent: delete them or keep them.
6. A parent's children: refuse the delete, or unlink them as today. There is no tool to relink them, and they keep the parent's address.
7. Whether the delete writes its own activity-log line, and what that line names.
8. The words above. Under B, also "Former member", and whether to keep the US Chess ID.
9. Shipping without a switch. Brief line 187 puts a changed server answer that a visitor sees behind a constant. These words are seen only by LCA admins, and uschess-fix-brief.md line 12 let a live fix ship without one.
10. Until the fix ships, no member with history should be deleted from Admin.

## 8. Not found or not checked

- No brief sentence on what the delete is for, or on handling a request to be removed.
- No created_by_name column, no "former member" words, no anonymize or deactivate, no relink tool, no member_guardians table and no audit action for a delete exist on main.
- I could not count live rows, since no request went to the live database.
- I could not see the live 500 body, since no browser was run.
- I did not ask GitHub about pull request 102. Only the local refs were read.
- The record has a sentence that the code does not bear out. REDESIGN_STATUS.md line 4473 says a member whose delete fails "has lost only the mark of who saw a run". Lines 35 to 44 also removed their entries, payments and the rest.

## Files (absolute)

<scratchpad>/main-wt/functions/api/admin/members/[id].ts
<scratchpad>/main-wt/functions/db/schema.ts
<scratchpad>/main-wt/functions/utils/auth.ts
<scratchpad>/main-wt/functions/utils/admin/audit.ts
<scratchpad>/main-wt/functions/utils/admin/members.ts
<scratchpad>/main-wt/functions/utils/mail/lists.ts
<scratchpad>/main-wt/functions/utils/membership/ratingSnapshots.ts
<scratchpad>/main-wt/functions/utils/events/tournament-manage.ts
<scratchpad>/main-wt/functions/api/me/children/[id].ts
<scratchpad>/main-wt/functions/api/me/children.ts
<scratchpad>/main-wt/functions/api/admin/tournaments/[id].ts
<scratchpad>/main-wt/functions/api/admin/tournaments/[id]/rating-report.ts
<scratchpad>/main-wt/functions/api/registrations/[id].ts
<scratchpad>/main-wt/src/pages/AdminPage.tsx
<scratchpad>/main-wt/src/areas/admin/components/MembersTable.tsx
<scratchpad>/main-wt/src/areas/admin/components/ConfirmDialog.tsx
<scratchpad>/main-wt/src/areas/membership/api.ts
<scratchpad>/main-wt/src/lib/http.ts
<scratchpad>/main-wt/migrations/0025_board_seats.sql
<scratchpad>/main-wt/migrations/0029_admin_audit_log.sql
<scratchpad>/main-wt/migrations/README.md
<scratchpad>/main-wt/REDESIGN_STATUS.md
<scratchpad>/main-wt/test/integration/member-delete-club-refs.test.ts
<scratchpad>/main-wt/test/integration/member-delete-contact.test.ts
<scratchpad>/main-wt/test/integration/edges.test.ts
<scratchpad>/docs-wt/docs/redesign/REDESIGN_SPEC.md
<scratchpad>/docs-wt/docs/redesign/uschess-fix-brief.md
<scratchpad>/docs-wt/docs/redesign/HANDOFF.md
<scratchpad>/docs-wt/docs/redesign/HANDOFF-ws09.md
<scratchpad>/docs-wt/docs/redesign/ws16-brief-section.md