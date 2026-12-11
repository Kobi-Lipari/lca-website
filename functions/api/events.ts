import type { Env } from '../types'
import { handleOptions, jsonResponse } from '../utils/response'
import { loadEvents, readEventsFilter } from '../utils/events/discovery'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

/**
 * GET /api/events (WS04, public): the events list in one shape, the LCA's
 * listed events and the Gulf South partners' listings. It reads the filters
 * `from`, `to`, `when`, `type`, `state` and `region` and `sort`; the page's
 * `view` and `event` are its own state and are never sent. Answers may be
 * kept for 60 seconds.
 */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const filter = readEventsFilter(new URL(context.request.url).searchParams)
  const answer = await loadEvents(context.env.DB, filter)
  return jsonResponse(answer, 200, { 'Cache-Control': 'public, max-age=60' })
}
