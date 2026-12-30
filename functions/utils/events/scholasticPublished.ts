// functions/utils/events/scholasticPublished.ts
//
// When the Scholastic Director seat's holder, not an LCA admin, publishes an LCA scholastic event, the LCA admins are
// each sent one email, once per event. The mark is the event's review_notified_at, the one D22's notice sets
// (./publishedReview.ts): the statement that sets it decides the send, so a later save, or unpublishing and publishing
// again, sends nothing, and an event the admins were already told of is not told twice.

import type { Env, MemberRow } from '../../types'
import { saysScholastic } from '../../../domain/events/scholastic'
import { holdsScholasticSeat } from '../admin/scholasticSeat'
import { trySendEmail, type EmailMessage } from '../email'
import { emailDetails, p, renderEmail } from '../emailLayout'
import { resolveSiteUrl } from '../site'
import { eventDays, lcaAdminAddresses, markReviewNotified } from './publishedReview'

/** The pause between one admin's email and the next. */
const SEND_INTERVAL_MS = 400

interface PublishedEvent {
  id: string
  name: string
  date: string
  endDate: string | null
}

function scholasticPublishedEmail(siteUrl: string, event: PublishedEvent, by: string): EmailMessage {
  const when = eventDays(event.date, event.endDate)
  const url = `${siteUrl}/admin/tournaments/${encodeURIComponent(event.id)}`
  const opening = 'The Scholastic Director published a scholastic event. It is already listed.'
  return {
    to: '',
    subject: `Scholastic event published: ${event.name} (${when})`.replace(/[\r\n]+/g, ' '),
    html: renderEmail({
      siteUrl,
      heading: 'A scholastic event was published',
      body: p(opening) + emailDetails([['Published by', by], ['Event', event.name], ['When', when]]),
      cta: { label: 'Look it over', url },
    }),
    text: [opening, '', `Published by: ${by}`, `Event: ${event.name}`, `When: ${when}`, '', `Look it over: ${url}`].join('\n'),
  }
}

/**
 * Called once a save has published an event. Sends after the answer. Never throws: a publish that worked is not turned
 * into an error by its email.
 */
export async function tellAdminsOfScholasticPublish(
  context: Parameters<PagesFunction<Env>>[0],
  publisher: MemberRow,
  event: PublishedEvent & { clubId: string | null; sections: ReadonlyArray<{ name: string }> },
): Promise<void> {
  const db = context.env.DB
  try {
    if (publisher.role === 'lca_admin' || event.clubId !== null || !saysScholastic(event.name, event.sections)) return
    if (!(await holdsScholasticSeat(db, publisher.id))) return
    if (!(await markReviewNotified(db, event.id))) return
  } catch (err) {
    console.warn('scholastic event published: the notice could not be prepared:', err instanceof Error ? err.message : String(err))
    return
  }
  context.waitUntil((async () => {
    try {
      const message = scholasticPublishedEmail(resolveSiteUrl(context.env, context.request), event, publisher.full_name)
      for (const [index, to] of (await lcaAdminAddresses(db)).entries()) {
        if (index > 0) await new Promise((resolve) => setTimeout(resolve, SEND_INTERVAL_MS))
        await trySendEmail(context.env, { ...message, to })
      }
    } catch (err) {
      console.warn('scholastic event published: the admins could not be emailed:', err instanceof Error ? err.message : String(err))
    }
  })())
}
