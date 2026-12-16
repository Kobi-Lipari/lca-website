// src/areas/series/draftModel.ts
//
// The series admin form's drafts: a series as its text boxes hold it, and the check that turns them into the list the
// server reads. No React.
import { cleanSeriesList, parsePlacePoints, type SeriesEntry } from '@domain/series/list'

export interface PickerEvent { id: string; name: string; date: string }

export interface Draft {
  key: string
  id: number | null
  name: string
  season: string
  points: string
  participation: string
  bestOf: string
  tieRule: 'share' | 'top'
  events: string[]
}

export const toDraft = (s: SeriesEntry): Draft => ({
  key: `s${s.id}`, id: s.id, name: s.name, season: s.season, points: s.scoring.placePoints.join(', '),
  participation: String(s.scoring.participation), bestOf: s.scoring.bestOf === null ? '' : String(s.scoring.bestOf), tieRule: s.scoring.tieRule, events: s.events,
})

export const blankDraft = (n: number): Draft => ({ key: `new${n}`, id: null, name: '', season: '', points: '10, 8, 6, 5, 4, 3, 2, 1', participation: '1', bestOf: '', tieRule: 'share', events: [] })

/** The drafts as the body the server reads, or the sentence that says what to fix. */
export function draftsToEntries(drafts: readonly Draft[]): { error: string; list: null } | { error: null; list: SeriesEntry[] } {
  const body: unknown[] = []
  for (const [i, d] of drafts.entries()) {
    const places = parsePlacePoints(d.points)
    const label = d.name.trim() || `Series ${i + 1}`
    if (!places) return { error: `${label}: write the points for each place as numbers, such as 10, 8, 6.`, list: null }
    const part = d.participation.trim() === '' ? NaN : Number(d.participation)
    const best = d.bestOf.trim() === '' ? null : Number(d.bestOf)
    body.push({ ...(d.id === null ? {} : { id: d.id }), name: d.name, season: d.season, scoring: { placePoints: places, participation: part, bestOf: best, tieRule: d.tieRule }, events: d.events })
  }
  return cleanSeriesList(body)
}

