// functions/api/admin/manual-events/[id]/approve.ts
// POST: an LCA admin approves a tournament a club rep added, so it shows on the public lists. Admin only (second
// factor required); audited. Approving twice changes nothing.
import type { Env } from '../../../../types'
import { isResponse, requireAdmin } from '../../../../utils/auth'
import { errorResponse, handleOptions, jsonResponse } from '../../../../utils/response'
import { recordAdminAction } from '../../../../utils/admin/audit'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const authed = await requireAdmin(context.request, context.env)
  if (isResponse(authed)) return authed
  const id = String(context.params.id)
  const row = await context.env.DB.prepare('SELECT id, name, reviewed_at FROM manual_events WHERE id = ?').bind(id).first<{ id: string; name: string; reviewed_at: string | null }>()
  if (!row) return errorResponse('Event not found', 404)
  if (!row.reviewed_at) {
    await context.env.DB.prepare("UPDATE manual_events SET reviewed_at = datetime('now'), reviewed_by = ? WHERE id = ? AND reviewed_at IS NULL").bind(authed.member.id, id).run()
    await recordAdminAction(context.env.DB, authed.member, { action: 'manual_event_approve', targetLabel: row.name, detail: { id } })
  }
  return jsonResponse({ ok: true })
}
