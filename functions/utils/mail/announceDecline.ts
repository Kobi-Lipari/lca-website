// functions/utils/mail/announceDecline.ts
//
// The decline email (S3 of the letter page plan, choice 7): when one of LCA's
// senders declines a request to announce an event, the person who asked gets
// one email, from the site's own address, with the reason in the words the
// event page shows (the request's closed reason, one of DECLINE_REASONS). One
// Admin activity row, announce_request_declined, names the event and the
// request and whether the email went, never the person who asked or an
// address. No email goes when the asker's account is gone; the row is written
// all the same. An email that does not go leaves one line of fixed words, and
// the decline stands.
//
// It runs only after the decline's own write, in
// functions/api/admin/mail/announce-requests.ts, which answers 404 first
// while MAIL_ASK_ON, MAIL_TOURNAMENTS_ON or MAIL_PAGE_ON is unset, so nothing
// here runs while those switches are off.
import type { Env, MemberRow } from '../../types'
import { DECLINED_FOOTER, declinedLine, declinedSubject, type DeclineReason } from '../../../domain/mail/announceRequests'
import { recordAdminAction } from '../admin/audit'
import { trySendEmail, type EmailMessage } from '../email'
import { escapeHtml, p, renderEmail } from '../emailLayout'
import { resolveSiteUrl } from '../site'

/** The one line a decline email that did not go leaves in the log: fixed words, with no address. */
export const DECLINE_NOT_SENT_LOG = 'Declined announcement request: the email to the person who asked was not sent.'

/** The event's name in the email and the activity row when the event is gone. */
export const GONE_EVENT_NAME = 'an event no longer on the site'

/** The decline email: its heading names the event; the reason is the request's closed reason, word for word. */
export function declinedEmail(data: { siteUrl: string; eventName: string; reason: DeclineReason }): EmailMessage {
  const heading = declinedSubject(data.eventName)
  const line = declinedLine(data.eventName)
  return {
    to: '',
    subject: heading,
    html: renderEmail({
      siteUrl: data.siteUrl,
      heading,
      preheader: data.reason,
      body: p(escapeHtml(line)) + p(escapeHtml(data.reason)),
      footerNote: escapeHtml(DECLINED_FOOTER),
    }),
    text: [`${heading}.`, '', line, '', data.reason, '', DECLINED_FOOTER].join('\n'),
  }
}

interface AskerRow {
  email: string | null
  event_name: string | null
}

/**
 * Tells the person who asked that their request was declined, and writes the one activity row. Answers whether the
 * email went. Reads the asker's address and the event's name in one statement; an account that is gone, or holds no
 * address, gets no email.
 */
export async function tellDeclined(
  env: Env,
  request: Request,
  decider: MemberRow,
  declined: { requestId: string; eventId: string; reason: DeclineReason },
): Promise<boolean> {
  const db = env.DB
  const row = await db
    .prepare(
      `SELECT m.email AS email, t.name AS event_name
         FROM announce_requests r
         LEFT JOIN members m ON m.id = r.requested_by
         LEFT JOIN tournaments t ON t.id = r.event_id
        WHERE r.id = ?1`,
    )
    .bind(declined.requestId)
    .first<AskerRow>()
  const eventName = row?.event_name && row.event_name.trim() !== '' ? row.event_name : GONE_EVENT_NAME
  const address = row?.email && row.email.trim() !== '' ? row.email : null

  let emailed = false
  if (address !== null) {
    const mail = declinedEmail({ siteUrl: resolveSiteUrl(env, request), eventName, reason: declined.reason })
    // The reply-to is left to sendEmail, LCA's own.
    emailed = await trySendEmail(env, { ...mail, to: address })
    if (!emailed) console.warn(DECLINE_NOT_SENT_LOG)
  }

  await recordAdminAction(db, decider, {
    action: 'announce_request_declined',
    targetLabel: eventName,
    detail: { requestId: declined.requestId, eventId: declined.eventId, reason: declined.reason, emailed },
  })
  return emailed
}
