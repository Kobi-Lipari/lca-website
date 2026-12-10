// functions/api/admin/summary.ts
//
// GET /api/admin/summary: the counts WS13's Admin row shows (WS08, adminHome): how many rows wait in Needs
// attention and how many automations need a look. LCA admins only, with a second factor: a person with no
// second factor gets requireAdmin's 403 and no counts. Never cached. Its contract is adminSummaryResponseSchema in
// domain/contracts/adminHome.ts.
import type { Env } from '../../types'
import type { AdminSummaryResponse } from '../../../domain/contracts/adminHome'
import { isResponse, requireAdmin } from '../../utils/auth'
import { loadAutomationHealth, queueRowsOf } from '../../utils/admin/health'
import { loadQueue } from '../../utils/admin/queue'
import { handleOptions, jsonResponse } from '../../utils/response'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authed = await requireAdmin(context.request, context.env)
  if (isResponse(authed)) return authed
  const health = await loadAutomationHealth(context.env.DB)
  const items = await loadQueue(context.env.DB, { eventReports: true, automations: queueRowsOf(health) })
  const answer: AdminSummaryResponse = {
    needsAttention: items.length,
    automationsNeedLook: health.filter((h) => h.needsLook).length,
  }
  return jsonResponse(answer, 200, { 'Cache-Control': 'private, no-store' })
}
