// functions/utils/mail/announceClose.ts
//
// The close of a representative's request that LCA announce an event (WS16
// part 3, change F, decision 96 (5)), and the one email that tells them it
// was sent. The statement runs inside the batch of each step that ends a
// send: the run's close (remainingAfterRun in ../admin/campaigns), the
// Newsletter page's stop (stopListCampaign in ./lists) and the sweep's
// write-off of a closed campaign's rows (sweepUnderRules in
// ../admin/campaigns). The email follows the batch, one try for each request
// the close counted, and never throws, so it can neither undo nor fail the
// close. A failure is logged as one plain line that names no address.
// The scheduled-jobs worker takes this file in (test/unit/mail-worker-closure.test.ts).
import { TOURNAMENTS_LIST_ID } from '../../../domain/mail/lists'
import { sendAtWords } from '../../../domain/mail/sendLater'
import type { CampaignEnv } from '../admin/campaigns'
import { announcementSentEmail, trySendEmail } from '../email'
import { resolveSiteUrl } from '../site'

/** The one log line of a request's email step that failed: plain words, no address, no id. */
export const REQUEST_EMAIL_FAILED_LOG = 'announce request: the sent email could not be made or sent; the close stands'

/**
 * The close of a request, one statement: the request the mark closed as sent takes its campaign's final count, once
 * (where its count is still empty), only once the campaign on LCA tournament email has left sending and holds no row
 * still pending, so a stop never counts rows still in flight. With `campaignId` null it closes every such request. It
 * answers, for the one email, the count, the time, the event, the requester's address and the event's name.
 */
export function requestCloseStatement(db: D1Database, campaignId: string | null): D1PreparedStatement {
  return db
    .prepare(
      `UPDATE announce_requests SET sent_count = (SELECT sent_count FROM email_campaigns WHERE id = announce_requests.campaign_id), updated_at = datetime('now')
WHERE status = 'sent' AND sent_count IS NULL AND (?1 IS NULL OR campaign_id = ?1) AND EXISTS (SELECT 1 FROM email_campaigns c WHERE c.id = announce_requests.campaign_id
AND c.list_id = ?2 AND c.status <> 'sending' AND NOT EXISTS (SELECT 1 FROM email_campaign_recipients WHERE campaign_id = c.id AND status = 'pending'))
RETURNING sent_count n, sent_at, event_id, (SELECT email FROM members WHERE id = requested_by) email,
(SELECT json_extract(filter_json, '$.event.name') FROM email_campaigns WHERE id = announce_requests.campaign_id) name`,
    )
    .bind(campaignId, TOURNAMENTS_LIST_ID)
}

/**
 * The one email to each representative whose request a close just counted, when the send reached anyone (a send that
 * failed or reached no one counts 0) and the representative is still a member: one try each, a refusal logged by
 * trySendEmail and never tried again. Each email is tried on its own, so one that fails does not skip the rest, and
 * nothing here throws.
 */
export async function tellRequesters(env: CampaignEnv, closed: D1Result | undefined): Promise<void> {
  for (const row of (closed?.results ?? []) as Array<{ n: number; sent_at: string; event_id: string; email: string | null; name: string }>) {
    if (!row.email || row.n < 1) continue
    try {
      const siteUrl = resolveSiteUrl(env)
      const when = sendAtWords(row.sent_at)?.when ?? row.sent_at
      const url = `${siteUrl}/tournaments/${encodeURIComponent(row.event_id)}`
      await trySendEmail(env, { ...announcementSentEmail({ siteUrl, eventName: row.name, eventUrl: url, count: row.n, when }), to: row.email })
    } catch {
      console.warn(REQUEST_EMAIL_FAILED_LOG)
    }
  }
}
