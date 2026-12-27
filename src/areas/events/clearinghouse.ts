// src/areas/events/clearinghouse.ts
//
// Shared types + helpers for the unified tournament feed
// (GET /api/clearinghouse — LCA events merged with Gulf South external
// events). Used by TournamentsPage and ScholasticPage.
import type { ApiTournamentSection } from '@/lib/api'
import { centralDay } from '@domain/events/discovery'

export interface UnifiedTournament {
  id: string
  name: string
  start_date: string
  end_date: string | null
  organizer: string | null
  city: string | null
  state: string | null
  venue: string | null
  rating_system: string | null
  eligibility: string | null
  contact: string | null
  link: string | null
  is_lca: number
  source: 'lca' | 'clearinghouse'
  /** 1 when an admin or club rep added the event by hand (it shows like a partner event). */
  manual?: boolean
  registration_status?: string | null
  /** LCA events: present only when the event was cancelled, with when. */
  cancelled_at?: string | null
  /** LCA events: when online entry closes, as the director set it (a wall-clock Central time), or null. */
  registration_closes_at?: string | null
  /** LCA events: the older registration deadline, used when registration_closes_at is not set. */
  registration_deadline?: string | null
  entry_fee?: number | null
  /** LCA events: the live sections, as every tournament answer gives them. Partner events: []. */
  sections?: ApiTournamentSection[]
  rounds?: number | null
  status?: string | null
  is_rated?: number | null
  club_id?: string | null
  club_color?: string | null
  club_name?: string | null
  time_control?: string | null
  /** LCA events only: player cap, and how many are registered (withdrawals excluded). */
  max_players?: number | null
  registered_count?: number | null
}

/**
 * Whether the event is over: marked completed, or its last day is before today in Louisiana. The day is Louisiana's,
 * not the visitor's own, so an event is not called past during its last evening for a visitor east of Louisiana, nor
 * left out of both lists after midnight for one to the west.
 */
export function isPastTournament(t: UnifiedTournament): boolean {
  if (t.is_lca === 1 && t.status === 'completed') return true
  const last = /^\d{4}-\d{2}-\d{2}/.exec(t.end_date ?? t.start_date ?? '')?.[0]
  if (!last) return false
  return last < centralDay(Date.now())
}
/**
 * Louisiana events first, then everything else — each group by date. The
 * feed also carries Gulf South events (Mississippi, Alabama…), which are
 * worth listing but shouldn't crowd out what's happening in-state.
 */
export function louisianaFirst(list: UnifiedTournament[]): UnifiedTournament[] {
  const byDate = (a: UnifiedTournament, b: UnifiedTournament) => a.start_date.localeCompare(b.start_date)
  const inState = list.filter((t) => t.state === 'LA').sort(byDate)
  const outOfState = list.filter((t) => t.state !== 'LA').sort(byDate)
  return [...inState, ...outOfState]
}

/** "12 of 40 spots filled" / "12 registered" for LCA events; null otherwise. */
export function registrationSummary(t: UnifiedTournament): string | null {
  if (t.source !== 'lca' || t.registered_count == null) return null
  if (t.max_players) return `${t.registered_count} of ${t.max_players} spots filled`
  return t.registered_count > 0 ? `${t.registered_count} registered` : null
}
