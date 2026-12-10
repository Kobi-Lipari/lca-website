// functions/api/admin/manual-events.ts
//
// GET: the external tournaments added by hand (an admin sees all; a club
// rep sees the ones they added). POST: add one. Audit logged.
import type { Env } from '../../types'
import { isResponse } from '../../utils/auth'
import { handleOptions, jsonResponse, parseJsonBody } from '../../utils/response'
import { recordAdminAction } from '../../utils/admin/audit'
import { requireManualEventEditor } from '../../utils/events/manualAuth'
import { validateManualEvent } from '../../../domain/events/manual'
import { MANUAL_ID_PREFIX } from '../../utils/events/external'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authed = await requireManualEventEditor(context.request, context.env)
  if (isResponse(authed)) return authed
  const own = authed.scope.kind === 'all' ? '' : 'WHERE created_by = ?'
  const stmt = context.env.DB.prepare(`SELECT id, name, start_date, end_date, organizer, city, state, venue, rating_system,
      eligibility, contact, link, created_by, created_at FROM manual_events ${own} ORDER BY start_date DESC, id ASC`)
  const { results } = await (own ? stmt.bind(authed.member.id) : stmt).all()
  return jsonResponse({ events: results ?? [], scope: authed.scope })
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const authed = await requireManualEventEditor(context.request, context.env)
  if (isResponse(authed)) return authed
  const body = await parseJsonBody<Record<string, unknown>>(context.request)
  const checked = validateManualEvent(body, authed.scope)
  if (!checked.ok) return jsonResponse({ error: 'Some fields need attention.', errors: checked.errors }, 400)
  const v = checked.value
  const id = `${MANUAL_ID_PREFIX}${crypto.randomUUID()}`
  await context.env.DB.prepare(
    `INSERT INTO manual_events (id, name, start_date, end_date, organizer, city, state, venue, rating_system, eligibility, contact, link, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(id, v.name, v.start_date, v.end_date, v.organizer, v.city, v.state, v.venue, v.rating_system, v.eligibility, v.contact, v.link, authed.member.id).run()
  await recordAdminAction(context.env.DB, authed.member, { action: 'manual_event_add', targetLabel: v.name, detail: { id, start_date: v.start_date, state: v.state } })
  return jsonResponse({ event: { id, ...v } }, 201)
}
