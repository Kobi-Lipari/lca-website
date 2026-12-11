// functions/api/admin/manual-events.ts
//
// GET: the external tournaments added by hand (an admin sees all; a club
// rep sees the ones they added). POST: add one. Audit logged.
import type { Env } from '../../types'
import { isResponse } from '../../utils/auth'
import { errorResponse, handleOptions, jsonResponse, parseJsonBody } from '../../utils/response'
import { recordAdminAction } from '../../utils/admin/audit'
import { requireManualEventEditor } from '../../utils/events/manualAuth'
import { validateManualEvent } from '../../../domain/events/manual'
import { MANUAL_ID_PREFIX } from '../../utils/events/external'
import { freeManualSlug } from '../../utils/events/manualSlug'

/** The most upcoming entries one club rep keeps at a time. */
export const MANUAL_EVENT_CAP = 20
export const MANUAL_CAP_WORDS = `You already have ${MANUAL_EVENT_CAP} upcoming tournaments listed. Remove one that has passed or ask an LCA admin to add more.`

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authed = await requireManualEventEditor(context.request, context.env)
  if (isResponse(authed)) return authed
  const own = authed.scope.kind === 'all' ? '' : 'WHERE e.created_by = ?'
  const stmt = context.env.DB.prepare(`SELECT e.id, e.name, e.start_date, e.end_date, e.organizer, e.city, e.state, e.venue, e.rating_system,
      e.eligibility, e.contact, e.link, e.created_by, e.created_at, e.reviewed_at, m.full_name AS created_by_name
      FROM manual_events e LEFT JOIN members m ON m.id = e.created_by ${own} ORDER BY e.start_date DESC, e.id ASC`)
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
  const admin = authed.scope.kind === 'all'
  if (!admin) {
    // A club rep keeps at most this many upcoming entries; the admin's own are not counted.
    const mine = await context.env.DB.prepare(
      "SELECT COUNT(*) AS n FROM manual_events WHERE created_by = ? AND COALESCE(end_date, start_date) >= date('now')",
    ).bind(authed.member.id).first<{ n: number }>()
    if ((mine?.n ?? 0) >= MANUAL_EVENT_CAP) return errorResponse(MANUAL_CAP_WORDS, 409)
  }
  const id = `${MANUAL_ID_PREFIX}${crypto.randomUUID()}`
  const slug = await freeManualSlug(context.env.DB, v.name, v.start_date)
  await context.env.DB.prepare(
    `INSERT INTO manual_events (id, name, start_date, end_date, organizer, city, state, venue, rating_system, eligibility, contact, link, created_by, slug, reviewed_at, reviewed_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${admin ? "datetime('now')" : 'NULL'}, ?)`,
  ).bind(id, v.name, v.start_date, v.end_date, v.organizer, v.city, v.state, v.venue, v.rating_system, v.eligibility, v.contact, v.link, authed.member.id, slug, admin ? authed.member.id : null).run()
  await recordAdminAction(context.env.DB, authed.member, { action: 'manual_event_add', targetLabel: v.name, detail: { id, start_date: v.start_date, state: v.state, reviewed: admin } })
  return jsonResponse({ event: { id, ...v }, reviewed: admin }, 201)
}
