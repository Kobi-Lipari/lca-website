// functions/api/admin/control-room.ts
//
// GET /api/admin/control-room (and POST, at the end of this file, to run a job by hand): the health of the site's parts and the wellness of the association (controlRoom), for
// Admin. Answers 404 while CONTROL_ROOM_ON is unset, before reading who asks. Let in as the admin screens are: an
// LCA admin with a second sign-in step, and the roles that look only; who holds admin is sent to the LCA admin
// alone. It reads, with one piece of tidying: a change set to happen later whose time has come, and which already
// counts, is written into its setting with its log line. Never cached. Its contract is
// controlRoomResponseSchema in domain/contracts/controlRoom.ts.
import type { Env } from '../../types'
import type { ControlRoomResponse } from '../../../domain/contracts/controlRoom'
import { controlRoomRunRequestSchema, type ControlRoomRunResponse } from '../../../domain/contracts/controlRoom'
import { recordAdminAction } from '../../utils/admin/audit'
import { JOB_RUN_ACTION, isRunnableJob, runJobByHand } from '../../utils/admin/jobRuns'
import { isResponse, requireAdmin, requireAdminView } from '../../utils/auth'
import { loadAdminHolders, secondStepReader } from '../../utils/admin/adminHolders'
import { applyDueSchedules } from '../../utils/admin/scheduledChanges'
import { loadControls, loadHealth, loadWellness, stored } from '../../utils/admin/controlRoom'
import { CONTROL_ROOM_ON, JOB_RUNS_ON } from '../../utils/admin/controlRoomSwitch'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../utils/response'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  if (!CONTROL_ROOM_ON) return errorResponse('Not found', 404)
  const authed = await requireAdminView(context.request, context.env)
  if (isResponse(authed)) return authed
  // Who holds admin names people, so it is read for an LCA admin alone; a list that cannot be read is left out.
  const holders = authed.member.role === 'lca_admin' ? await loadAdminHolders(context.env.DB, secondStepReader(context.env)).catch(() => null) : null
  // Changes set to happen later whose time has come are written and logged before the page is read.
  await applyDueSchedules(context.env.DB).catch(() => 0)
  const now = Date.now()
  const [health, wellness, controls] = await Promise.all([loadHealth(context.env.DB, now), loadWellness(context.env.DB, now), loadControls(context.env.DB, holders)])
  const answer: ControlRoomResponse = { checkedAt: stored(now), health, wellness, controls }
  return jsonResponse(answer, 200, { 'Cache-Control': 'private, no-store' })
}

export const UNKNOWN_JOB_WORDS = 'That job cannot be run by hand.'

/**
 * POST /api/admin/control-room { action: 'run_job', job }: runs one listed job now (jobRuns). Answers 404 while
 * CONTROL_ROOM_ON or JOB_RUNS_ON is unset, before reading who asks. An LCA admin with the second sign-in step only: a
 * role that looks only is refused. A job that is not on the list is refused and nothing runs. The run is recorded like
 * any other, and one line goes in the activity log naming who pressed it, the job and how it went.
 */
export const onRequestPost: PagesFunction<Env> = async (context) => {
  if (!CONTROL_ROOM_ON || !JOB_RUNS_ON) return errorResponse('Not found', 404)
  const authed = await requireAdmin(context.request, context.env)
  if (isResponse(authed)) return authed
  const body = await parseBody(context.request, controlRoomRunRequestSchema)
  if (body instanceof Response) return body
  if (!isRunnableJob(body.job)) return errorResponse(UNKNOWN_JOB_WORDS, 400)

  // Handed to waitUntil as well as awaited, so a run the admin leaves still finishes.
  const run = runJobByHand(context.env, body.job)
  context.waitUntil(run)
  const done: ControlRoomRunResponse = await run
  await recordAdminAction(context.env.DB, authed.member, { action: JOB_RUN_ACTION, targetLabel: done.label, detail: { job: done.job, outcome: done.outcome, detail: done.detail } })
  return jsonResponse(done, 200, { 'Cache-Control': 'no-store' })
}
