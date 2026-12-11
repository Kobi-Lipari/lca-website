import type { Env } from '../../../types'
import { handleOptions, jsonResponse, errorResponse } from '../../../utils/response'
import { loadEvents, readEventsFilter } from '../../../utils/events/discovery'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

/**
 * GET /api/events/partner/:slug (WS04, public): one partner listing as the
 * partner page draws it: the listing's own fields as the clearinghouse sync
 * wrote them (any may be blank), when the sync last touched it, and the
 * other upcoming events in the same city. 404 for a slug that is not a
 * partner listing; a listing that is itself an LCA event is not one.
 */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const slug = context.params.slug as string
  const row = await context.env.DB.prepare(
    `SELECT id, slug, name, start_date, end_date, organizer, city, state, venue, rating_system, eligibility, contact, link, synced_at
       FROM clearinghouse
      WHERE (slug = ? OR id = ?) AND is_lca = 0`,
  ).bind(slug, slug).first<Record<string, string | null>>()
  if (!row) return errorResponse('Listing not found', 404)

  let near: Array<{ id: string; source: 'lca' | 'partner'; slug: string | null; name: string; start_date: string }> = []
  if (row.city) {
    const { events } = await loadEvents(context.env.DB, readEventsFilter(new URLSearchParams('region=nearby')))
    near = events
      .filter((e) => e.city && e.city.toLowerCase() === row.city!.toLowerCase() && e.id !== row.id)
      .slice(0, 4)
      .map((e) => ({ id: e.id, source: e.source, slug: e.slug, name: e.name, start_date: e.start_date }))
  }
  return jsonResponse({ listing: { ...row, slug: row.slug ?? row.id }, also_near: near }, 200, { 'Cache-Control': 'public, max-age=60' })
}
