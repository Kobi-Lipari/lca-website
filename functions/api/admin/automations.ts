// functions/api/admin/automations.ts
//
// GET /api/admin/automations: the health of the scheduled jobs (WS08, adminHome), one row per job that has recorded
// a run in automation_runs, with its last run, its outcome and whether it needs a look. Let in as the admin
// screens are. Never cached. Its contract is automationsResponseSchema in domain/contracts/adminHome.ts.
import type { Env } from '../../types'
import type { AutomationsResponse } from '../../../domain/contracts/adminHome'
import { isResponse, requireAdminView } from '../../utils/auth'
import { loadAutomationHealth } from '../../utils/admin/health'
import { handleOptions, jsonResponse } from '../../utils/response'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authed = await requireAdminView(context.request, context.env)
  if (isResponse(authed)) return authed
  const jobs = await loadAutomationHealth(context.env.DB)
  const answer: AutomationsResponse = { jobs, needLook: jobs.filter((j) => j.needsLook).length }
  return jsonResponse(answer, 200, { 'Cache-Control': 'private, no-store' })
}
