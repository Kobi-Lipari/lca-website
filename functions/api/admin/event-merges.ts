// functions/api/admin/event-merges.ts
//
// Admin view of the merged groups of external events, so a wrong merge can
// be split. GET lists each group (the card shown and the records it stands
// for); POST { a, b } says two events are NOT the same; DELETE ?a=&b= undoes
// that. Admin only; audit logged.
import type { Env } from '../../types'
import { isResponse, requireAdmin } from '../../utils/auth'
import { errorResponse, handleOptions, jsonResponse, parseJsonBody } from '../../utils/response'
import { recordAdminAction } from '../../utils/admin/audit'
import { mergedGroups, pairKey, possiblePairs, readManualRows, readNotSame, type ExternalRow } from '../../utils/events/external'
import { EVENT_ID_MAX } from '../../../domain/contracts/selfServe'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

async function feedRows(db: D1Database): Promise<ExternalRow[]> {
  const { results } = await db.prepare(
    `SELECT id, name, start_date, end_date, organizer, city, state, link FROM clearinghouse
     WHERE is_lca = 0 AND start_date >= date('now', '-30 days') ORDER BY start_date ASC, rowid ASC`,
  ).all<ExternalRow>()
  return results ?? []
}

const brief = (r: ExternalRow & { origin: string; created_by?: unknown; reviewed_at?: unknown }) => ({ id: r.id, name: r.name, start_date: r.start_date, city: r.city ?? null, state: r.state ?? null, origin: r.origin as 'feed' | 'manual' })

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authed = await requireAdmin(context.request, context.env)
  if (isResponse(authed)) return authed
  const db = context.env.DB
  const [feed, manual, notSame] = await Promise.all([feedRows(db), readManualRows(db, { includeUnreviewed: true }), readNotSame(db)])
  const groups = mergedGroups(feed, manual, notSame).map((g) => ({ kept: brief(g.kept), merged: g.merged.map(brief) }))
  const possible = possiblePairs(feed, manual, notSame).map(([a, b]) => [brief(a), brief(b)])
  const { results } = await db.prepare('SELECT pair_key, created_at FROM event_merge_overrides ORDER BY created_at DESC').all().catch(() => ({ results: [] }))
  return jsonResponse({ groups, possible, overrides: results ?? [] })
}

async function pairFrom(a: unknown, b: unknown): Promise<[string, string] | null> {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b || a === b || a.length > EVENT_ID_MAX || b.length > EVENT_ID_MAX) return null
  return [a, b]
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const authed = await requireAdmin(context.request, context.env)
  if (isResponse(authed)) return authed
  const body = await parseJsonBody<{ a?: unknown; b?: unknown }>(context.request)
  const pair = await pairFrom(body?.a, body?.b)
  if (!pair) return errorResponse('Name two different events (a and b).', 400)
  const key = pairKey(pair[0], pair[1])
  await context.env.DB.prepare('INSERT OR IGNORE INTO event_merge_overrides (pair_key, created_by) VALUES (?, ?)').bind(key, authed.member.id).run()
  await recordAdminAction(context.env.DB, authed.member, { action: 'event_merge_split', targetLabel: key })
  return jsonResponse({ ok: true, pairKey: key }, 201)
}

export const onRequestDelete: PagesFunction<Env> = async (context) => {
  const authed = await requireAdmin(context.request, context.env)
  if (isResponse(authed)) return authed
  const q = new URL(context.request.url).searchParams
  const pair = await pairFrom(q.get('a'), q.get('b'))
  if (!pair) return errorResponse('Name two different events (a and b).', 400)
  const key = pairKey(pair[0], pair[1])
  await context.env.DB.prepare('DELETE FROM event_merge_overrides WHERE pair_key = ?').bind(key).run()
  await recordAdminAction(context.env.DB, authed.member, { action: 'event_merge_restore', targetLabel: key })
  return jsonResponse({ ok: true })
}
