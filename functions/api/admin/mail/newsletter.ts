// functions/api/admin/mail/newsletter.ts
//
// GET and POST /api/admin/mail/newsletter: the LCA newsletter list in Group
// email (WS16), for the people requireListMailer admits, which verifies the
// session once: an LCA admin with a second factor and the president, and,
// while MAIL_LISTS_ON is set, the media manager with a second factor (WS16
// step 6). Its contracts are in domain/contracts/mail.ts. The guard answers
// first, so a signed-out caller and anyone who may not send get the
// guard's answer and learn nothing of whether the newsletter is switched
// on; then, while MAIL_LISTS_ON is unset, 404 { error: 'Not found' }, with
// nothing read or written.
//
// - GET answers the list, the newsletter's From line from
//   domain/mail/addresses.ts, the service that sends now, and the summary:
//   the audience's counts and the last 10 sends (functions/utils/mail/lists.ts).
// - POST takes { subject, bodyHtml } through parseBody and makes one send
//   on the list, refusing, with nothing written before each refusal: 409
//   while Resend sends, since the newsletter goes out only through Amazon
//   SES (Q41); 503 without the link key, since no link could be signed;
//   400 when nobody is on the list; and 409 while a newsletter is sending,
//   when createListCampaign makes none. A send is logged as Group email's
//   are, 'group_email_sent', with the campaign's id, its count and the
//   list's id, and drained in waitUntil as Group email's are, by the plan's
//   sizes; it answers 201 in the shape Group email's POST answers. While
//   MAIL_LATER_ON is set it is also refused, 409 in words naming the time,
//   while a letter on the newsletter page holds one (ws16-sending-next.md,
//   rule 7), in createListCampaign's own insert.
//
// Since WS16 part 3, change A (decision 96), every method takes ?kind=: no
// kind, or 'newsletter', is the LCA newsletter as before, and 'tournament'
// a club tournament announcement on LCA tournament email, the same way on
// that list (letterListOf in functions/utils/mail/newsletterAnswers.ts),
// asked after the guard and the 404 above: 400 in words for a kind not
// known, and 404 for 'tournament' while MAIL_TOURNAMENTS_ON is unset.
// POST then refuses a list with no sender written, 409 in NO_SENDER_WORDS's
// words, just after the body is read, with nothing written and nothing sent.
// Since change C, LCA tournament email has its sender, and POST refuses the
// tournament kind just after that, 409 in TOURNAMENT_FROM_PAGE_WORDS's
// words, nothing written: an announcement is drawn from its event's facts,
// which only the Newsletter page's letter carries, and the sweep would not
// send a campaign on that list in no look anyway (listFault).
import type { Env } from '../../../types'
import { LIST_SENDERS } from '../../../../domain/mail/addresses'
import { TOURNAMENT_FROM_PAGE_WORDS } from '../../../../domain/mail/letterKinds'
import { TOURNAMENTS_LIST_ID } from '../../../../domain/mail/lists'
import { newsletterRequestSchema, type NewsletterResponse, type NewsletterSummaryResponse } from '../../../../domain/contracts/mail'
import { recordAdminAction } from '../../../utils/admin/audit'
import { drainCampaign } from '../../../utils/admin/campaigns'
import { isResponse, requireListMailer } from '../../../utils/auth'
import { linkKeyCheck } from '../../../utils/mail/links'
import { createListCampaign, listCounts, listSummary } from '../../../utils/mail/lists'
import { busyStatement, type BusyRow } from '../../../utils/mail/issues'
import {
  ALREADY_SENDING,
  LINK_KEY_MISSING,
  NOBODY_ON_THE_LIST,
  WAITS_FOR_SES,
  letterListOf,
  newsletterNotFound,
  noSenderRefusal,
} from '../../../utils/mail/newsletterAnswers'
import { senderNow } from '../../../utils/mail/rules'
import { sentWords } from '../../../utils/mail/sentWords'
import { tabWhileScheduled } from '../../../utils/mail/schedule'
import { MAIL_LATER_ON, MAIL_LISTS_ON } from '../../../utils/mail/switches'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../../utils/response'
import { EMAIL_PAUSED_WORDS, emailPaused } from '../../../utils/siteSettings'

/** A list's From line, its display name and its address, as LIST_SENDERS holds them; empty for a list with none yet. */
function fromLine(listId: string): string {
  const sender = LIST_SENDERS[listId]
  return sender ? `${sender.name} <${sender.from}>` : ''
}

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authed = await requireListMailer(context.request, context.env)
  if (isResponse(authed)) return authed
  if (!MAIL_LISTS_ON) return newsletterNotFound()
  const listId = letterListOf(context.request)
  if (listId instanceof Response) return listId

  const db = context.env.DB
  const list = await db.prepare('SELECT id, name FROM mail_lists WHERE id = ?').bind(listId).first<{ id: string; name: string }>()
  if (!list) return newsletterNotFound()

  const body: NewsletterSummaryResponse = {
    list: { id: list.id, name: list.name },
    from: fromLine(listId),
    sendsThrough: senderNow(),
    summary: await listSummary(db, listId),
  }
  return jsonResponse(body)
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const authed = await requireListMailer(context.request, context.env)
  if (isResponse(authed)) return authed
  if (await emailPaused(context.env.DB)) return errorResponse(EMAIL_PAUSED_WORDS, 409)
  if (!MAIL_LISTS_ON) return newsletterNotFound()
  const listId = letterListOf(context.request)
  if (listId instanceof Response) return listId

  const newsletter = await parseBody(context.request, newsletterRequestSchema)
  if (newsletter instanceof Response) return newsletter
  const noSender = noSenderRefusal(listId)
  if (noSender) return noSender
  if (listId === TOURNAMENTS_LIST_ID) return errorResponse(TOURNAMENT_FROM_PAGE_WORDS, 409)

  if (senderNow() === 'resend') return errorResponse(WAITS_FOR_SES, 409)
  const secret = context.env.MAIL_LINK_SECRET
  if (!secret) return errorResponse(LINK_KEY_MISSING, 503)

  // The words as they may leave: the letter cleaner's own output, as a saved letter's are.
  const words = await sentWords(context.env, newsletter.bodyHtml)
  if (words instanceof Response) return words

  const db = context.env.DB
  if ((await listCounts(db, listId)).willGet === 0) return errorResponse(NOBODY_ON_THE_LIST, 400)

  const notWhileScheduled = MAIL_LATER_ON
  const made = await createListCampaign(db, {
    listId,
    subject: newsletter.subject,
    bodyHtml: words.cleaned,
    createdBy: authed.member.id,
    linkCheck: await linkKeyCheck(secret),
    notWhileScheduled,
  })
  if (!made) {
    const busy = notWhileScheduled ? await busyStatement(db, listId).first<BusyRow>() : null
    if (busy?.kind === 'scheduled') return errorResponse(tabWhileScheduled(busy.send_at), 409)
    return errorResponse(ALREADY_SENDING, 409)
  }

  await recordAdminAction(db, authed.member, {
    action: 'group_email_sent',
    targetLabel: newsletter.subject,
    detail: { campaign_id: made.campaignId, recipients: made.totalRecipients, list: listId },
  })

  context.waitUntil(drainCampaign(context.env, made.campaignId))

  const body: NewsletterResponse = { campaignId: made.campaignId, totalRecipients: made.totalRecipients, status: 'sending' }
  return jsonResponse(body, 201)
}
