// functions/api/admin/automations/[id]/seen.ts
//
// POST /api/admin/automations/:id/seen: marks a failed or partial run seen (WS08, adminHome), so it leaves Needs
// attention and the automations card stops heading "needs a look". LCA admins only, with a second factor; audited.
// A run that is not there answers 404, and one already seen answers as marked. Its contracts are
// automationSeenRequestSchema and automationSeenResponseSchema in domain/contracts/adminHome.ts.
import type { Env } from '../../../../types'
import type { AutomationSeenResponse } from '../../../../../domain/contracts/adminHome'
import { recordAdminAction } from '../../../../utils/admin/audit'
import { isResponse, requireAdmin } from '../../../../utils/auth'
import { errorResponse, handleOptions, jsonResponse } from '../../../../utils/response'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env, 'id'> = async (context) => {
  const authed = await requireAdmin(context.request, context.env)
  if (isResponse(authed)) return authed
  const runId = Number(context.params.id)
  if (!Number.isSafeInteger(runId) || runId < 1) return errorResponse('Run not found', 404)
  const run = await context.env.DB.prepare('SELECT id, job, seen_at FROM automation_runs WHERE id = ?').bind(runId).first<{ id: number; job: string; seen_at: string | null }>()
  if (!run) return errorResponse('Run not found', 404)
  if (run.seen_at === null) {
    await context.env.DB.prepare("UPDATE automation_runs SET seen_at = datetime('now'), seen_by = ? WHERE id = ? AND seen_at IS NULL").bind(authed.member.id, runId).run()
    await recordAdminAction(context.env.DB, authed.member, { action: 'automation_seen', targetLabel: run.job, detail: { runId } })
  }
  const answer: AutomationSeenResponse = { runId, seen: true }
  return jsonResponse(answer)
}
