// functions/api/admin/mail/newsletter/issue/start.ts
//
// POST /api/admin/mail/newsletter/issue/start: a new letter for the LCA
// newsletter on the newsletter's own page (WS16 part two, page step 3), for
// the people requireListMailer admits. Its contracts are in
// domain/contracts/newsletter.ts. While MAIL_PAGE_ON is unset it answers 404
// { error: 'Not found' } first, before it reads the request, the session or
// the database, as GET and PUT .../issue do; then the guard.
//
// The body is { from, monthLabel } through parseBody: from is 'blank' or one
// of LCA's starters by its id (domain/mail/letter.ts), { issueId } for a past
// letter of the newsletter, or { campaignId } for a newsletter sent on it,
// from the plain tab among them. startIssue (functions/utils/mail/issues.ts)
// cleans the words it copies and refuses them in words, 400 or 413, as a save
// would; answers 404 for a letter or a send that is not the newsletter's,
// without saying whether it is another list's; sets the open letter aside,
// its words kept, when it holds any words, or reuses an open letter that
// holds none; and answers 201 with the new open letter, in the shape GET
// .../issue answers, or 409 { error, reason, changedBy, changedAt }, with
// nothing written, when someone wrote to the open letter, or made one, as
// this one was started ('changed'), or the letter it read was sent before it
// could write ('sent', in words of its own). No row is ever deleted, and no
// activity row written. While MAIL_LATER_ON is set a start is also refused,
// 409 with reason 'scheduled' or 'sending' and nothing written, while the
// newsletter's letter holds a time or a newsletter is sending, in words
// naming who scheduled it and for when (ws16-sending-next.md, rule 5).
//
// Since WS16 part 3, change A (decision 96), it takes ?kind=: no
// kind, or 'newsletter', is the LCA newsletter as before, and 'tournament'
// a club tournament announcement on LCA tournament email, the same way on
// that list (letterListOf in functions/utils/mail/newsletterAnswers.ts),
// asked right after the page's 404 and before the guard, reading the
// address alone: 400 in words for a kind not known, and 404 for
// 'tournament' while MAIL_TOURNAMENTS_ON is unset.
// A start sets aside, and is refused by, its own kind's letters alone.
//
// Since WS16 part 3, change B (decision 96), a club tournament announcement
// is started for an event: the body's `event` ({ kind: 'tournament' or
// 'listing', id }) and, for a partner listing, its `clubId`, checked by
// announcementToStart (functions/utils/mail/eventFacts.ts) before anything
// is written and refused in plain words, 400 or 409: no event; a club event
// started with another club; one of LCA's own events started with a club;
// a listing with no club, or a club that does not exist; an event gone,
// hidden, waiting for LCA's approval or over; or one that already had two
// announcements. The club and the event's facts are written on the new
// letter in the statement that makes it. The newsletter refuses both with a
// 400. A Start from a past announcement takes them from the body, never
// from the letter it copies.
//
// Since WS16 part 3, change D, a starter belongs to a kind of letter
// (STARTER_KINDS in domain/mail/letter.ts): the newsletter's four, and for
// an announcement the blank letter and "Club tournament announcement". A
// Start from a starter of the other kind is refused, 400 in words, nothing
// written, before the event is checked. A Start's subject is the month's for
// the newsletter, as before, and the event's name and dates for an
// announcement (startSubject, domain/mail/letterSubject.ts), whatever the
// source. A partner listing that is one of LCA's own events is refused, 400
// in words: it is started from its tournament.
//
// GET /api/admin/mail/newsletter/issue/start?kind=tournament (change D)
// lists the events one may start an announcement for (eventsToAnnounce,
// functions/utils/mail/eventsToAnnounce.ts), for the people
// requireListMailer admits. It is here, on the one fitting handler with no
// GET, so no handler file is added. The same order as POST: the page's
// 404; the kind (400 for a kind not known, 404 for 'tournament' while
// MAIL_TOURNAMENTS_ON is unset); then the guard, as every method of the
// newsletter's files answers it first; then 400 in words for the
// newsletter or no kind, since only an announcement starts from an event.
// It writes nothing.
import type { Env } from '../../../../../types'
import {
  newsletterIssueStartRequestSchema,
  type NewsletterEventsResponse,
  type NewsletterIssueRefused,
  type NewsletterIssueResponse,
  type NewsletterIssueStartRequest,
} from '../../../../../../domain/contracts/newsletter'
import { STARTER_KINDS } from '../../../../../../domain/mail/letter'
import { STARTER_OTHER_KIND_WORDS, kindOfList } from '../../../../../../domain/mail/letterKinds'
import { isResponse, requireListMailer } from '../../../../../utils/auth'
import { announcementToStart } from '../../../../../utils/mail/eventFacts'
import { EVENTS_NEWSLETTER_WORDS, eventsToAnnounce } from '../../../../../utils/mail/eventsToAnnounce'
import { startIssue, startRefusalWords, type StartFrom } from '../../../../../utils/mail/issues'
import { letterListOf, pageNotFound } from '../../../../../utils/mail/newsletterAnswers'
import { MAIL_PAGE_ON } from '../../../../../utils/mail/switches'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../../../../utils/response'

/** The source the contract read, as startIssue takes it: a starter's id, a past letter, a send or a saved template, and nothing beside it. */
function sourceOf(from: NewsletterIssueStartRequest['from']): StartFrom {
  if (typeof from === 'string') return from
  if (typeof from.templateId === 'string') return { templateId: from.templateId }
  if (typeof from.issueId === 'string') return { issueId: from.issueId }
  return { campaignId: String(from.campaignId) }
}

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  if (!MAIL_PAGE_ON) return pageNotFound()
  const listId = letterListOf(context.request)
  if (listId instanceof Response) return listId
  const authed = await requireListMailer(context.request, context.env)
  if (isResponse(authed)) return authed
  if (kindOfList(listId) !== 'tournament') return errorResponse(EVENTS_NEWSLETTER_WORDS, 400)

  const body: NewsletterEventsResponse = { events: await eventsToAnnounce(context.env.DB) }
  return jsonResponse(body)
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  if (!MAIL_PAGE_ON) return pageNotFound()
  const listId = letterListOf(context.request)
  if (listId instanceof Response) return listId
  const authed = await requireListMailer(context.request, context.env)
  if (isResponse(authed)) return authed

  const start = await parseBody(context.request, newsletterIssueStartRequestSchema)
  if (start instanceof Response) return start
  const kind = kindOfList(listId)
  if (typeof start.from === 'string' && (kind === null || !STARTER_KINDS[start.from].includes(kind))) return errorResponse(STARTER_OTHER_KIND_WORDS, 400)

  const event = await announcementToStart(context.env.DB, listId, { event: start.event, clubId: start.clubId })
  if ('refused' in event) return errorResponse(event.refused.error, event.refused.status)

  const result = await startIssue(context.env.DB, {
    listId,
    from: sourceOf(start.from),
    monthLabel: start.monthLabel,
    by: authed.member.id,
    announcement: event.columns,
  })
  if ('notFound' in result) return pageNotFound()
  if ('letterRefused' in result) return errorResponse(result.letterRefused.error, result.letterRefused.status)
  if ('refused' in result) {
    const refused: NewsletterIssueRefused = { error: startRefusalWords(result.refused.reason), ...result.refused }
    return jsonResponse(refused, 409)
  }
  if ('busy' in result) {
    const refused: NewsletterIssueRefused = { error: result.busy.words, ...result.busy.refused }
    return jsonResponse(refused, 409)
  }
  const open = result.started
  const body: NewsletterIssueResponse = { issue: open.letter, state: 'draft', lastSavedBy: open.lastSavedBy, lastSavedAt: open.lastSavedAt }
  return jsonResponse(body, 201)
}
