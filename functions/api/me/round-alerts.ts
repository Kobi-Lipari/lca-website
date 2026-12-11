// functions/api/me/round-alerts.ts
//
// GET and PUT /api/me/round-alerts (WS07): the signed-in person's round email switches, one for each entry they get
// the emails for, their own and each child's they act for (the profile whose guardian is them). The event page's
// round alerts card and My LCA read and change them. Contracts are in domain/contracts/liveAlerts.ts.
//
// A registered player is opted in at entry, so no row means on; switching off writes one row for that entry and
// that person, and a guardian switching off one child's entry leaves the other child's on. Refused with 403 while
// ROUND_ALERTS_ON is unset, and answered as nothing to switch while the switch tables are not there yet (an empty
// list; a PUT is then 503 in words). Private, no-store.
import type { Env } from '../../types'
import { isResponse, requireAuthedMember } from '../../utils/auth'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../utils/response'
import { guarded, mayChangeSwitch, readSwitches, writeSwitch } from '../../utils/live/alertsDb'
import { ROUND_ALERTS_ON } from '../../utils/live/alerts'
import { roundAlertsRequestSchema, type RoundAlertsResponse } from '../../../domain/contracts/liveAlerts'

const NO_STORE = { 'Cache-Control': 'private, no-store' }

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed
  if (!ROUND_ALERTS_ON) return errorResponse('Not available yet.', 403)
  const read = await guarded(() => readSwitches(context.env.DB, authed.member.id))
  const body: RoundAlertsResponse = { alerts: read.missing ? [] : read.value }
  return jsonResponse(body, 200, NO_STORE)
}

export const onRequestPut: PagesFunction<Env> = async (context) => {
  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed
  if (!ROUND_ALERTS_ON) return errorResponse('Not available yet.', 403)
  const body = await parseBody(context.request, roundAlertsRequestSchema)
  if (isResponse(body)) return body
  const db = context.env.DB
  const done = await guarded(async () => {
    if (!(await mayChangeSwitch(db, authed.member.id, body.registrationId))) return false
    await writeSwitch(db, authed.member.id, body.registrationId, body.on)
    return true
  })
  if (done.missing) return errorResponse("We can't save this right now.", 503)
  if (!done.value) return errorResponse('That entry is not yours to change.', 403)
  const read = await guarded(() => readSwitches(db, authed.member.id))
  const answer: RoundAlertsResponse = { alerts: read.missing ? [] : read.value }
  return jsonResponse(answer, 200, NO_STORE)
}
