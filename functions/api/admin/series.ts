// functions/api/admin/series.ts: the Grand Prix series list, for the Admin form (Phase 5, gpSeries).
//   GET the saved list and the events an admin can pick from.
//   PUT the whole list, replacing what was saved; an empty list removes the row.
// LCA admins only (requireAdmin, so a second factor too; the guard answers first, as the media manager's reach sweep
// expects of every Admin handler), then a 404 while the server's switch is off, and one Admin activity row
// per save naming how many series and events, never more. Every event named must exist.
import type { Env } from '../../types'
import { cleanSeriesList } from '../../../domain/series/list'
import { recordAdminAction } from '../../utils/admin/audit'
import { isResponse, requireAdmin } from '../../utils/auth'
import { errorResponse, handleOptions, jsonResponse, parseJsonBody } from '../../utils/response'
import { pickerEvents, readSeriesEntries, saveSeriesEntries, unknownEventIds } from '../../utils/series/list'
import { SERIES_ON } from '../../utils/series/switch'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

const NO_STORE = { 'Cache-Control': 'no-store' }

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authed = await requireAdmin(context.request, context.env)
  if (isResponse(authed)) return authed
  if (!SERIES_ON) return errorResponse('Not found', 404)
  const [series, tournaments] = await Promise.all([readSeriesEntries(context.env.DB), pickerEvents(context.env.DB)])
  return jsonResponse({ series, tournaments }, 200, NO_STORE)
}

export const onRequestPut: PagesFunction<Env> = async (context) => {
  const authed = await requireAdmin(context.request, context.env)
  if (isResponse(authed)) return authed
  if (!SERIES_ON) return errorResponse('Not found', 404)

  const body = await parseJsonBody<{ series?: unknown }>(context.request)
  if (!body || typeof body !== 'object') return errorResponse('Invalid JSON body', 400)
  const cleaned = cleanSeriesList(body.series)
  if (cleaned.error !== null) return errorResponse(cleaned.error, 400)

  const missing = await unknownEventIds(context.env.DB, cleaned.list.flatMap((s) => s.events))
  if (missing.length > 0) return errorResponse(`${missing.length === 1 ? 'An event' : `${missing.length} events`} in the list could not be found. Pick events from the list.`, 400)

  await saveSeriesEntries(context.env.DB, cleaned.list, authed.member.id)
  await recordAdminAction(context.env.DB, authed.member, {
    action: 'series_list_set',
    targetLabel: 'Grand Prix series',
    detail: { series: cleaned.list.length, events: cleaned.list.reduce((n, s) => n + s.events.length, 0) },
  })
  return jsonResponse({ series: cleaned.list }, 200, NO_STORE)
}
