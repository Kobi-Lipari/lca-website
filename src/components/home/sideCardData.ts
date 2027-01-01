// src/components/home/sideCardData.ts
//
// What the side panel's cards say, worked out once from the homepage's own
// data: the calendar, the club list and the champions. Plain functions, so
// the rules (build spec 5.4) are tested without a browser. A card with
// nothing real to show comes out as null, and the panel leaves it out.
import type { UnifiedTournament } from '@/areas/events/clearinghouse'
import type { ApiChampion } from '@/areas/events/api'
import { isScholasticTournament } from '@/areas/events/scholastic'
import { navEntry } from '@/lib/nav'
import { clubsMeeting, type ClubMeeting } from '@domain/clubs/meetingTimes'
import { closingSoonest, closingWords } from '@domain/events/entriesClosing'
import type { SideAvailable } from '@domain/events/sideCards'
import {
  centralDay, eventSpan, eventsOnWeekend, nextAfterWeekend, upcomingInLouisiana, weekendDaysWords, weekendWindow,
} from '@domain/events/weekendCard'

/** The fields of a club the weekend card reads. */
export interface SideClub {
  id: string
  name: string
  meeting_schedule?: string | null
  city?: string | null
  latitude?: number | null
  longitude?: number | null
}

export interface WeekendData {
  /** The moment the card is worked out for, so its dates carry the year by that day. */
  now?: Date
  /** "Dec 11 to 13". */
  daysWords: string
  main: UnifiedTournament | null
  others: UnifiedTournament[]
  /** Up to three clubs that meet that Friday to Sunday, for a weekend with no tournament. */
  clubs: ClubMeeting[]
  /** The first tournament after the weekend. */
  next: UnifiedTournament | null
}

export interface ClosingData {
  event: UnifiedTournament
  words: string
}

export interface ScholasticData {
  event: UnifiedTournament
  then: UnifiedTournament | null
}

export interface SideData {
  weekend: WeekendData
  closing: ClosingData | null
  scholastic: ScholasticData | null
  champion: ApiChampion | null
  available: SideAvailable
}

/** The newest state champion: the latest year, and the latest entry of that year. */
export function newestStateChampion(rows: readonly ApiChampion[]): ApiChampion | null {
  const state = rows.filter((r) => r.kind === 'state' && r.champion.trim() !== '')
  if (state.length === 0) return null
  return [...state].sort((a, b) => b.year - a.year || (b.created_at ?? '').localeCompare(a.created_at ?? '') || a.id.localeCompare(b.id))[0]
}

/** The next scholastic event still to come, and the one after it. */
export function nextScholastic(events: readonly UnifiedTournament[], now: Date): ScholasticData | null {
  const today = centralDay(now)
  const list = upcomingInLouisiana(events).filter((e) => eventSpan(e).last >= today && isScholasticTournament(e.name, e.sections, e.eligibility))
  return list.length === 0 ? null : { event: list[0], then: list[1] ?? null }
}

/** Every card's data for a moment. */
export function sideData(events: readonly UnifiedTournament[], clubs: readonly SideClub[], champions: readonly ApiChampion[], now: Date): SideData {
  const win = weekendWindow(now)
  const { main, others } = eventsOnWeekend(events, win)
  const weekend: WeekendData = {
    now,
    daysWords: weekendDaysWords(win),
    main,
    others,
    clubs: main ? [] : clubsMeeting(clubs, [win.fri, win.sat, win.sun], now),
    next: nextAfterWeekend(events, win),
  }
  const soonest = closingSoonest(events, now)
  const closing = soonest ? { event: soonest.event, words: closingWords(soonest, now) } : null
  const scholastic = nextScholastic(events, now)
  const champion = newestStateChampion(champions)
  return {
    weekend,
    closing,
    scholastic,
    champion,
    available: { closing: closing !== null, scholastic: scholastic !== null, champion: champion !== null },
  }
}

/** Where "See the weekend" goes: Tournaments, filtered to this weekend. */
export const weekendHref = (): string => `${navEntry('tournaments').href ?? ''}?when=weekend`

/** Where "All scholastic events" goes: Tournaments, filtered to scholastic. */
export const scholasticHref = (): string => `${navEntry('tournaments').href ?? ''}?type=scholastic`
