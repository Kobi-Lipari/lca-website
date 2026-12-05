// functions/api/admin/campaigns.ts
import type { Env } from '../../types'
import { isResponse, requireListMailer } from '../../utils/auth'
import { SEAT_SEES, SEAT_TYPED_REFUSED, sendsAsSeatOnly } from '../../utils/admin/chosenPeople'
import { drainCampaign, onePickedPerAddress, PICKED_PEOPLE_ONLY, typedAddresses, type CampaignFilter, type ResolvedRecipient } from '../../utils/admin/campaigns'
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
}

/** How many picked members one statement reads, under D1's 100 bound values. */
const PICKED_CHUNK = 90

type CampaignRecipient = ResolvedRecipient | { id: null; email: string; full_name: string }

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authResult = await requireListMailer(context.request, context.env)
  if (isResponse(authResult)) return authResult

  // The Media manager seat's holder sees the newsletter's and the announcements' sends and their own letters to chosen
  // people alone (decision 109); everyone else every send, as before.
  const seatOnly = await sendsAsSeatOnly(context.env.DB, authResult.member)
  const { results } = await context.env.DB.prepare(
    `SELECT id, subject, total_recipients, sent_count, failed_count, status, created_at, completed_at
     FROM email_campaigns
     ${seatOnly ? `WHERE ${SEAT_SEES}` : ''}
     ORDER BY created_at DESC
     LIMIT 50`,
  ).bind(...(seatOnly ? [authResult.member.id] : [])).all()

  return jsonResponse({ campaigns: results ?? [] })
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  // The newsletter's senders (decision 110): the Media manager seat's holder too, while MAIL_LISTS_ON is set.
  const authResult = await requireListMailer(context.request, context.env)
  if (isResponse(authResult)) return authResult

  const body = await parseJsonBody<CreateCampaignBody>(context.request)
  if (!body?.subject?.trim() || !body.bodyHtml?.trim()) {
    return errorResponse('subject and bodyHtml are required', 400)
  }

  // Decision 107: Group email sends only to the people picked by hand (includeMemberIds and extraEmails). A request
  // without onlySelected once sent account mail, with no unsubscribe, to every member a filter matched; it is refused,
  // whatever its filter, and the filter is never read.
  if (body.onlySelected !== true) return errorResponse(PICKED_PEOPLE_ONLY, 400)

  // The members picked by hand, read in chunks: D1 binds at most 100 values to one statement.
  const picked = [...new Set(body.includeMemberIds ?? [])]
  let pickedRows: Array<ResolvedRecipient & { guardian_id: string | null }> = []
  for (let i = 0; i < picked.length; i += PICKED_CHUNK) {
    const chunk = picked.slice(i, i + PICKED_CHUNK)
    const { results } = await context.env.DB.prepare(
      `SELECT id, email, full_name, guardian_id FROM members WHERE id IN (${chunk.map(() => '?').join(', ')})`,
    ).bind(...chunk).all<ResolvedRecipient & { guardian_id: string | null }>()
    pickedRows = [...pickedRows, ...(results ?? [])]
  }
  // One copy for each household: a child's profile carries its parent's address.
  const recipients: CampaignRecipient[] = onePickedPerAddress(pickedRows)

  // Addresses typed in by hand. An address that already belongs to someone
  // on the list is skipped rather than emailed twice.
  if (body.extraEmails !== undefined && !Array.isArray(body.extraEmails)) return errorResponse('extraEmails must be a list of addresses', 400)
  const typed = typedAddresses(body.extraEmails)
  if ('error' in typed) return errorResponse(typed.error, 400)
  // Typed addresses stay with the LCA admins and the President seat: the Media manager seat picks members by name.
  if (typed.extras.length > 0 && (await sendsAsSeatOnly(context.env.DB, authResult.member))) {
    return errorResponse(SEAT_TYPED_REFUSED, 403)
  }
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

  await context.env.DB.prepare(
    `INSERT INTO email_campaigns (id, subject, body_html, filter_json, total_recipients, created_by)
     VALUES (?, ?, ?, ?, ?, ?)`,
  )
    .bind(campaignId, body.subject.trim(), body.bodyHtml, JSON.stringify(auditFilter), recipients.length, authResult.member.id)
    .run()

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