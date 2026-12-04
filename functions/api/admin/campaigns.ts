// functions/api/admin/campaigns.ts
//
// Group email's sends, for the people requireMailer admits: GET, the last 50
// sends, and POST, a letter to the people picked by hand (decision 107).
// Their contracts are in domain/contracts/campaigns.ts.
//
// Since a letter to chosen people may be sent later (migration 0084), POST
// takes an optional sendAt: send_at's own text, UTC "YYYY-MM-DD HH:MM:00",
// read through the contract's own schema (a value that is not text gets the
// fields body), checked by checkSendAt (domain/mail/sendLater.ts) and taken
// only while MAIL_LATER_ON is set, each refusal in words with nothing
// written. With it, the send is written inert, the people are resolved and
// stored exactly as Send stores them, and only then, in one batch with its
// group_email_scheduled activity row, is the send made to wait for its time
// (activateStatements in functions/utils/admin/campaignLater.ts), so a
// request cut off part way leaves nothing that is ever sent. Nothing is sent:
// the scheduled-jobs worker sends it at its time. GET gives each send's time,
// who gave it by name, and why it was not sent at it, with a waiting send's
// status as 'scheduled' until 6 hours past its time.
import type { Env } from '../../types'
import { createCampaignRequestSchema } from '../../../domain/contracts/campaigns'
import { checkSendAt } from '../../../domain/mail/sendLater'
import { isResponse, requireMailer } from '../../utils/auth'
import { drainCampaign, PICKED_PEOPLE_ONLY, typedAddresses, type CampaignFilter, type ResolvedRecipient } from '../../utils/admin/campaigns'
import { WAITING_STATUS, activateStatements, heldReasonSql, statusSql } from '../../utils/admin/campaignLater'
import { MAIL_LATER_ON } from '../../utils/mail/switches'
import {
  errorResponse,
  handleOptions,
  jsonResponse,
  parseJsonBody,
} from '../../utils/response'
import { recordAdminAction } from '../../utils/admin/audit'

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

/** How many picked members one statement reads, under D1's 100 bound values. */
const PICKED_CHUNK = 90

type CampaignRecipient = ResolvedRecipient | { id: null; email: string; full_name: string }

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authResult = await requireMailer(context.request, context.env)
  if (isResponse(authResult)) return authResult

  // A send waiting for its time reads as 'scheduled', and as not sent once 6 hours past it; who gave the time is named, never given by id.
  const { results } = await context.env.DB.prepare(
    `SELECT c.id, c.subject, c.total_recipients, c.sent_count, c.failed_count, ${statusSql('c.')} AS status, c.created_at, c.completed_at,
            c.send_at, NULLIF(TRIM(k.full_name), '') AS scheduled_by_name, ${heldReasonSql('c.')} AS held_reason
     FROM email_campaigns c LEFT JOIN members k ON k.id = c.scheduled_by
     ORDER BY c.created_at DESC
     LIMIT 50`,
  ).all()

  return jsonResponse({ campaigns: results ?? [] })
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const authResult = await requireMailer(context.request, context.env)
  if (isResponse(authResult)) return authResult

  const body = await parseJsonBody<CreateCampaignBody>(context.request)
  if (!body?.subject?.trim() || !body.bodyHtml?.trim()) {
    return errorResponse('subject and bodyHtml are required', 400)
  }

  // Decision 107: Group email sends only to the people picked by hand (includeMemberIds and extraEmails). A request
  // without onlySelected once sent account mail, with no unsubscribe, to every member a filter matched; it is refused,
  // whatever its filter, and the filter is never read.
  if (body.onlySelected !== true) return errorResponse(PICKED_PEOPLE_ONLY, 400)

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

  let recipients: CampaignRecipient[] = []

  // The members picked by hand, read in chunks: D1 binds at most 100 values to one statement.
  const picked = [...new Set(body.includeMemberIds ?? [])]
  for (let i = 0; i < picked.length; i += PICKED_CHUNK) {
    const chunk = picked.slice(i, i + PICKED_CHUNK)
    const { results } = await context.env.DB.prepare(
      `SELECT id, email, full_name FROM members WHERE id IN (${chunk.map(() => '?').join(', ')})`,
    ).bind(...chunk).all<ResolvedRecipient>()
    recipients = [...recipients, ...(results ?? [])]
  }

  // Addresses typed in by hand. An address that already belongs to someone
  // on the list is skipped rather than emailed twice.
  const typed = typedAddresses(body.extraEmails)
  if ('error' in typed) return errorResponse(typed.error, 400)
  const extras = typed.extras
  const onList = new Set(recipients.map((r) => r.email.trim().toLowerCase()))
  for (const email of extras) {
    if (onList.has(email)) continue
    onList.add(email)
    recipients.push({ id: null, email, full_name: email })
  }

  if (recipients.length === 0) return errorResponse('Add at least one person to send to', 400)

  const campaignId = `campaign-${Date.now().toString(36)}`

  // filter_json keeps a record of how the people were chosen, in the shape the history has always stored: picked
  // by hand, none taken off a filter.
  const auditFilter = {
    excludedCount: 0,
    manuallyAddedCount: picked.length,
    onlySelected: true,
    typedInCount: extras.length,
  }

  if (sendAt === null) {
    await context.env.DB.prepare(
      `INSERT INTO email_campaigns (id, subject, body_html, filter_json, total_recipients, created_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
      .bind(campaignId, body.subject.trim(), body.bodyHtml, JSON.stringify(auditFilter), recipients.length, authResult.member.id)
      .run()
  } else {
    // Written inert: 'failed' with completed_at set, which neither the sweep nor the worker reads, and which reads as a
    // send that did not go. activateStatements below makes it wait for its time once every recipient row is written.
    await context.env.DB.prepare(
      `INSERT INTO email_campaigns (id, subject, body_html, filter_json, total_recipients, created_by, status, send_at, scheduled_by, scheduled_at, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
    )
      .bind(campaignId, body.subject.trim(), body.bodyHtml, JSON.stringify(auditFilter), recipients.length, authResult.member.id, WAITING_STATUS, sendAt, authResult.member.id)
      .run()
  }

  // Batch-insert recipient rows. D1 batch() caps around ~100 statements per
  // call in practice — chunk to be safe at ~600+ scale.
  const CHUNK = 80
  for (let i = 0; i < recipients.length; i += CHUNK) {
    const chunk = recipients.slice(i, i + CHUNK)
    await context.env.DB.batch(
      chunk.map((r, j) =>
        context.env.DB.prepare(
          `INSERT INTO email_campaign_recipients (id, campaign_id, member_id, email) VALUES (?, ?, ?, ?)`,
        ).bind(`rcpt-${campaignId}-${r.id ?? `ext-${i + j}`}`, campaignId, r.id, r.email),
      ),
    )
  }

  if (sendAt !== null) {
    await context.env.DB.batch(
      activateStatements(context.env.DB, { id: campaignId, actor: authResult.member, subject: body.subject.trim(), sendAt, recipients: recipients.length }),
    )
    return jsonResponse({ campaignId, totalRecipients: recipients.length, status: 'scheduled', sendAt }, 201)
  }

  // Respond immediately; sending happens in the background so this request
  // does not block on hundreds of sequential Resend calls. drainCampaign
  // works to a deadline rather than to completion — anything it does not
  // reach is finished by the cron sweep, which is also what rescues this
  // campaign if the isolate running the waitUntil is evicted.
  await recordAdminAction(context.env.DB, authResult.member, {
    action: 'group_email_sent',
    targetLabel: body.subject.trim(),
    detail: { campaign_id: campaignId, recipients: recipients.length },
  })

  context.waitUntil(drainCampaign(context.env, campaignId))

  return jsonResponse(
    { campaignId, totalRecipients: recipients.length, status: 'sending' },
    201,
  )
}