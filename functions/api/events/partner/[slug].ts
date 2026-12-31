import type { Env } from '../../../types'
import { handleOptions, jsonResponse, errorResponse } from '../../../utils/response'
import { listingContact } from '../../../../domain/events/lcaListing'
import { loadEvents, readEventsFilter } from '../../../utils/events/discovery'
import { MANUAL_EVENTS_ON, readManualListing } from '../../../utils/events/external'
import { settingOn } from '../../../utils/siteSettings'

/** The days between two dates, either way; 0 when either cannot be read, which leaves the order as it was. */
function daysApart(a: string, b: string | null): number {
  const days = Math.abs(Date.parse(a.slice(0, 10)) - Date.parse((b ?? '').slice(0, 10))) / 86_400_000
  return Number.isNaN(days) ? 0 : days
}

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

/**
 * GET /api/events/partner/:slug (WS04, public): one partner listing as the
 * partner page draws it: the listing's own fields as the clearinghouse sync
 * wrote them (any may be blank), when the sync last touched it, and the
 * other upcoming events in the same city, those nearest its date first. 404 for a slug that is not a
 * partner listing; a listing that is itself an LCA event is not one.
 */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const slug = context.params.slug as string
  const row = await context.env.DB.prepare(
    `SELECT id, slug, name, start_date, end_date, organizer, city, state, venue, rating_system, eligibility, contact, link, synced_at
       FROM clearinghouse
      WHERE (slug = ? OR id = ?) AND is_lca = 0`,
  ).bind(slug, slug).first<Record<string, string | null>>()
  // A hand-entered tournament has its own page address; only an approved one answers, and only with the switch on.
  const manual = row || !MANUAL_EVENTS_ON || !(await settingOn(context.env.DB, 'repEvents')) ? null : await readManualListing(context.env.DB, slug)
  const found = row ?? (manual ? { ...manual, synced_at: null } : null)
  if (!found) return errorResponse('Listing not found', 404)

  let near: Array<{ id: string; source: 'lca' | 'partner'; slug: string | null; name: string; start_date: string }> = []
  if (found.city) {
    const { events } = await loadEvents(context.env.DB, readEventsFilter(new URLSearchParams('region=nearby')))
    near = events
      .filter((e) => e.city && e.city.toLowerCase() === found.city!.toLowerCase() && e.id !== found.id)
      // Nearest this event's own date first, not nearest today.
      .sort((a, b) => daysApart(a.start_date, found.start_date) - daysApart(b.start_date, found.start_date))
      .slice(0, 4)
      .map((e) => ({ id: e.id, source: e.source, slug: e.slug, name: e.name, start_date: e.start_date }))
  }
  return jsonResponse({ listing: { ...found, contact: listingContact(found.organizer, found.contact), slug: found.slug ?? found.id, ...(manual ? { manual: true } : {}) }, also_near: near }, 200, { 'Cache-Control': 'public, max-age=60' })
}
