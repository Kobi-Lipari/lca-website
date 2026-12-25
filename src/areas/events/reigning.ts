// src/areas/events/reigning.ts
//
// The reigning champions of each state title, for the headline cards of the
// champions page and of the Champions tab (WS14).
import type { ApiChampion, ApiChampionshipEvent } from './api'
import { groupByPerson, personSlug, type ChampionEntry } from './champions'
import { centralDay } from '@domain/events/discovery'

/** One title's reigning champion(s): the latest year's winners, each with their entry on the state list. */
export interface Reigning {
  title: string
  year: number
  holders: Array<{ row: ApiChampion; entry: ChampionEntry | null }>
}

/** The state list's titles in order of how often they have been awarded, the main one first, each with the latest year's winner(s). */
export function reigningOf(champions: readonly ApiChampion[], stateEntries: readonly ChampionEntry[]): Reigning[] {
  const count = new Map<string, number>()
  for (const c of champions) if (c.kind === 'state') count.set(c.title, (count.get(c.title) ?? 0) + 1)
  const titles = [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t)
  return titles.map((t) => {
    const rows = champions.filter((c) => c.kind === 'state' && c.title === t)
    const year = Math.max(...rows.map((r) => r.year))
    const holders = rows.filter((r) => r.year === year).map((r) => ({
      row: r,
      entry: stateEntries.find((e) => e.anchor === `state-${personSlug(r.champion)}`) ?? null,
    }))
    return { title: t, year, holders }
  })
}

/** The state entries of a list of rows, for reigningOf. */
export const stateEntriesOf = (champions: ApiChampion[]): ChampionEntry[] => groupByPerson(champions, 'state')

/**
 * The soonest championship that has not ended, from the page's own list of them (soonest first), or null where none is
 * listed. An event still marked upcoming whose last day has gone by is not "next". Today is Louisiana's day, whatever
 * zone the visitor's own clock is in.
 */
export function nextChampionship(upcoming: readonly ApiChampionshipEvent[], now: Date = new Date()): ApiChampionshipEvent | null {
  const today = centralDay(now.getTime())
  return upcoming.find((t) => (t.end_date ?? t.date).slice(0, 10) >= today) ?? null
}
