// functions/api/admin/queue.ts
//
// GET /api/admin/queue: the merged Needs attention queue (WS08, adminHome), every source in one list, oldest first,
// with how many each source holds. Let in as the admin screens are: an LCA admin with a second factor, and the
// view-only roles in today's Admin. An event report is for LCA admins alone. Never cached: it is a person's own
// view of work waiting. Its contract is queueResponseSchema in domain/contracts/adminHome.ts.
import type { Env } from '../../types'
import type { QueueResponse } from '../../../domain/contracts/adminHome'
import { isResponse, requireAdminView } from '../../utils/auth'
import { loadAutomationHealth, queueRowsOf } from '../../utils/admin/health'
import { countByKind, loadQueue } from '../../utils/admin/queue'
import { handleOptions, jsonResponse } from '../../utils/response'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authed = await requireAdminView(context.request, context.env)
  if (isResponse(authed)) return authed

  const health = await loadAutomationHealth(context.env.DB)
  const items = await loadQueue(context.env.DB, {
    eventReports: authed.member.role === 'lca_admin',
    automations: queueRowsOf(health),
  })
  const answer: QueueResponse = { items, total: items.length, counts: countByKind(items) }
  return jsonResponse(answer, 200, { 'Cache-Control': 'private, no-store' })
}
