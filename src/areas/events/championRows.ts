// src/areas/events/championRows.ts
//
// What the State champions page with championsPage on draws from the records: the rows of its honor board (one for each title, with
// the year, the section or title it was won in and who holds it, newest first), the plaques the rows are gathered on, and the
// portraits of its picture walls. Nothing is added to the records: a person's chess title and a shared win are read from them as the
// honor roll reads them.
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
}

/** The named scholastic sections, youngest first. Sections named by their grades (K-2, K-12) order by the numbers in them. */
const NAMED_SECTIONS = ['Lower Elementary', 'Upper Elementary', 'Middle School', 'High School']

/**
 * Newest year first. Within a year the state list has the title held most often first (the state championship itself), then the others
 * by their words; the scholastic list has its sections in grade order. Two people who shared a title stand in name order.
 */
export function plainRows(champions: ApiChampion[], kind: ChampionKind): ChampionRow[] {
  const mine = champions.filter((c) => c.kind === kind)
  const often = new Map<string, number>()
  for (const c of mine) often.set(c.title, (often.get(c.title) ?? 0) + 1)
  const people = new Map(groupByPerson(champions, kind).map((e) => [e.anchor, e]))
  const shared = new Map([...people.values()].flatMap((e) => e.wins.map((w) => [w.id, w.shared] as const)))
  const rank = (title: string) => (kind === 'state' ? -(often.get(title) ?? 0) : NAMED_SECTIONS.indexOf(title))
  const sorted = [...mine].sort((a, b) =>
    b.year - a.year || rank(a.title) - rank(b.title) || a.title.localeCompare(b.title, undefined, { numeric: true }) || a.champion.localeCompare(b.champion))
  const seen = new Set<string>()
  return sorted.map((c) => {
    const anchor = `${kind}-${personSlug(c.champion)}`
    const first = !seen.has(anchor)
    seen.add(anchor)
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
      anchor: first ? anchor : undefined,
    }
  })
}

export interface Plaque {
  /** What the plaque is headed: "1980s", or a year. */
  heading: string
  /** The plaque's own anchor. A state plaque is its decade's (state-1980s). */
  id: string
  /** On the newest year plaque of a decade, the decade's anchor, so an address that names it still arrives. */
  decadeAnchor: string | undefined
  rows: ChampionRow[]
}

/**
 * The rows gathered onto plaques, in the order they stand: the state list by decade, the scholastic list by year (a year has a row
 * for each section, so a decade of them would be one very long plaque).
 */
export function plaquesOf(rows: ChampionRow[], kind: ChampionKind): Plaque[] {
  const plaques: Plaque[] = []
  const decades = new Set<number>()
  for (const row of rows) {
    const decade = Math.floor(row.year / 10) * 10
    const heading = kind === 'state' ? `${decade}s` : String(row.year)
    let plaque = plaques[plaques.length - 1]
    if (!plaque || plaque.heading !== heading) {
      const newestOfDecade = !decades.has(decade)
      decades.add(decade)
      plaque = { heading, id: `${kind}-${heading}`, decadeAnchor: kind === 'scholastic' && newestOfDecade ? `${kind}-${decade}s` : undefined, rows: [] }
      plaques.push(plaque)
    }
    plaque.rows.push(row)
  }
  return plaques
}

export interface Portrait {
  /** The row the photograph is filed on. */
  id: string
  name: string
  /** The year the photograph is of. */
  year: number
  photoUrl: string
}

/**
 * Every photograph on a list, each once, newest first, with its own year; two names filed with one photograph share it.
 * `without` names the photographs left out.
 */
export function portraitsOf(champions: ApiChampion[], kind: ChampionKind, without: ReadonlySet<string> = new Set()): Portrait[] {
  const byPhoto = new Map<string, Portrait>()
  for (const c of [...champions].sort((a, b) => b.year - a.year)) {
    if (c.kind !== kind || !c.photo_url || without.has(c.photo_url)) continue
    const held = byPhoto.get(c.photo_url)
    if (!held) byPhoto.set(c.photo_url, { id: c.id, name: c.champion, year: c.year, photoUrl: c.photo_url })
    else if (held.year === c.year && held.name !== c.champion) held.name = `${held.name} and ${c.champion}`
  }
  return [...byPhoto.values()]
}
