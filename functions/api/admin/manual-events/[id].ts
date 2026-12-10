// functions/api/admin/manual-events/[id].ts
// PUT: change one manually added tournament. DELETE: remove it. A club rep
// can change or remove only what they added; an admin any. Audit logged.
import type { Env } from '../../../types'
import { isResponse } from '../../../utils/auth'
import { errorResponse, handleOptions, jsonResponse, parseJsonBody } from '../../../utils/response'
import { recordAdminAction } from '../../../utils/admin/audit'
import { requireManualEventEditor } from '../../../utils/events/manualAuth'
import { validateManualEvent } from '../../../../domain/events/manual'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

async function findOwned(context: Parameters<PagesFunction<Env>>[0], scopeAll: boolean, memberId: string) {
  const id = String(context.params.id)
  const row = await context.env.DB.prepare('SELECT id, name, created_by FROM manual_events WHERE id = ?').bind(id).first<{ id: string; name: string; created_by: string | null }>()
  if (!row) return { error: errorResponse('Event not found', 404) }
  if (!scopeAll && row.created_by !== memberId) return { error: errorResponse('Forbidden', 403) }
  return { row }
}

export const onRequestPut: PagesFunction<Env> = async (context) => {
  const authed = await requireManualEventEditor(context.request, context.env)
  if (isResponse(authed)) return authed
  const found = await findOwned(context, authed.scope.kind === 'all', authed.member.id)
  if (found.error) return found.error
  const body = await parseJsonBody<Record<string, unknown>>(context.request)
  const checked = validateManualEvent(body, authed.scope)
  if (!checked.ok) return jsonResponse({ error: 'Some fields need attention.', errors: checked.errors }, 400)
  const v = checked.value
  // An admin's save is a review; a rep's change takes the approval back, so an approved card cannot be swapped for another.
  const admin = authed.scope.kind === 'all'
  await context.env.DB.prepare(
    `UPDATE manual_events SET name = ?, start_date = ?, end_date = ?, organizer = ?, city = ?, state = ?, venue = ?,
       rating_system = ?, eligibility = ?, contact = ?, link = ?, updated_at = datetime('now'),
       reviewed_at = ${admin ? "datetime('now')" : 'NULL'}, reviewed_by = ? WHERE id = ?`,
  ).bind(v.name, v.start_date, v.end_date, v.organizer, v.city, v.state, v.venue, v.rating_system, v.eligibility, v.contact, v.link, admin ? authed.member.id : null, found.row.id).run()
  await recordAdminAction(context.env.DB, authed.member, { action: 'manual_event_edit', targetLabel: v.name, detail: { id: found.row.id } })
  return jsonResponse({ event: { id: found.row.id, ...v }, reviewed: admin })
}

export const onRequestDelete: PagesFunction<Env> = async (context) => {
  const authed = await requireManualEventEditor(context.request, context.env)
  if (isResponse(authed)) return authed
  const found = await findOwned(context, authed.scope.kind === 'all', authed.member.id)
  if (found.error) return found.error
  await context.env.DB.prepare('DELETE FROM manual_events WHERE id = ?').bind(found.row.id).run()
  await context.env.DB.prepare('DELETE FROM event_merge_overrides WHERE pair_key LIKE ? OR pair_key LIKE ?').bind(`${found.row.id}|%`, `%|${found.row.id}`).run()
  await recordAdminAction(context.env.DB, authed.member, { action: 'manual_event_remove', targetLabel: found.row.name, detail: { id: found.row.id } })
  return jsonResponse({ ok: true })
}
