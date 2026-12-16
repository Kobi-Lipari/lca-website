// functions/api/series/[id]/standings.ts
//
// GET /api/series/:id/standings: one Grand Prix series' table (Phase 5; the
// contract is domain/contracts/series.ts). Public and read-only, kept at the
// edge for 60 seconds, and a 404 until the server's switch is on
// (functions/utils/series/switch.ts).
import type { Env } from '../../../types'
import { errorResponse, handleOptions, jsonResponse } from '../../../utils/response'
import { SERIES_ON } from '../../../utils/series/switch'
import { loadSeriesStandings } from '../../../utils/series/standings'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  if (!SERIES_ON) return errorResponse('Not found', 404)
  const id = Number(context.params.id)
  if (!Number.isInteger(id) || id < 1) return errorResponse('Series not found', 404)
  const body = await loadSeriesStandings(context.env.DB, id, Date.now())
  if (!body) return errorResponse('Series not found', 404)
  return jsonResponse(body, 200, { 'Cache-Control': 'public, max-age=0, s-maxage=60' })
}
