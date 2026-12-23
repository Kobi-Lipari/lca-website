// functions/api/feed-stale-report.ts
//
// POST /api/feed-stale-report  { feed: 'facebook' | 'instagram' }
//
// "Let the webmaster know" on the yellow dot a home page feed shows while it
// serves its saved posts. It opens one plain support ticket of kind
// feed_stale, which the LCA admins see in Support, and mails CONTACT_EMAIL the
// staff notice every new ticket sends (staffTicketNotificationEmail, through
// sendKept, as createTicket does). At most one is opened in any 24 hours for
// the whole site: the ticket's own insert decides it, so of two presses at the
// same moment only one inserts, and a press that inserts nothing stores and
// sends nothing. Nothing about the visitor is sent, stored or mailed, and no
// confirmation goes out, since no person is named. The answer is the same
// either way, so every visitor who asks is thanked.
//
// It writes the ticket itself rather than through createTicket
// (functions/utils/admin/tickets.ts), whose one statement, guard and three
// mails the records of WS08 hold as they are.
//
// It answers 404 until FEED_STALE_REPORT_ON (functions/utils/feedStale.ts) is
// set.

import type { Env } from '../types'
import { siteUrlFromRequest } from '../utils/admin/tickets'
import { staffTicketNotificationEmail } from '../utils/email'
import { sendKept } from '../utils/mail/kept'
import { FEED_STALE_REPORT_ON } from '../utils/feedStale'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../utils/response'
import { feedStaleReportRequestSchema, type FeedName, type FeedStaleReportResponse } from '../../domain/contracts/feedStale'
import { savedDay } from '../../domain/feeds/savedDay'
import { settingOn } from '../utils/siteSettings'
import { pauseRefusal } from '../utils/pauses'

/** support_tickets.kind of the report. */
export const FEED_STALE_KIND = 'feed_stale'

/** The name the ticket goes under; the address is the admins' own, since no person sends it. */
export const REPORT_FROM = 'LCA website'

/** The name and the table of each feed's saved copy. */
const FEEDS: Record<FeedName, { name: string; table: string }> = {
  facebook: { name: 'Facebook', table: 'facebook_feed_cache' },
  instagram: { name: 'Instagram', table: 'instagram_feed_cache' },
}

/** The ticket's words: which feed, and the day its saved posts are from when the saved copy says. */
export function reportWords(feed: FeedName, cachedAt: string | null): { subject: string; body: string } {
  const { name } = FEEDS[feed]
  const day = cachedAt ? savedDay(cachedAt) : null
  return {
    subject: `The ${name} feed on the home page is not updating`,
    body: [
      day
        ? `The ${name} feed on the home page is showing saved posts from ${day}. The live feed isn't updating.`
        : `The ${name} feed on the home page is showing saved posts. The live feed isn't updating.`,
      'A visitor pressed "Let the webmaster know" on the feed. Nothing about the visitor was sent.',
      'This note is sent at most once a day.',
    ].join('\n\n'),
  }
}

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  // Public forms paused on Admin (sitePauses): nothing is read or written.
  const paused = await pauseRefusal(context.env.DB, 'formsPaused')
  if (paused) return paused
  if (!FEED_STALE_REPORT_ON) return errorResponse('Not found', 404)
  const { env, request } = context
  if (!(await settingOn(env.DB, 'feedStaleNote'))) return errorResponse('Not found', 404)

  const body = await parseBody(request, feedStaleReportRequestSchema)
  if (body instanceof Response) return body

  let cachedAt: string | null = null
  try {
    const row = await env.DB.prepare(`SELECT cached_at FROM ${FEEDS[body.feed].table} WHERE id = 1`).first<{ cached_at: string | null }>()
    cachedAt = row?.cached_at ?? null
  } catch (err) {
    console.error('feed-stale-report: could not read the saved copy', err)
  }

  const words = reportWords(body.feed, cachedAt)
  const ticketId = `ticket-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const messageId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  // The number is taken in a subquery and the guard sits on a SELECT of no
  // table, so the insert yields no row while a feed_stale ticket was opened in
  // the last 24 hours (createTicket's guarded form, keyed on the kind alone).
  // The message is inserted only when its ticket exists.
  const results = await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO support_tickets (id, number, member_id, name, email, subject, seat_id, kind, about_id)
       SELECT ?, (SELECT COALESCE(MAX(number), 1000) + 1 FROM support_tickets), NULL, ?, ?, ?, NULL, ?, NULL
        WHERE NOT EXISTS (
          SELECT 1 FROM support_tickets WHERE kind = ? AND created_at > datetime('now', '-1 day'))`,
    ).bind(ticketId, REPORT_FROM, env.CONTACT_EMAIL, words.subject, FEED_STALE_KIND, FEED_STALE_KIND),
    env.DB.prepare(
      `INSERT INTO support_messages (id, ticket_id, sender_id, sender_type, body)
       SELECT ?, ?, NULL, 'guest', ?
        WHERE EXISTS (SELECT 1 FROM support_tickets WHERE id = ?)`,
    ).bind(messageId, ticketId, words.body, ticketId),
    env.DB.prepare('SELECT number FROM support_tickets WHERE id = ?').bind(ticketId),
  ])

  if ((results[0]?.meta?.changes ?? 0) === 1) {
    const ticketNumber = (results[2]?.results?.[0] as { number: number | null } | undefined)?.number ?? null
    // Best effort, as for every ticket: the ticket is already stored.
    await sendKept(env, 'support_ticket', {
      ...staffTicketNotificationEmail({
        ticketId,
        ticketNumber,
        name: REPORT_FROM,
        email: env.CONTACT_EMAIL,
        subject: words.subject,
        body: words.body,
        siteUrl: siteUrlFromRequest(request, env),
      }),
      to: env.CONTACT_EMAIL,
    })
  }

  return jsonResponse({ told: true } satisfies FeedStaleReportResponse)
}
