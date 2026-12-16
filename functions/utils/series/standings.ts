// functions/utils/series/standings.ts
//
// Reads one Grand Prix series and works out its table (Phase 5). The series
// are a list an admin keeps in site_settings under SERIES_SETTING_KEY, a JSON
// array of { id, name, season, scoring, events: [tournament id] }, until the
// series tables of the spec (series, series_events) get a migration number.
// Each event
// that counts is read the way the live pages read it (loadLive), so the final
// standings of an event here are the final standings its own page shows. Only
// finished events count. A player's place in an event is their place in their
// section; scoring is domain/series/scoring.ts.
import type { SeriesStandingsResponse } from '../../../domain/contracts/series'
import { readScoring, seriesStandings } from '../../../domain/series/scoring'
import { loadLive } from '../live/liveAnswer'

/** The site_settings key holding the list of series. */
export const SERIES_SETTING_KEY = 'gp_series'

interface SeriesRead { id: number; name: string; season: string; scoring: unknown; events: string[] }

/** The stored list, keeping only well-formed entries; anything unreadable is no series. */
export function readSeriesList(raw: string | null | undefined): SeriesRead[] {
  let parsed: unknown
  try { parsed = raw ? JSON.parse(raw) : [] } catch { return [] }
  if (!Array.isArray(parsed)) return []
  const out: SeriesRead[] = []
  for (const item of parsed) {
    if (typeof item !== 'object' || item === null) continue
    const o = item as Record<string, unknown>
    if (!Number.isInteger(o.id) || typeof o.name !== 'string' || typeof o.season !== 'string') continue
    const events = Array.isArray(o.events) ? o.events.filter((e): e is string => typeof e === 'string' && e !== '') : []
    out.push({ id: o.id as number, name: o.name, season: o.season, scoring: o.scoring, events: [...new Set(events)] })
  }
  return out
}

/** The series' table, or null when there is no such series. */
export async function loadSeriesStandings(d1: D1Database, seriesId: number, nowMs: number): Promise<SeriesStandingsResponse | null> {
  const stored = await d1.prepare('SELECT value FROM site_settings WHERE key = ?').bind(SERIES_SETTING_KEY).first<{ value: string }>()
  const series = readSeriesList(stored?.value).find((x) => x.id === seriesId)
  if (!series) return null
  const scoring = readScoring(series.scoring)

  const events: SeriesStandingsResponse['events'] = []
  const inputs: Array<{ eventId: string; placings: Array<{ playerId: string; place: number }> }> = []
  const names = new Map<string, string>()
  for (const tournament_id of series.events) {
    const live = await loadLive(d1, tournament_id, nowMs)
    if (!live || (live.tournament.status !== 'completed' && live.tournament.liveState !== 'finished')) continue
    events.push({ id: live.tournament.id, name: live.tournament.name, date: live.tournament.date })
    inputs.push({ eventId: live.tournament.id, placings: live.standings.map((s) => ({ playerId: s.member_id, place: s.place })) })
    for (const s of live.standings) names.set(s.member_id, s.full_name)
  }
  events.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))

  const rows = seriesStandings(inputs, scoring)
    .map((r) => ({ ...r, name: names.get(r.playerId) ?? '' }))
    .sort((a, b) => a.place - b.place || a.name.localeCompare(b.name))
  return { series: { id: series.id, name: series.name, season: series.season }, events, rows }
}
