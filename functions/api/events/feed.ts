// functions/api/events/feed.ts
//
// GET /api/events/feed (WS04): the events list as a calendar feed, the file
// behind "Subscribe to this list" (webcal://). It takes the same filters as
// GET /api/events (when, from, to, type, state, region, sort) and holds the
// same listed events, so a hidden draft and a member-created event are never
// in it. Each event is an all-day entry with its place and its page's address.
import type { Env } from '../../types'
import { eventsCalendar } from '../../../domain/feeds/eventsIcs'
import { CANCELLED_WORD } from '../../../domain/events/cancelled'
import { loadEvents, readEventsFilter } from '../../utils/events/discovery'
import { resolveSiteUrl } from '../../utils/site'

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const nowMs = Date.now()
  const site = resolveSiteUrl(context.env, context.request)
  const filter = readEventsFilter(new URL(context.request.url).searchParams)
  const { events } = await loadEvents(context.env.DB, filter, nowMs)
  const text = eventsCalendar(
    events.map((e) => ({
      id: e.id,
      source: e.source,
      name: e.status === 'cancelled' ? `${CANCELLED_WORD}: ${e.name}` : e.name,
      start_date: e.start_date,
      end_date: e.end_date,
      venue: e.venue,
      city: e.city,
      state: e.state,
      organizer: e.organizer,
      url: `${site}${e.source === 'lca' ? `/tournaments/${e.id}` : `/tournaments/p/${e.slug ?? e.id}`}`,
    })),
    { name: 'LCA tournaments', nowMs },
  )
  return new Response(text, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="lca-tournaments.ics"',
      'Cache-Control': 'public, max-age=300',
    },
  })
}
