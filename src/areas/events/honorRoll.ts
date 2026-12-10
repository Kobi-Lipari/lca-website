// src/areas/events/honorRoll.ts
//
// The Champions tab's honor roll as data (WS14): the rows of one list
// grouped by title, each title by year with co-champions sharing a row, the
// filters (title, decade, name), and the years with no champion on record,
// said as ranges. Pure functions over the rows GET /api/champions gives.

import type { ApiChampion } from './api'
import type { ChampionKind } from './champions'
import { personSlug } from './champions'

/** "State Champion" → "state-champion": the value of ?title= and of a title's anchor. */
export function titleSlug(title: string): string {
  return personSlug(title)
}

/** One year of one title: everyone who holds it, sharing the row. */
export interface HonorYear {
  year: number
  /** The champions of the year, in name order; two or more are co-champions. */
  champions: ApiChampion[]
}

/** One title's honor roll: its years, newest first. */
export interface HonorTitle {
  slug: string
  title: string
  years: HonorYear[]
}

/**
 * One list's titles, the most awarded first (the main title leads, as on the
 * page today), each with its years newest first and co-champions sharing a row.
 */
export function groupByTitle(rows: readonly ApiChampion[], kind: ChampionKind): HonorTitle[] {
  const bySlug = new Map<string, { title: string; rows: ApiChampion[] }>()
  for (const r of rows) {
    if (r.kind !== kind) continue
    const slug = titleSlug(r.title)
    const group = bySlug.get(slug) ?? { title: r.title, rows: [] }
    group.rows.push(r)
    bySlug.set(slug, group)
  }
  const titles: HonorTitle[] = [...bySlug.entries()].map(([slug, g]) => {
    const byYear = new Map<number, ApiChampion[]>()
    for (const r of g.rows) byYear.set(r.year, [...(byYear.get(r.year) ?? []), r])
    const years = [...byYear.entries()]
      .sort((a, b) => b[0] - a[0])
      .map(([year, champions]) => ({ year, champions: [...champions].sort((a, b) => a.champion.localeCompare(b.champion)) }))
    return { slug, title: g.title, years }
  })
  return titles.sort((a, b) => b.years.length - a.years.length || a.title.localeCompare(b.title))
}

/** The decade a year falls in, as its first year: 1987 is 1980. */
export const decadeOf = (year: number): number => Math.floor(year / 10) * 10

export interface HonorFilter {
  /** A title's slug, or '' for every title. */
  title: string
  /** A decade's first year as text, or '' for every decade. */
  decade: string
  /** A name search, case and accents ignored; '' for none. */
  query: string
}

const fold = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

/** The titles that survive a filter, each keeping only its matching years; a title with none left is dropped. */
export function applyFilter(titles: readonly HonorTitle[], filter: HonorFilter): HonorTitle[] {
  const q = fold(filter.query)
  const out: HonorTitle[] = []
  for (const t of titles) {
    if (filter.title && t.slug !== filter.title) continue
    const years = t.years
      .filter((y) => !filter.decade || decadeOf(y.year) === Number(filter.decade))
      .map((y) => (q ? { ...y, champions: y.champions.filter((c) => fold(c.champion).includes(q)) } : y))
      .filter((y) => y.champions.length > 0)
    if (years.length > 0) out.push({ ...t, years })
  }
  return out
}

/** The decades with at least one win on this list, newest first. */
export function decadesOf(titles: readonly HonorTitle[]): number[] {
  return [...new Set(titles.flatMap((t) => t.years.map((y) => decadeOf(y.year))))].sort((a, b) => b - a)
}

/**
 * The years between a title's first and last with no champion on record, as
 * ranges, oldest first: [[1943, 1945], [1951, 1951]].
 */
export function missingRanges(title: HonorTitle): Array<[number, number]> {
  const have = new Set(title.years.map((y) => y.year))
  const first = Math.min(...have)
  const last = Math.max(...have)
  const out: Array<[number, number]> = []
  let start: number | null = null
  for (let y = first; y <= last; y++) {
    if (!have.has(y)) start ??= y
    else if (start !== null) { out.push([start, y - 1]); start = null }
  }
  return out
}

/** Ranges said in words: "1943 to 1945 and 1951". */
export function rangesInWords(ranges: ReadonlyArray<[number, number]>): string {
  const parts = ranges.map(([a, b]) => (a === b ? String(a) : `${a} to ${b}`))
  if (parts.length <= 1) return parts.join('')
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
}

/** Every win of one person on one list, newest first, for their detail. */
export function winsOf(rows: readonly ApiChampion[], kind: ChampionKind, name: string): ApiChampion[] {
  const slug = personSlug(name)
  return rows.filter((r) => r.kind === kind && personSlug(r.champion) === slug).sort((a, b) => b.year - a.year || a.title.localeCompare(b.title))
}
