// functions/api/live/now.ts
//
// GET /api/live/now: every listed LCA event being played now (WS07; the
// contract is domain/contracts/live.ts), the one whose round started first at
// the top, or 204 with no body when none is. It feeds the public "Live" tag,
// the Live tag on event rows and the homepage's live hero. Public, kept at the
// edge for 30 seconds. It reads listed events only, so it never names a hidden
// draft, and partner listings are another table and never reach it. A
// member-created event, which WS08 adds, is to be left out in liveNowEvents
// once its column exists.
import type { Env } from '../../types'
import { handleOptions, jsonResponse } from '../../utils/response'
import { liveNowEvents } from '../../utils/live/liveNow'
import { edgeCache } from '../../utils/search'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

const CACHE = 'public, max-age=0, s-maxage=30'

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const key = `${new URL(context.request.url).origin}/api/live/now`
  const cache = edgeCache()
  if (cache) {
    try {
      const kept = await cache.match(key)
      if (kept) return kept
    } catch { /* read the database instead */ }
  }
  const events = await liveNowEvents(context.env.DB, Date.now())
  const response = events.length
    ? jsonResponse({ events }, 200, { 'Cache-Control': CACHE })
    : new Response(null, { status: 204, headers: { 'Cache-Control': CACHE, 'Access-Control-Allow-Origin': '*' } })
  if (cache) {
    try { context.waitUntil(cache.put(key, response.clone())) } catch { /* the next request reads the database again */ }
  }
  return response
}
