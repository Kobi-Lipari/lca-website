// src/areas/events/scholasticEvents.ts
//
// The upcoming scholastic events of the Scholastic page, from today's
// clearinghouse feed: which events count, their order, and the status each
// LCA row shows. Partner rows carry no status and no count: they register on
// the organizer's site.
import type { BadgeStatus } from '@/lib/badgeStatus'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'
import { isScholasticTournament } from '@/areas/events/scholastic'

/** The scholastic events of a feed, LCA events first, then soonest first within each group. */
export function scholasticEvents(feed: readonly UnifiedTournament[]): UnifiedTournament[] {
  return feed
    .filter((t) => isScholasticTournament(t.name, t.sections, t.eligibility))
    .sort((a, b) => b.is_lca - a.is_lca || (a.start_date ?? '').localeCompare(b.start_date ?? ''))
}

/** The status an LCA event shows in words: open, full, soon (not yet open) or closed. */
export function eventStatus(t: Pick<UnifiedTournament, 'registration_status' | 'max_players' | 'registered_count'>): BadgeStatus {
  if (t.registration_status === 'open') {
    const full = t.max_players != null && t.registered_count != null && t.registered_count >= t.max_players
    return full ? 'full' : 'open'
  }
  if (t.registration_status === 'draft') return 'soon'
  return 'closed'
}

/** The places left at an LCA event, or null when it has no cap. */
export function placesLeft(t: Pick<UnifiedTournament, 'max_players' | 'registered_count'>): number | null {
  if (t.max_players == null) return null
  return Math.max(0, t.max_players - (t.registered_count ?? 0))
}
