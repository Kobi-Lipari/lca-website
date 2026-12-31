// functions/utils/admin/audit.ts
import type { MemberRow } from '../../types'
import { auditId } from './auditId'

/**
 * Privileged actions worth being able to reconstruct afterwards.
 *
 * Deliberately a closed union rather than free-form strings: the admin log
 * view filters on these, and a typo'd action name would silently create a
 * category nobody is looking at.
 */
export type AdminAction =
  | 'role_change'
  | 'membership_override'
  // Membership time taken back because the payment that bought it was refunded in full (functions/utils/membership/membershipTerms.ts),
  // in the name "the site", with no actor: the membership before and after, and which it was, a refund or a lost dispute.
  | 'membership_refunded'
  | 'club_change'
  | 'name_change'
  | 'names_split'
  // A member whose name differs from the one US Chess has for their ID, found fine by an LCA admin (functions/api/admin/members/uscf-names.ts):
  // the member and the ID, never the other name.
  | 'uscf_name_fine'
  | 'impersonation_start'
  | 'impersonation_end'
  | 'ticket_delete'
  // What club reps and directors do (admins too, when they do it).
  | 'tournament_create'
  | 'tournament_publish'
  | 'tournament_unpublish'
  | 'tournament_delete'
  | 'round_delete'
  | 'round_publish'
  | 'round_unpublish'
  | 'round_paired'
  | 'pairing_edit'
  | 'tournament_complete'
  | 'announcement_sent'
  // An event cancelled in one step, and a cancelled event restored (functions/api/admin/tournaments/[id]/cancel.ts):
  // the event, the email's counts and how many paid entries there were, never a name or an address.
  | 'event_cancelled'
  | 'event_restored'
  // One of LCA's senders declined a request to announce an event (S3 of the letter page plan): the event's name, the
  // request's id, the reason and whether the email to the person who asked went, never that person or an address.
  | 'announce_request_declined'
  // The email to everyone waiting for an event's registration to open, sent
  // when someone opens it: the event and the counts alone, never an address.
  | 'registration_open_emailed'
  | 'director_assign'
  | 'director_remove'
  | 'payment_change'
  | 'registration_withdraw'
  | 'registration_reinstate'
  | 'waitlist_offer'
  | 'club_edit'
  | 'officer_add'
  | 'officer_remove'
  | 'group_email_sent'
  // A newsletter stopped before it had all gone (WS16); the audit page gives
  // it a label with the newsletter's tab.
  | 'group_email_stopped'
  // A Group email campaign stopped before it had all gone, from its row in
  // Send history: the subject, the campaign's id and both counts.
  | 'group_email_send_stopped'
  // A press of "Send this month's check now" that sent (WS09): who pressed
  // it, the month in words and the counts, never an address or a link.
  | 'club_monthly_check_sent'
  // A keeper's answer to a visitor's suggestion for a club's listing (WS09
  // step 28): applied, answered or dismissed. It names the club, the row and
  // the action, never the visitor's words, an address or the keeper's reply.
  | 'club_suggestion_resolved'
  // A press of "Send overdue suggestions on" that tried to send (WS09 step 29):
  // who pressed it and the counts alone, never a club, the visitor's words or
  // an address.
  | 'club_report_clock_sent'
  // A scheduled job run by hand from Site health (jobRuns): who pressed it, the job and how it went, never a
  // person the job touched or an address.
  | 'job_run_by_hand'
  // Mark as handled on a row of Suggest a club or Start a club (WS09 step 30):
  // it names the row's id and kind alone, never the person, their address or
  // anyone's words.
  | 'club_request_handled'
  // Ask to be its named rep (WS09 step 31): a keeper named the member the
  // club's rep. It names the member as role_change does, with the club's id,
  // the request's id and the role and club before; never the member's note.
  | 'club_rep_named'
  // Ask to be its named rep (WS09 step 31): a keeper declined the request.
  // It names the club and the request's id, never the member, so it never
  // stands in the way of the member delete; nothing changed of the member.
  | 'club_rep_request_declined'
  // A representative's club event in the LCA admins' wait (WS09 step 18): sent
  // for review, approved and listed, or sent back with changes asked. Each
  // names the event and its id, never the note an LCA admin wrote.
  | 'tournament_submitted'
  | 'tournament_approved'
  | 'tournament_changes_asked'
  // A director or an LCA admin took a scanned game off their event's crosstable (WS15): the event, the game's id,
  // its round and board, never the moves or the photo.
  | 'scanned_game_unlinked'
  | 'ticket_reply'
  // Board seats: logged so the officer history can always be rebuilt.
  | 'seat_assign'
  | 'seat_end'
  | 'seat_regions'
  // A retired seat brought back, open and with no holder.
  | 'seat_reactivate'
  // A seat holder put up or removed their own picture for the Board page
  // (decision 19, functions/api/board/my-seats.ts). The member is both the
  // actor and the target; no seat, file name or picture is recorded.
  | 'board_photo_self_added'
  | 'board_photo_self_removed'
  // A short bio for the Board page set or taken down: by an LCA admin for a
  // seat holder (the member is the target) or a seat with no member linked
  // (the seat's id in detail), or by a seat holder for themselves (the
  // member is both). The bio's words are never recorded.
  | 'board_bio_set'
  | 'board_bio_removed'
  | 'board_bio_self_set'
  | 'board_bio_self_removed'
  // Member data leaving the site.
  | 'members_export'
  // The Money page's records downloaded (functions/api/admin/money.ts): the month and the count alone.
  | 'money_export'
  // Admin's "Add past members" (decision 103): one line per run, whose id
  // comes from the run's id and whose detail holds the run's counts summed by
  // the server (functions/utils/admin/pastMembers.ts). Never an address.
  | 'members_import'
  // Governance documents: bylaws, rules, amendments, minutes, treasurer's reports.
  | 'document_add'
  | 'document_edit'
  | 'document_remove'
  // Written only by scripts/apply-memberships.mjs: a member's email changed
  // on the sign-in account and the row, and an existing row linked to a
  // guardian. The audit page has no label or filter for them yet, so it
  // lists them under All actions by these names.
  | 'email_change'
  | 'guardian_link'
  // Sending the newsletter later (ws16-sending-next.md): a time given, a time
  // changed, and "Do not send it", each with the month and the day and time.
  // A send made by the schedule is group_email_sent in the scheduler's name.
  // The worker's hold, newsletter_held, is "not sent" in the scheduler's
  // name, with its reason, written in the hold's own batch
  // (functions/utils/mail/later.ts).
  | 'newsletter_scheduled'
  | 'newsletter_time_changed'
  | 'newsletter_unscheduled'
  | 'newsletter_held'
  // A letter to chosen people sent later (Group email, migration 0090): a
  // time given by POST /api/admin/campaigns, a time changed, and "Stop it",
  // each with the letter's schedule_id and the time in UTC (and, but for the
  // stop, as the Central day and time). A send made at its time is
  // group_email_sent in the scheduler's name, with by 'schedule'. The
  // worker's hold, group_email_held, is "not sent" in the scheduler's name,
  // or with no actor and the label "a deleted member" when that account is
  // gone, with its reason. The schedule, the change, the stop, the start and
  // the hold each write theirs
  // in their own batch, only when the write changed the row
  // (functions/utils/admin/campaignLater.ts).
  | 'group_email_scheduled'
  | 'group_email_time_changed'
  | 'group_email_unscheduled'
  | 'group_email_held'
  // A past newsletter taken off the newsletter page's "Your last newsletters"
  // for everyone (removeLastIssue in functions/utils/mail/issues.ts): its
  // list, ids and month, and removed 'deleted' for a letter never sent or
  // 'hidden' for a sent one, written in the remove's own batch.
  | 'newsletter_removed'
  // The admin's member delete (decision 95): the member's name, role, the
  // counts of each kind of row and each choice made (an event's new owner
  // or "deleted", a child's new guardian), never an email address. A
  // delete's line names the member only in target_label, as the account is
  // gone; "Turn off their account instead" names the member, who stays.
  | 'member_delete'
  | 'member_turn_off'
  // After either, when the sign-in account could not be removed: the member's
  // name and id (the sign-in's own id), and which step it followed, so the
  // sign-in can be found and removed by hand. Never an email address.
  | 'member_signin_left'
  // News posts and site banners (decision 107), written only while MAIL_TOOLS_ON is set, by
  // recordPostAction in ./postAudit.ts: a post or banner created, published (a post's status turned to
  // published, a banner turned on) or deleted, by an LCA admin or the holder of the Media manager seat. Each
  // names the title or the banner's words and the row's id.
  | 'post_create'
  | 'post_publish'
  | 'post_delete'
  | 'banner_create'
  | 'banner_publish'
  | 'banner_delete'
  // A post mirrored from the LCA Facebook page given a headline and a page of its own, taken off the site, or put
  // back (WS10, LCA admins only): the post's title and id; Facebook itself is never touched.
  | 'news_promote'
  | 'news_hide'
  | 'news_unhide'
  // An address taken off the Not delivered list (decision 107), so mail goes to it again, written only while
  // MAIL_TOOLS_ON is set by functions/utils/mail/notDelivered.ts: the address masked and why it had been stopped.
  | 'mail_address_cleared'
  // A read of the mail archive (mailArchive; functions/api/admin/mail-archive*), by an LCA admin, the president or the
  // treasurer: a page of the list, one message opened, and the original file downloaded. Each names the reader as the
  // actor and a message by its id; a list read names which filters were used and the page, never what was typed, and none
  // records an address, a subject or a word of a message.
  | 'mail_archive_list'
  | 'mail_archive_view'
  | 'mail_archive_download'
  // A forwarding address of the mail archive saved or removed (functions/api/admin/mail-archive/routes.ts), by an LCA admin or
  // the president, written in the same batch as the change: the address's name (the part before the @), how many people and
  // whether it was added or changed; never a person's email address.
  | 'mail_archive_route_set'
  | 'mail_archive_route_removed'
  // A message taken out of the mail archive (DELETE /api/admin/mail-archive/:id), by an LCA admin alone: the message's id, the reason
  // the admin wrote and who, written before anything is deleted. Never the message's address, subject, text or attachments.
  | 'mail_archive_removed'
  // An email set off by a person's action that finally did not go
  // (functions/utils/mail/kept.ts), in the name "the site", with no actor:
  // its kind, reason and tries, and the address with most of it hidden.
  // Never a full address or the subject.
  | 'email_not_sent'
  // An LCA admin marked a failed or partial automation run seen (WS08, adminHome): the job's key, and the run's id in the detail.
  | 'automation_seen'
  // A player's report of a game's result (WS07), and a director's confirm of a result: the event, the round and the
  // board in the detail, never the player's words or an address.
  | 'result_reported'
  | 'result_confirmed'
  // Self-serve admin: an external tournament added, changed or removed by hand; a "not the same event" answer given or undone; a member invited; a club created. Never an email address in the detail.
  | 'manual_event_add'
  | 'manual_event_edit'
  | 'manual_event_remove'
  | 'manual_event_approve'
  | 'member_invite_resend'
  | 'event_merge_split'
  | 'event_merge_restore'
  | 'member_invite'
  | 'club_create'
  // The annual meeting's join details saved, by an LCA admin, the president or the media manager (functions/api/admin/meeting.ts):
  // the names of the fields that changed, never their values.
  | 'meeting_details_set'
  // A change on Admin's Site settings page (siteSettings): the setting, its value before and after in words, and the reason.
  | 'site_setting_set'
  // Who else gets the morning Needs attention email (functions/api/admin/queue/recipients.ts): what was added and what was removed,
  // in words (a role, a seat, a member's name); never an address.
  | 'needs_attention_recipients_set'
  // The Grand Prix series list saved by an LCA admin (functions/api/admin/series.ts): how many series and events, never their names.
  | 'series_list_set'
  // A scanned member card checked a player in at the console (functions/api/admin/tournaments/[id]/checkin-card.ts): the event and the
  // member's id, written once for the check-in that happened and never for a repeat scan; never the token, a name or an address.
  | 'member_card_checkin'

export interface AuditEntry {
  action: AdminAction
  targetMemberId?: string | null
  /** Who the action was aimed at, as they were named at the time. */
  targetLabel?: string | null
  /** Anything needed to make sense of the entry later, e.g. { from, to }. */
  detail?: Record<string, unknown> | null
}

/** A new row's id, as recordAdminAction makes one, for a row written inside another statement's batch; in ./auditId.ts, which imports nothing. */
export { auditId }

/** Writes the line and throws when it cannot, for an action that must not happen unrecorded. */
export async function writeAdminAction(db: D1Database, actor: MemberRow, entry: AuditEntry): Promise<void> {
  await db
    .prepare(
      `INSERT INTO admin_audit_log
         (id, actor_id, actor_email, action, target_member_id, target_label, detail)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      auditId(),
      actor.id,
      actor.email,
      entry.action,
      entry.targetMemberId ?? null,
      entry.targetLabel ?? null,
      entry.detail ? JSON.stringify(entry.detail) : null,
    )
    .run()
}

/**
 * Writes one row to the admin audit log.
 *
 * Never throws. An audit write failing should not turn a successful role
 * change into a 500 the admin retries, which would risk applying the action
 * twice while still recording nothing. A failure is logged for the Worker
 * tail and swallowed; the gap is visible as a missing row rather than as a
 * broken feature.
 */
export async function recordAdminAction(
  db: D1Database,
  actor: MemberRow,
  entry: AuditEntry,
): Promise<void> {
  try {
    await writeAdminAction(db, actor, entry)
  } catch (err) {
    console.warn(
      `admin audit write failed (${entry.action}):`,
      err instanceof Error ? err.message : String(err),
    )
  }
}
