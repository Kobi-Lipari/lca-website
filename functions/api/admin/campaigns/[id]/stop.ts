// functions/api/admin/campaigns/[id]/stop.ts
//
// POST /api/admin/campaigns/{id}/stop: stops one Group email campaign that is
// sending, for the people requireListMailer admits (the guard of POST
// /api/admin/campaigns since decision 110), so a sender who sees a mistake in
// the first minutes can stop what has not gone. The Media manager seat's
// holder may stop only their own letter to chosen people, as SEAT_SEES keeps
// them to their own in the history (functions/utils/admin/chosenPeople.ts);
// another person's answers 404, as one that is not there. Its contract is in
// domain/contracts/mail.ts.
// The guard answers first; then 409 in words while the mail engine's rules
// are off (engineRulesOn() in functions/utils/mail/rules.ts), since the
// sender's old path does not mark a row before its send and a stop could not
// keep a row from going; then 404 for no Group email campaign by that id (a
// newsletter's send is stopped from its own page); then 409 in words when it
// is not sending; then stopGroupCampaign (functions/utils/admin/campaigns.ts):
// the untried rows are failed with "Not sent: the send was stopped." and the
// campaign is closed, while a row already marked sending is left to its run.
// It answers 200 { stopped, sent }: the rows the stop kept from going, and how
// many had been sent before it. Logged as 'group_email_send_stopped', which
// the activity log reads as "Stopped a group email", with the campaign's id
// and both counts.
import type { Env } from '../../../../types'
import type { GroupEmailStopResponse } from '../../../../../domain/contracts/mail'
import { recordAdminAction } from '../../../../utils/admin/audit'
import { NOT_SENDING_WORDS, STOP_NEEDS_RULES_WORDS, stopGroupCampaign } from '../../../../utils/admin/campaigns'
import { SEAT_SEES, sendsAsSeatOnly } from '../../../../utils/admin/chosenPeople'
import { isResponse, requireListMailer } from '../../../../utils/auth'
import { engineRulesOn } from '../../../../utils/mail/rules'
import { errorResponse, handleOptions, jsonResponse } from '../../../../utils/response'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const authResult = await requireListMailer(context.request, context.env)
  if (isResponse(authResult)) return authResult
  if (!engineRulesOn()) return errorResponse(STOP_NEEDS_RULES_WORDS, 409)

  const db = context.env.DB
  const campaignId = context.params.id as string
  // With list_id IS NULL, SEAT_SEES leaves the seat's holder their own letters alone.
  const seatOnly = await sendsAsSeatOnly(db, authResult.member)
  const campaign = await db
    .prepare(`SELECT subject, status FROM email_campaigns WHERE id = ? AND list_id IS NULL${seatOnly ? ` AND ${SEAT_SEES}` : ''}`)
    .bind(campaignId, ...(seatOnly ? [authResult.member.id] : []))
    .first<{ subject: string; status: string }>()
  if (!campaign) return errorResponse('Campaign not found', 404)
  if (campaign.status !== 'sending') return errorResponse(NOT_SENDING_WORDS, 409)

  // Closed between the read and the stop, by its last run, another stop or the sweep's give-up.
  const done = await stopGroupCampaign(db, campaignId)
  if (done === null) return errorResponse(NOT_SENDING_WORDS, 409)

  await recordAdminAction(db, authResult.member, {
    action: 'group_email_send_stopped',
    targetLabel: campaign.subject,
    detail: { campaign_id: campaignId, stopped: done.stopped, sent: done.sent },
  })

  const body: GroupEmailStopResponse = { stopped: done.stopped, sent: done.sent }
  return jsonResponse(body)
}
