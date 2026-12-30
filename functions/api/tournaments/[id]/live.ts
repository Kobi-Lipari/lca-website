// functions/api/tournaments/[id]/live.ts
//
// GET /api/tournaments/:id/live: one event's published pairings, the results
// a director has entered, the standings from them and a version (WS07; the
// contract is domain/contracts/live.ts). Public. It answers for an event
// exactly when GET /api/tournaments/:id does: a hidden draft only to the
// people who manage it, and then with Cache-Control private, no-store. An
// answer for an event anyone may open is kept at the edge for 5 seconds,
// carries an ETag and honours If-None-Match with 304. It reads
// tournament_games.result only, so a player's report changes nothing here.
import type { Env, MemberRow } from '../../../types'
import { errorResponse, handleOptions, jsonResponse } from '../../../utils/response'
import { isObserver, requireAuthedMember, isResponse, steppedMember, seatSteppedMember } from '../../../utils/auth'
import { canManageTournament } from '../../../utils/admin/permissions'
import { loadLive } from '../../../utils/live/liveAnswer'
import { edgeCache } from '../../../utils/search'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

const PUBLIC_CACHE = 'public, max-age=0, s-maxage=5'
const PRIVATE_CACHE = 'private, no-store'

/** The 304 an If-None-Match that names this version earns, or null. */
function notModified(request: Request, etag: string, cache: string): Response | null {
  const sent = request.headers.get('If-None-Match')
  if (!sent) return null
  const names = sent.split(',').map((s) => s.trim().replace(/^W\//, ''))
  if (!names.includes(etag) && !names.includes('*')) return null
  return new Response(null, { status: 304, headers: { ETag: etag, 'Cache-Control': cache, 'Access-Control-Allow-Origin': '*' } })
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const tournamentId = context.params.id as string
  const origin = new URL(context.request.url).origin
  const key = `${origin}/api/tournaments/${encodeURIComponent(tournamentId)}/live`

  const hidden = await context.env.DB.prepare('SELECT is_visible FROM tournaments WHERE id = ?')
    .bind(tournamentId).first<{ is_visible: number }>()
  if (!hidden) return errorResponse('Tournament not found', 404)

  if (!hidden.is_visible) {
    let member: MemberRow | null = null
    try {
      const authed = await requireAuthedMember(context.request, context.env)
      if (!isResponse(authed)) member = authed.member
    } catch { /* not logged in */ }
    const manages = member ? isObserver(await seatSteppedMember(context.request, context.env, member)) || await canManageTournament(context.env.DB, steppedMember(context.request, member), tournamentId) : false
    if (!manages) return errorResponse('Tournament not found', 404)
    const live = await loadLive(context.env.DB, tournamentId, Date.now())
    if (!live) return errorResponse('Tournament not found', 404)
    const etag = `"${live.version}"`
    return notModified(context.request, etag, PRIVATE_CACHE)
      ?? jsonResponse(live, 200, { ETag: etag, 'Cache-Control': PRIVATE_CACHE })
  }

  const cache = edgeCache()
  if (cache) {
    try {
      const kept = await cache.match(key)
      if (kept) return notModified(context.request, kept.headers.get('ETag') ?? '', PUBLIC_CACHE) ?? kept
    } catch { /* read the database instead */ }
  }
  const live = await loadLive(context.env.DB, tournamentId, Date.now())
  if (!live) return errorResponse('Tournament not found', 404)
  const etag = `"${live.version}"`
  const response = jsonResponse(live, 200, { ETag: etag, 'Cache-Control': PUBLIC_CACHE })
  if (cache) {
    try { context.waitUntil(cache.put(key, response.clone())) } catch { /* the next request reads the database again */ }
  }
  return notModified(context.request, etag, PUBLIC_CACHE) ?? response
}
