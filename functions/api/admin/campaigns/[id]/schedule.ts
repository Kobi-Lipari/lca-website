// functions/api/admin/campaigns/[id]/schedule.ts
//
// PUT and DELETE /api/admin/campaigns/:id/schedule: a letter to chosen
// people given a time by POST /api/admin/campaigns (migration 0090), by the
// id the POST answered with (scheduleId, a row of email_campaign_schedules),
// its time changed or the letter stopped before it goes, for the people
// requireListMailer admits, the guard of the POST that made it since decision
// 110. The Media manager seat's holder acts only on a letter they wrote
// (created_by); another person's answers 404 in the words of a letter that is
// not there, as GET campaigns/[id] answers it (decision 109). Their contracts are in
// domain/contracts/campaigns.ts. Both close CLOSE_MINUTES before the time,
// as the newsletter's letter closes, and each refusal is in words with
// nothing written.
//
// - PUT { sendAt } gives the letter a new time, send_at's own text, checked
//   by checkSendAt as the POST checks it, and only while MAIL_LATER_ON is
//   set. The person becomes the one who scheduled it, as the newsletter's
//   rule 23 has it. One group_email_time_changed activity row, written in the
//   change's own batch only when the change changed the row; the same time
//   again changes nothing and writes none. A new time is refused 409 as the
//   same email twice, by send now's rule and in its words (repeatWords in
//   functions/utils/admin/campaignLater.ts). 200 { scheduleId, status,
//   changed, schedule }.
// - DELETE is "Stop it": the letter becomes 'stopped' and is never sent,
//   with group_email_unscheduled written the same way, naming the time the
//   letter held when it was stopped, even one changed a moment before. It
//   works whatever MAIL_LATER_ON says, so a letter can always be stopped.
//   200 { scheduleId, status, heldReason, notSent }.
// 404 for no such letter; 409 for one that no longer waits for its time
// (sent, stopped or held already), or one closed for changes, or a time
// changed by someone else between the read and the write.
import type { Env } from '../../../../types'
import { CLOSE_MINUTES, checkSendAt, sendAtWords } from '../../../../../domain/mail/sendLater'
import {
  campaignScheduleRequestSchema,
  type CampaignScheduleResponse,
  type CampaignStoppedResponse,
} from '../../../../../domain/contracts/campaigns'
import { isResponse, requireListMailer } from '../../../../utils/auth'
import { sendsAsSeatOnly } from '../../../../utils/admin/chosenPeople'
import { STOPPED_WORDS } from '../../../../utils/admin/campaigns'
import { changeCampaignTime, stopCampaign } from '../../../../utils/admin/campaignLater'
import { MAIL_LATER_ON } from '../../../../utils/mail/switches'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../../../utils/response'

/** The words of each refusal. */
/** A letter that is not there, or another person's to the Media manager seat's holder, in the words GET campaigns/[id] answers. */
export const NOT_FOUND = 'Campaign not found'
export const CHANGE_SWITCHED_OFF = 'Sending later is turned off, so the time was not changed. Stop it, or send it again now.'
export const CHANGE_NOT_SCHEDULED = 'This email is no longer waiting for its time, so its time was not changed.'
export const STOP_NOT_SCHEDULED = 'This email is no longer waiting for its time, so there was nothing to stop.'
export const CHANGE_LOST = 'Someone changed this email\'s time after you opened it, so yours was not saved. Look at it again, then try again.'
export const STOP_LOST = 'Someone changed this email after you opened it, so it was not stopped. Look at it again, then try again.'

/** A change or a stop refused because the letter has closed, naming its time and when it closed, in Central. */
export function closedWords(sendAt: string, asked: 'change' | 'stop'): string {
  const words = sendAtWords(sendAt)
  const what = asked === 'change' ? 'its time was not changed' : 'it was not stopped'
  if (!words) return `It closed for changes ${CLOSE_MINUTES} minutes before its time, so ${what}.`
  return `It is set for ${words.when} and closed for changes at ${words.closes}, so ${what}.`
}

/**
 * Whether the person may act on this letter: anyone the guard admits, but the Media manager seat's holder only on a
 * letter they wrote (decision 109), so another person's answers as one that is not there.
 */
async function mayActOn(db: D1Database, member: { id: string; role: string }, scheduleId: string): Promise<boolean> {
  if (!(await sendsAsSeatOnly(db, member))) return true
  const own = await db.prepare('SELECT 1 AS own FROM email_campaign_schedules WHERE id = ?1 AND created_by = ?2').bind(scheduleId, member.id).first()
  return own !== null
}

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPut: PagesFunction<Env> = async (context) => {
  const authed = await requireListMailer(context.request, context.env)
  if (isResponse(authed)) return authed
  const scheduleId = context.params.id as string
  if (!(await mayActOn(context.env.DB, authed.member, scheduleId))) return errorResponse(NOT_FOUND, 404)
  const asked = await parseBody(context.request, campaignScheduleRequestSchema)
  if (asked instanceof Response) return asked
  if (!MAIL_LATER_ON) return errorResponse(CHANGE_SWITCHED_OFF, 400)
  const checked = checkSendAt(asked.sendAt, Date.now())
  if (!checked.ok) return errorResponse(checked.words, 400)

  const result = await changeCampaignTime(context.env.DB, { id: scheduleId, sendAt: checked.sendAt, actor: authed.member })
  if ('notFound' in result) return errorResponse(NOT_FOUND, 404)
  if ('notScheduled' in result) return errorResponse(CHANGE_NOT_SCHEDULED, 409)
  if ('closed' in result) return errorResponse(closedWords(result.closed, 'change'), 409)
  if ('lost' in result) return errorResponse(CHANGE_LOST, 409)
  if ('repeat' in result) return errorResponse(result.repeat, 409)
  const changed = 'changed' in result
  const body: CampaignScheduleResponse = { scheduleId, status: 'scheduled', changed, schedule: changed ? result.changed : result.unchanged }
  return jsonResponse(body)
}

export const onRequestDelete: PagesFunction<Env> = async (context) => {
  const authed = await requireListMailer(context.request, context.env)
  if (isResponse(authed)) return authed

  const scheduleId = context.params.id as string
  if (!(await mayActOn(context.env.DB, authed.member, scheduleId))) return errorResponse(NOT_FOUND, 404)
  const result = await stopCampaign(context.env.DB, { id: scheduleId, actor: authed.member })
  if ('notFound' in result) return errorResponse(NOT_FOUND, 404)
  if ('notScheduled' in result) return errorResponse(STOP_NOT_SCHEDULED, 409)
  if ('closed' in result) return errorResponse(closedWords(result.closed, 'stop'), 409)
  if ('lost' in result) return errorResponse(STOP_LOST, 409)
  const body: CampaignStoppedResponse = { scheduleId, status: 'stopped', heldReason: STOPPED_WORDS, notSent: result.stopped.notSent }
  return jsonResponse(body)
}
