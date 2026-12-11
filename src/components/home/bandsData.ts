// src/components/home/bandsData.ts
//
// The words and picks behind the homepage's Clubs, Champions and Membership
// bands (spec 5.7 to 5.9): pure functions of the club list and the champions
// list, so each can be tested without drawing anything.
import type { ApiClubListItem } from '@/areas/clubs/api'
import type { ApiChampion } from '@/areas/events/api'
import type { Region } from '@/lib/regions'
import { navEntry, type NavId } from '@/lib/nav'

/** The address of a nav entry, never written out as a path. Falls back to the home page for an entry that has none. */
export function navTo(id: NavId): string {
  return navEntry(id).href ?? '/'
}

// Clubs

/**
 * The club count as the bands say it: rounded down to a multiple of 5 with a
 * plus ("27 clubs" is "25+"), and the plain count under 5. Null when the list
 * has not loaded or is empty, so no figure is shown rather than a made-up one.
 */
export function clubCountWords(count: number | null): string | null {
  if (count === null || count <= 0) return null
  if (count < 5) return String(count)
  return `${Math.floor(count / 5) * 5}+`
}

/** The heading of the Clubs band: the figure, or "Clubs" alone until there is one. */
export function clubsHeading(count: number | null): string {
  const words = clubCountWords(count)
  return words ? `${words} clubs, from Shreveport to Slidell` : 'Clubs, from Shreveport to Slidell'
}

/** The five region rows in the order the spec gives them. */
export const REGION_ROW_ORDER: readonly Region[] = [
  'North Louisiana',
  'Baton Rouge / East Central',
  'New Orleans Metro',
  'Lafayette / South Central',
  'Lake Charles / Southwestern',
]

/** The towns the spec names for each region, shown until the club list says which towns have clubs. */
export const REGION_TOWNS_FALLBACK: Readonly<Record<Region, string>> = {
  'North Louisiana': 'Shreveport, Monroe, Ruston',
  'Baton Rouge / East Central': 'Baton Rouge, Gonzales',
  'New Orleans Metro': 'New Orleans, Kenner, Gretna, Slidell, Mandeville',
  'Lafayette / South Central': 'Lafayette, Houma, Morgan City, Opelousas',
  'Lake Charles / Southwestern': 'DeRidder and the southwest',
}

export interface RegionRow {
  region: Region
  towns: string
}

/** How many towns a region row lists. */
const TOWNS_PER_ROW = 5

/**
 * The five region rows. A region's towns are the towns of its clubs, the town
 * with the most clubs first (then by name), five at most. A region with no
 * club on the list, or no list at all, shows the spec's towns instead.
 */
export function regionRows(clubs: readonly ApiClubListItem[] | null): RegionRow[] {
  return REGION_ROW_ORDER.map((region) => {
    const tally = new Map<string, number>()
    for (const c of clubs ?? []) {
      const city = c.city?.trim()
      if (c.region === region && city) tally.set(city, (tally.get(city) ?? 0) + 1)
    }
    const towns = [...tally.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, TOWNS_PER_ROW)
      .map(([city]) => city)
    return { region, towns: towns.length > 0 ? towns.join(', ') : REGION_TOWNS_FALLBACK[region] }
  })
}

/** The eight towns on the map, with the dot's place and the label's place in a 100 by 100 box (from the mockup). */
export const MAP_PINS: readonly { town: string; x: number; y: number; lx: number; ly: number; anchor: 'start' | 'end' }[] = [
  { town: 'Shreveport', x: 10, y: 28, lx: 8, ly: 34, anchor: 'start' },
  { town: 'Ruston', x: 29, y: 28, lx: 31.4, ly: 29.1, anchor: 'start' },
  { town: 'Monroe', x: 45, y: 30, lx: 47.6, ly: 31.1, anchor: 'start' },
  { town: 'Lake Charles', x: 13, y: 74, lx: 9, ly: 80, anchor: 'start' },
  { town: 'Lafayette', x: 31, y: 72, lx: 33.6, ly: 73.1, anchor: 'start' },
  { town: 'Baton Rouge', x: 55, y: 62, lx: 52.4, ly: 63.1, anchor: 'end' },
  { town: 'New Orleans', x: 75, y: 79, lx: 72.4, ly: 80.1, anchor: 'end' },
  { town: 'Slidell', x: 80, y: 62, lx: 82.6, ly: 63.1, anchor: 'start' },
]

/** Louisiana in the rook outline, in a 100 by 100 box (the site's own mark, from the mockup). */
export const LOUISIANA_ROOK_PATH =
  'M5 7.1H16.6V23H28.3V7.1H39.9V23H51.6V7.1H63.2L65.4 25L56.5 40.7L54.2 54.1H90L94.5 74.3L90 78.7H99L92.3 89.9H87.8L83.3 96.6L74.4 94.4L67.7 98.9L49.8 83.2H43L40.8 87.7L9.5 83.2L16.2 49.6L5 31.7V7.1Z'

// Champions

/**
 * The two historic portraits, by year and name. They are a constant: the site
 * has no admin setting for them, so a change is a change here.
 */
export const HISTORIC_PICKS: readonly { year: number; champion: string }[] = [
  { year: 1967, champion: 'Jude Acers' },
  { year: 1923, champion: 'Carlos Torre Repetto' },
]

export interface HonourPortrait {
  id: string
  year: number
  name: string
  photoUrl: string | null
}

/** A champion's name as the honour roll prints it: "Nicholas Matta, FM" when the row's note says FIDE Master. */
export function honourName(row: Pick<ApiChampion, 'champion' | 'notes'>): string {
  return row.notes?.trim() === 'FIDE Master' ? `${row.champion}, FM` : row.champion
}

/** The state champions on record, newest first. */
function stateRows(rows: readonly ApiChampion[]): ApiChampion[] {
  return rows.filter((r) => r.kind === 'state').sort((a, b) => b.year - a.year)
}

/** The count of state titles on record (one row is one title). */
export function stateTitleCount(rows: readonly ApiChampion[]): number {
  return stateRows(rows).length
}

/**
 * The four portraits: the newest state champion, the one before, then the two
 * historic picks (1967 and 1923 by default). A pick missing from the list is
 * left out, so the band never invents a champion.
 */
export function honourPortraits(rows: readonly ApiChampion[]): HonourPortrait[] {
  const state = stateRows(rows)
  const toPortrait = (r: ApiChampion): HonourPortrait => ({ id: r.id, year: r.year, name: honourName(r), photoUrl: r.photo_url })
  const recent = state.slice(0, 2).map(toPortrait)
  const picks = HISTORIC_PICKS.flatMap((p) => {
    const row = state.find((r) => r.year === p.year && r.champion === p.champion)
    return row && !recent.some((r) => r.id === row.id) ? [toPortrait(row)] : []
  })
  return [...recent, ...picks]
}

/** The decade a year falls in, as its first year: 1987 is 1980. The champions page groups a person under the decade of their latest win. */
const decadeOf = (year: number) => Math.floor(year / 10) * 10

export interface DecadeLink {
  /** "2020s" or "Earlier". */
  label: string
  /** The anchor on the champions page, "state-2020s". */
  anchor: string
}

/** The newest decade the links name; the oldest is the 1950s, and every decade before is "Earlier". */
const OLDEST_DECADE = 1950

/**
 * The decade links, 2020s down to the 1950s then Earlier, each pointing at a
 * decade heading the champions page really has. The page puts each person
 * under the decade of their latest win, so a decade nobody last won in has no
 * heading and no link. Earlier points at the newest such decade before 1950.
 */
export function decadeLinks(rows: readonly ApiChampion[]): DecadeLink[] {
  const latest = new Map<string, number>()
  for (const r of stateRows(rows)) latest.set(r.champion, Math.max(latest.get(r.champion) ?? 0, r.year))
  const present = new Set([...latest.values()].map(decadeOf))
  const out: DecadeLink[] = []
  for (let d = decadeOf(Math.max(OLDEST_DECADE, ...present)); d >= OLDEST_DECADE; d -= 10) {
    if (present.has(d)) out.push({ label: `${d}s`, anchor: `state-${d}s` })
  }
  const earlier = [...present].filter((d) => d < OLDEST_DECADE).sort((a, b) => b - a)[0]
  if (earlier !== undefined) out.push({ label: 'Earlier', anchor: `state-${earlier}s` })
  return out
}

// Membership

export const MEMBERSHIP_BENEFITS = [
  'Enter LCA tournaments across Louisiana',
  'Your member profile, linked to your US Chess ID',
  'The LCA newsletter by email',
  'A vote in LCA board elections',
  'Register and pay for events online',
  'Keep scholastic chess growing',
] as const
