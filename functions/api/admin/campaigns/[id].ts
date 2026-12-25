// functions/api/admin/campaigns/[id].ts
import type { Env } from '../../../types'
import { isResponse, requireListMailer } from '../../../utils/auth'
import { SEAT_SEES, sendsAsSeatOnly } from '../../../utils/admin/chosenPeople'
import { errorResponse, handleOptions, jsonResponse } from '../../../utils/response'
import { maskAddress } from '../../../../domain/mail/address'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authResult = await requireListMailer(context.request, context.env)
  if (isResponse(authResult)) return authResult

  const campaignId = context.params.id as string
  // The Media manager seat's holder reads a list send or their own letter to chosen people; another person's letter
  // answers as one that is not there (decision 109).
  const seatOnly = await sendsAsSeatOnly(context.env.DB, authResult.member)

  // The columns named one by one, in table order, so the answer keeps its shape when a migration adds a column
  // (0060's list_id and skipped_count are not shown here yet).
  const campaign = await context.env.DB.prepare(
    `SELECT id, subject, body_html, filter_json, total_recipients, sent_count, failed_count, status, created_by,
            created_at, completed_at
       FROM email_campaigns WHERE id = ?${seatOnly ? ` AND ${SEAT_SEES}` : ''}`,
  )
    .bind(campaignId, ...(seatOnly ? [authResult.member.id] : []))
    .first()

  if (!campaign) return errorResponse('Campaign not found', 404)

  const failedRecipients = await context.env.DB.prepare(
    `SELECT email, error FROM email_campaign_recipients WHERE campaign_id = ? AND status = 'failed' LIMIT 20`,
  )
    .bind(campaignId)
    .all()

  // The seat's holder picks people by name and is shown no address: theirs are masked.
  const failed = ((failedRecipients.results ?? []) as Array<{ email: string; error: string | null }>)
    .map((r) => (seatOnly ? { ...r, email: maskAddress(r.email) } : r))
  return jsonResponse({ campaign, failedRecipients: failed })
}