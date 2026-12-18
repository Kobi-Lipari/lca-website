// src/components/home/homeOnceData.ts
//
// What the lighter homepage's "say each thing once" change (homeOnce) is made of that is not a drawing, as plain functions
// the hero and the list share, so the two always agree on which event is the hero's.
import { FEATURES, homeOnceOn } from '@/lib/features'
import { listRows } from '@/components/home/homeRows'
import { nextUpEvent, nextUpcoming, sideEventsOf, type HeroPick } from '@domain/events/homeHero'
import { centralDay } from '@domain/events/weekendCard'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'

/** True when the page says each thing once: homeOnce on, on top of the lighter homepage. */
export const onceOn = (): boolean => homeOnceOn(FEATURES)

/**
 * Whether a sponsor panel is showing at the top: the site settings hold at least one active sponsor, so the Next up panel takes
 * turns between the event and each sponsor (SponsorPanel). Then the top may show no tournament at all.
 */
export const sponsorTopOn = (sponsors: { items: readonly unknown[] } | null | undefined): boolean => Boolean(sponsors && sponsors.items.length > 0)

/**
 * The tournament side of homeOnce: the hero card's "Same weekend" rows, "After that" without the hero event, and the weekend card
 * without its "Next tournament" line. It applies only with homeOnce on and no sponsor panel at the top; while a sponsor shows,
 * these stay exactly as without the switch. The club strip (finder in the weekend card, no separate bar, "Clubs near me") and
 * the membership band follow onceOn() alone.
 */
export const tournamentSideOn = (sponsors: { items: readonly unknown[] } | null | undefined): boolean => onceOn() && !sponsorTopOn(sponsors)

/** The hero card lists at most this many more events from the same weekend and place, under its button. */
export const SAME_WEEKEND_ROWS = 2

/** The words that change with homeOnce. */
export const ONCE_WORDS = {
  sameWeekend: 'Same weekend',
  afterThat: 'After that',
  comingUp: 'Coming up',
  nearMe: 'Clubs near me',
  seeMembership: 'See membership',
} as const

/** The event the hero's Next up card features: LCA's own next event leads, as HomeTopV2 reads it. Null with none. */
export function heroEventOf(pick: HeroPick<UnifiedTournament> | null, events: readonly UnifiedTournament[] | null | undefined, now: number): UnifiedTournament | null {
  if (!pick) return null
  return nextUpEvent(pick.event ?? nextUpcoming(events, now), events, now)
}

/** The "Same weekend" rows under the hero card's button: up to two more events on the same dates and place. */
export function sameWeekendRows(hero: UnifiedTournament | null, events: readonly UnifiedTournament[] | null | undefined, now: number): UnifiedTournament[] {
  return sideEventsOf(hero, events, now).slice(0, SAME_WEEKEND_ROWS)
}

/**
 * The rows of the list under the hero, soonest first, at most `count`. With the hero's event named it leaves out that event and
 * the "Same weekend" rows the hero card shows, and fills the list from the events after them; with none named it is the list as it was.
 */
export function listRowsAfter(events: readonly UnifiedTournament[], hero: UnifiedTournament | null, now: number, count: number): UnifiedTournament[] {
  const rows = listRows(events, centralDay(new Date(now)))
  if (!hero) return rows.slice(0, count)
  const out = new Set([hero.id, ...sameWeekendRows(hero, events, now).map((e) => e.id)])
  return rows.filter((t) => !out.has(t.id)).slice(0, count)
}
