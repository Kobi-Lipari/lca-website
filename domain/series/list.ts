// domain/series/list.ts
//
// The Grand Prix series list an admin keeps (Phase 5): its shape, its limits and
// one check that the server and the admin form both run, so a message from the
// server reads as one from the form. Pure; whether each event id names a real
// event is the server's to check.
import { DEFAULT_SCORING, type SeriesScoring } from './scoring'

export interface SeriesEntry {
  id: number
  name: string
  season: string
  scoring: SeriesScoring
  /** Tournament ids, in the order the admin chose them. */
  events: string[]
}

export const SERIES_LIMITS = { series: 20, events: 60, name: 80, season: 20, places: 20, points: 1000 } as const

export type CleanedList = { error: string; list: null } | { error: null; list: SeriesEntry[] }

const fail = (error: string): CleanedList => ({ error, list: null })
const isPoints = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= SERIES_LIMITS.points

/** Points as an admin types them: "10, 8, 6, 5" (commas, spaces or both). Null when any part is not a number. */
export function parsePlacePoints(text: string): number[] | null {
  const parts = text.split(/[\s,]+/).filter(Boolean)
  const nums = parts.map(Number)
  return parts.length > 0 && nums.every(isPoints) ? nums : null
}

/** Checks a whole list. Ids already present are kept; an entry with none gets the next free one. Names and seasons are trimmed. */
export function cleanSeriesList(input: unknown): CleanedList {
  if (!Array.isArray(input)) return fail('The series list is missing.')
  if (input.length > SERIES_LIMITS.series) return fail(`There can be at most ${SERIES_LIMITS.series} series.`)
  const taken = new Set<number>()
  for (const item of input) {
    const id = (item as { id?: unknown } | null)?.id
    if (typeof id === 'number' && Number.isInteger(id) && id >= 1) {
      if (taken.has(id)) return fail('Two series share one id.')
      taken.add(id)
    }
  }
  let next = Math.max(0, ...taken) + 1
  const out: SeriesEntry[] = []
  const seen = new Set<string>()
  for (const [i, raw] of input.entries()) {
    const label = `Series ${i + 1}`
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return fail(`${label} is not readable.`)
    const o = raw as Record<string, unknown>
    const name = typeof o.name === 'string' ? o.name.trim() : ''
    if (!name) return fail(`${label} needs a name.`)
    if (name.length > SERIES_LIMITS.name) return fail(`${label}'s name is over ${SERIES_LIMITS.name} characters.`)
    const season = typeof o.season === 'string' ? o.season.trim() : ''
    if (!season) return fail(`${name} needs a season, such as 2026-27.`)
    if (season.length > SERIES_LIMITS.season) return fail(`${name}'s season is over ${SERIES_LIMITS.season} characters.`)
    const key = `${name.toLowerCase()}|${season.toLowerCase()}`
    if (seen.has(key)) return fail(`${name} for ${season} is listed twice.`)
    seen.add(key)

    const s = (o.scoring ?? DEFAULT_SCORING) as Partial<SeriesScoring>
    if (!Array.isArray(s.placePoints) || s.placePoints.length < 1 || s.placePoints.length > SERIES_LIMITS.places || !s.placePoints.every(isPoints)) {
      return fail(`${name}: give the points for each place as numbers from 0 to ${SERIES_LIMITS.points}, for 1 to ${SERIES_LIMITS.places} places.`)
    }
    if (!isPoints(s.participation)) return fail(`${name}: the points for playing must be a number from 0 to ${SERIES_LIMITS.points}.`)
    if (s.bestOf !== null && s.bestOf !== undefined && !(Number.isInteger(s.bestOf) && s.bestOf >= 1 && s.bestOf <= SERIES_LIMITS.events)) {
      return fail(`${name}: "best events counted" must be a whole number from 1 to ${SERIES_LIMITS.events}, or blank to count them all.`)
    }
    if (s.tieRule !== 'share' && s.tieRule !== 'top') return fail(`${name}: choose how tied players are scored.`)

    if (!Array.isArray(o.events)) return fail(`${name}: the events are missing.`)
    if (o.events.length > SERIES_LIMITS.events) return fail(`${name} can list at most ${SERIES_LIMITS.events} events.`)
    const events: string[] = []
    for (const e of o.events) {
      if (typeof e !== 'string' || e.trim() === '' || e.length > 100) return fail(`${name}: an event is not readable.`)
      if (events.includes(e.trim())) return fail(`${name} lists an event twice.`)
      events.push(e.trim())
    }

    const idIn = o.id
    const id = typeof idIn === 'number' && Number.isInteger(idIn) && idIn >= 1 ? idIn : next++
    out.push({ id, name, season, scoring: { placePoints: [...s.placePoints], participation: s.participation, bestOf: s.bestOf ?? null, tieRule: s.tieRule }, events })
  }
  return { error: null, list: out }
}
