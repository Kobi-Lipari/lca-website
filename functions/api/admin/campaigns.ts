// functions/api/admin/campaigns.ts
//
// Group email's sends, for the people requireListMailer admits (decision 110):
// GET, the last 50 sends, and POST, a letter to the people picked by hand
// (decision 107). The Media manager seat's holder picks members by name only
// and sees list sends and their own letters alone (decision 109,
// functions/utils/admin/chosenPeople.ts).
// Their contracts are in domain/contracts/campaigns.ts.
//
// Since a letter to chosen people may be sent later (migration 0090), POST
// takes an optional sendAt: send_at's own text, UTC "YYYY-MM-DD HH:MM:00",
// read through the contract's own schema (a value that is not text gets the
// fields body), checked by checkSendAt (domain/mail/sendLater.ts) and taken
// only while MAIL_LATER_ON is set, each refusal in words with nothing
// written. With it, the people are resolved as Send resolves them, to refuse
// a letter to nobody and to count them, and then one batch writes the
// letter's row in email_campaign_schedules, with the members picked and the
// addresses typed, and its group_email_scheduled activity row
// (scheduleStatements in functions/utils/admin/campaignLater.ts). No send and
// no recipient row is written, and nothing is sent: the scheduled-jobs worker
// resolves the people again and sends it at its time. A letter given a time
// is refused 409 as a repeat by send now's own rule and words (the same
// person's Group email with the same subject and words still going out, or
// sent in the last 10 minutes), and also when that person already has the
// same letter waiting (repeatSql in functions/utils/admin/campaignLater.ts).
//
// GET lists, first, every letter still waiting ('scheduled'), earliest time
// first, whatever their number, so none is lost below older sends; a waiting
// letter more than 6 hours past its time reads as held, in the too late
// words, whether or not the worker has run. Then the last 50 of the sends
// and the held letters ('held'), newest first, a send by when it was made
// and a held letter by when it was held: each send with its time and who
// gave it when a letter given a time became it, and each held letter with
// its time, who gave it by name and why it was not sent. A letter that went
// is listed once, as its send; a stopped one is not listed.
import type { Env } from '../../types'
import { createCampaignRequestSchema } from '../../../domain/contracts/campaigns'
import { CAMPAIGN_HELD_WORDS, checkSendAt } from '../../../domain/mail/sendLater'
import { isResponse, requireListMailer } from '../../utils/auth'
import { SEAT_TYPED_REFUSED, sendsAsSeatOnly } from '../../utils/admin/chosenPeople'
import {
  drainCampaign,
  PICKED_PEOPLE_ONLY,
  SAME_EMAIL_MINUTES,
  SAME_GROUP_EMAIL_SENDING_WORDS,
  SAME_GROUP_EMAIL_WORDS,
  pickedFilterJson,
  pickedRecipients,
  recipientRowId,
  typedAddresses,
  type CampaignFilter,
} from '../../utils/admin/campaigns'
import { newScheduleId, repeatWords, scheduleStatements, staleScheduleSql } from '../../utils/admin/campaignLater'
import { giveUpModifier } from '../../utils/mail/emailPauses'
import { MAIL_LATER_ON } from '../../utils/mail/switches'
import { sentWords } from '../../utils/mail/sentWords'
import {
  errorResponse,
  handleOptions,
  jsonResponse,
  parseJsonBody,
} from '../../utils/response'
import { recordAdminAction } from '../../utils/admin/audit'
import { EMAIL_PAUSED_WORDS, emailPaused } from '../../utils/siteSettings'

interface CreateCampaignBody {
  subject?: string
  bodyHtml?: string
  /** Never read: no member groups are offered (decision 107). Kept so an older page's request still parses. */
  filter?: CampaignFilter
  /** Never read, as the filter it trimmed. */
  excludeMemberIds?: string[]
  /** The members picked by hand, by id; any number of them. */
  includeMemberIds?: string[]
  /** Must be true: the send goes to the people picked by hand (includeMemberIds and extraEmails) alone. */
  onlySelected?: boolean
  /** Addresses with no account behind them (not members yet). */
  extraEmails?: string[]
  /** When to send it, as send_at holds a time (UTC, "YYYY-MM-DD HH:MM:00"); left out, it is sent now. */
  sendAt?: unknown
}

/** The contract's reading of sendAt alone, so a value that is not text is answered with the fields body, as parseBody answers one. */
const SEND_AT_SCHEMA = createCampaignRequestSchema.pick({ sendAt: true })

/** A time asked for while sending later is switched off: refused, nothing written. */
export const LATER_SWITCHED_OFF = 'Sending later is turned off, so this email was not scheduled. Send it now instead.'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authResult = await requireListMailer(context.request, context.env)
  if (isResponse(authResult)) return authResult

  // The Media manager seat's holder sees the newsletter's and the announcements' sends and their own letters to chosen
  // people alone (decision 109), their own letters given a time among them; everyone else every send and letter.
  // list_id tells the page a Group email campaign (none) from a newsletter's send, so it offers Stop on Group email's.
  const seatOnly = await sendsAsSeatOnly(context.env.DB, authResult.member)
  const db = context.env.DB
  const stale = staleScheduleSql('s.', await giveUpModifier(db))
  const columns = (status: string, reason: string) =>
    `'schedule' AS kind, s.id, s.subject, s.total_recipients, 0 AS sent_count, 0 AS failed_count, ${status} AS status, s.created_at,
     s.ended_at AS completed_at, NULL AS list_id, s.send_at, NULLIF(TRIM(k.full_name), '') AS scheduled_by_name, ${reason} AS held_reason`
  // Every letter still waiting, outside the 50, earliest time first, so none is ever lost below older sends. One more
  // than 6 hours past its time reads as held, in the too late words, whether or not the worker has run.
  const waiting = db
    .prepare(
      `SELECT ${columns(`CASE WHEN ${stale} THEN 'held' ELSE 'scheduled' END`, `CASE WHEN ${stale} THEN ?1 END`)}
         FROM email_campaign_schedules s LEFT JOIN members k ON k.id = s.scheduled_by
        WHERE s.status = 'waiting'${seatOnly ? ' AND s.created_by = ?2' : ''}
        ORDER BY s.send_at, s.rowid`,
    )
    .bind(CAMPAIGN_HELD_WORDS.tooLate, ...(seatOnly ? [authResult.member.id] : []))
  // Then the last 50 of the sends, each with the time of the letter it came from, and the held letters, by when each
  // was made or held; for the seat's holder only list sends and their own (SEAT_SEES, with the table's alias), and only
  // the letters they wrote. Who gave a time is named, never given by id.
  const ended = db.prepare(
    `SELECT kind, id, subject, total_recipients, sent_count, failed_count, status, created_at, completed_at, list_id, send_at, scheduled_by_name, held_reason
       FROM (
         SELECT 'campaign' AS kind, c.id, c.subject, c.total_recipients, c.sent_count, c.failed_count, c.status, c.created_at, c.completed_at,
                c.list_id, s.send_at, NULLIF(TRIM(k.full_name), '') AS scheduled_by_name, NULL AS held_reason, c.created_at AS sort_at
           FROM email_campaigns c
           LEFT JOIN email_campaign_schedules s ON s.campaign_id = c.id
           LEFT JOIN members k ON k.id = s.scheduled_by
          ${seatOnly ? 'WHERE (c.list_id IS NOT NULL OR c.created_by = ?1)' : ''}
         UNION ALL
         SELECT ${columns("'held'", 's.held_reason')}, COALESCE(s.ended_at, s.created_at) AS sort_at
           FROM email_campaign_schedules s LEFT JOIN members k ON k.id = s.scheduled_by
          WHERE s.status = 'held'${seatOnly ? ' AND s.created_by = ?1' : ''}
       )
      ORDER BY sort_at DESC, id DESC
      LIMIT 50`,
  ).bind(...(seatOnly ? [authResult.member.id] : []))
  const [first, rest] = await db.batch([waiting, ended])

  return jsonResponse({ campaigns: [...(first?.results ?? []), ...(rest?.results ?? [])] })
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  // The newsletter's senders (decision 110): the Media manager seat's holder too, while MAIL_LISTS_ON is set.
  const authResult = await requireListMailer(context.request, context.env)
  if (isResponse(authResult)) return authResult
  if (await emailPaused(context.env.DB)) return errorResponse(EMAIL_PAUSED_WORDS, 409)

  const body = await parseJsonBody<CreateCampaignBody>(context.request)
  if (!body?.subject?.trim() || !body.bodyHtml?.trim()) {
    return errorResponse('subject and bodyHtml are required', 400)
  }

  // Decision 107: Group email sends only to the people picked by hand (includeMemberIds and extraEmails). A request
  // without onlySelected once sent account mail, with no unsubscribe, to every member a filter matched; it is refused,
  // whatever its filter, and the filter is never read.
  if (body.onlySelected !== true) return errorResponse(PICKED_PEOPLE_ONLY, 400)

  // The words as they may leave: the letter cleaner's own output, stored and sent in place of what was typed.
  const words = await sentWords(context.env, body.bodyHtml)
  if (words instanceof Response) return words
  body.bodyHtml = words.cleaned

  // A time, checked before anything is read or written, by the newsletter's rules.
  let sendAt: string | null = null
  if (body.sendAt !== undefined) {
    const asked = SEND_AT_SCHEMA.safeParse(body)
    if (!asked.success) {
      return jsonResponse({ error: 'Some fields are missing or not valid.', fields: { sendAt: asked.error.issues[0]?.message ?? 'Pick a day and a time.' } }, 400)
    }
    if (!MAIL_LATER_ON) return errorResponse(LATER_SWITCHED_OFF, 400)
    const checked = checkSendAt(asked.data.sendAt, Date.now())
    if (!checked.ok) return errorResponse(checked.words, 400)
    sendAt = checked.sendAt
  }

  // Addresses typed in by hand, and the members picked by hand, resolved as Send has always resolved them: an address
  // that already belongs to someone on the list is skipped rather than emailed twice.
  if (body.extraEmails !== undefined && !Array.isArray(body.extraEmails)) return errorResponse('extraEmails must be a list of addresses', 400)
  const typed = typedAddresses(body.extraEmails)
  if ('error' in typed) return errorResponse(typed.error, 400)
  // Typed addresses stay with the LCA admins and the President seat: the Media manager seat picks members by name.
  if (typed.extras.length > 0 && (await sendsAsSeatOnly(context.env.DB, authResult.member))) {
    return errorResponse(SEAT_TYPED_REFUSED, 403)
  }
  const extras = typed.extras
  const picked = [...new Set(body.includeMemberIds ?? [])]
  const recipients = await pickedRecipients(context.env.DB, picked, extras)

  if (recipients.length === 0) return errorResponse('Add at least one person to send to', 400)

  if (sendAt !== null) {
    const scheduleId = newScheduleId()
    const [written] = await context.env.DB.batch(scheduleStatements(context.env.DB, {
      id: scheduleId,
      subject: body.subject.trim(),
      bodyHtml: body.bodyHtml,
      memberIds: picked,
      extras,
      totalRecipients: recipients.length,
      sendAt,
      actor: authResult.member,
    }))
    // Send now's "same email sent twice", with its words: the row is written only when it is not a repeat.
    if (written?.meta.changes !== 1) {
      return errorResponse((await repeatWords(context.env.DB, { by: authResult.member.id, subject: body.subject.trim(), bodyHtml: body.bodyHtml })) ?? SAME_GROUP_EMAIL_WORDS, 409)
    }
    return jsonResponse({ scheduleId, totalRecipients: recipients.length, status: 'scheduled', sendAt }, 201)
  }

  // The time in base 36 and 8 random hex characters, so two presses in the same millisecond never share an id.
  const random = crypto.getRandomValues(new Uint8Array(4))
  const campaignId = `campaign-${Date.now().toString(36)}-${Array.from(random, (b) => b.toString(16).padStart(2, '0')).join('')}`
  const subject = body.subject.trim()

  // One batch, so the campaign and its rows are written together or not at all, and a sweep never finds the campaign
  // without its rows. The campaign's row is written only when the same person has no Group email with the same subject
  // and words that is still sending, or that was made in the last SAME_EMAIL_MINUTES minutes and did not fail for
  // everyone, so a second press of Send is refused while a send that reached nobody may go again at once; the rows are
  // written only when the campaign's row was.
  const rows = recipients.map((r, i) => ({ id: recipientRowId(campaignId, r, i), member: r.id, email: r.email }))
  const [made] = await context.env.DB.batch([
    context.env.DB.prepare(
      `INSERT INTO email_campaigns (id, subject, body_html, filter_json, total_recipients, created_by)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6
        WHERE NOT EXISTS (SELECT 1 FROM email_campaigns
                           WHERE created_by = ?6 AND list_id IS NULL AND subject = ?2 AND body_html = ?3
                             AND (status = 'sending' OR (status = 'completed' AND created_at > datetime('now', ?7))))`,
    ).bind(campaignId, subject, body.bodyHtml, pickedFilterJson(picked.length, extras.length), recipients.length, authResult.member.id, `-${SAME_EMAIL_MINUTES} minutes`),
    context.env.DB.prepare(
      `INSERT INTO email_campaign_recipients (id, campaign_id, member_id, email)
       SELECT json_extract(value, '$.id'), ?1, json_extract(value, '$.member'), json_extract(value, '$.email')
         FROM json_each(?2)
        WHERE EXISTS (SELECT 1 FROM email_campaigns WHERE id = ?1)`,
    ).bind(campaignId, JSON.stringify(rows)),
  ])
  if (made?.meta.changes !== 1) {
    // Why: the earlier one is still going out, or it finished in the last few minutes.
    const sending = await context.env.DB.prepare(
      `SELECT 1 FROM email_campaigns
        WHERE created_by = ?1 AND list_id IS NULL AND subject = ?2 AND body_html = ?3 AND status = 'sending' LIMIT 1`,
    ).bind(authResult.member.id, subject, body.bodyHtml).first()
    return errorResponse(sending ? SAME_GROUP_EMAIL_SENDING_WORDS : SAME_GROUP_EMAIL_WORDS, 409)
  }

  // Respond immediately; sending happens in the background so this request
  // does not wait on hundreds of sends to the mail service (MAIL_SENDER names
  // it). drainCampaign works to a deadline rather than to completion: anything
  // it does not reach is finished by the cron sweep, which is also what
  // rescues this campaign if the isolate running the waitUntil is evicted.
  await recordAdminAction(context.env.DB, authResult.member, {
    action: 'group_email_sent',
    targetLabel: subject,
    detail: { campaign_id: campaignId, recipients: recipients.length },
  })

  context.waitUntil(drainCampaign(context.env, campaignId))

  return jsonResponse(
    { campaignId, totalRecipients: recipients.length, status: 'sending' },
    201,
  )
}
