// src/areas/events/championRows.ts
//
// The rows of the plain State champions page (championsPage): one for each title in the records, with the year, the section or title
// it was won in and who holds it, newest first. Nothing is added to the records: a person's chess title and a shared win are read
// from them as the honor roll reads them.
import type { ApiChampion } from '@/lib/api'
import { chessTitleOf, groupByPerson, personSlug, type ChampionKind, type ChessTitle } from './champions'

export interface ChampionRow {
  id: string
  year: number
  title: string
  name: string
  chessTitle: ChessTitle | null
  /** A note that is not a chess title, as written. */
  note: string | null
  shared: boolean
  tournamentId: string | null
  tournamentName: string | null
  /** The person's anchor, on their newest row alone. */
  anchor: string | undefined
  /** The decade's anchor, on its first row alone. */
  decade: string | undefined
}

/**
 * Newest year first. Within a year the title held most often on the list comes first (the state championship itself), then the others
 * by their words, and two people who shared a title stand in name order.
 */
export function plainRows(champions: ApiChampion[], kind: ChampionKind): ChampionRow[] {
  const mine = champions.filter((c) => c.kind === kind)
  const often = new Map<string, number>()
  for (const c of mine) often.set(c.title, (often.get(c.title) ?? 0) + 1)
  const people = new Map(groupByPerson(champions, kind).map((e) => [e.anchor, e]))
  const shared = new Map([...people.values()].flatMap((e) => e.wins.map((w) => [w.id, w.shared] as const)))
  const sorted = [...mine].sort((a, b) =>
    b.year - a.year || (often.get(b.title) ?? 0) - (often.get(a.title) ?? 0) || a.title.localeCompare(b.title, undefined, { numeric: true }) || a.champion.localeCompare(b.champion))
  const seenPeople = new Set<string>()
  const seenDecades = new Set<number>()
  return sorted.map((c) => {
    const anchor = `${kind}-${personSlug(c.champion)}`
    const decade = Math.floor(c.year / 10) * 10
    const firstOfPerson = !seenPeople.has(anchor)
    const firstOfDecade = !seenDecades.has(decade)
    seenPeople.add(anchor)
    seenDecades.add(decade)
    return {
      id: c.id,
      year: c.year,
      title: c.title,
      name: c.champion,
      chessTitle: people.get(anchor)?.chessTitle ?? null,
      note: c.notes && !chessTitleOf(c.notes) ? c.notes : null,
      shared: shared.get(c.id) ?? false,
      tournamentId: c.tournament_id,
      tournamentName: c.tournament_name,
      anchor: firstOfPerson ? anchor : undefined,
      decade: firstOfDecade ? `${kind}-${decade}s` : undefined,
    }
  })
}
