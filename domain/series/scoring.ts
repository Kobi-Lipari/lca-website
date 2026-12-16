// domain/series/scoring.ts
//
// Grand Prix series standings (Phase 5): pure scoring from each event's final
// placings. No database, no clock, no outside service. The caller reads the
// placings from the finalized events and passes them in; this file decides
// the points, the tie rules and the order.

/** How a series scores. Stored as a series' scoring_json. */
export interface SeriesScoring {
  /** Points for first, second, third and so on. Places past the end earn `participation`. */
  placePoints: readonly number[]
  /** Points for finishing in any place past `placePoints`, and for every player who played. */
  participation: number
  /** Only a player's best N events count; null counts them all. */
  bestOf: number | null
  /**
   * Players level on a place in one event: 'share' gives each the average of
   * the places they span (two tied for first share first and second), 'top'
   * gives each the points of the highest place they span.
   */
  tieRule: 'share' | 'top'
}

export const DEFAULT_SCORING: SeriesScoring = { placePoints: [10, 8, 6, 5, 4, 3, 2, 1], participation: 1, bestOf: null, tieRule: 'share' }

/** One player's finish in one event. `place` is the event's own place; equal places are a tie. */
export interface EventPlacing {
  playerId: string
  place: number
}

export interface SeriesEventInput {
  eventId: string
  placings: readonly EventPlacing[]
}

export interface SeriesEventScore {
  eventId: string
  place: number
  points: number
  /** Whether this event is one of the player's best N. */
  counted: boolean
}

export interface SeriesRow {
  playerId: string
  /** 1-based, equal for tied players. */
  place: number
  /** "3", or "T-3" when others share it. */
  placeLabel: string
  total: number
  events: SeriesEventScore[]
}

/** Points for a finish at `place` with `tiedCount` players level on it, under the scoring. */
export function pointsFor(place: number, tiedCount: number, scoring: SeriesScoring): number {
  const at = (p: number) => (p >= 1 && p <= scoring.placePoints.length ? scoring.placePoints[p - 1] : scoring.participation)
  const count = Math.max(1, tiedCount)
  if (scoring.tieRule === 'top' || count === 1) return at(place)
  let sum = 0
  for (let i = 0; i < count; i++) sum += at(place + i)
  return sum / count
}

const round2 = (n: number) => Math.round(n * 100) / 100

/** Checks a stored scoring and fills what is missing; anything unusable falls back to the default. */
export function readScoring(raw: unknown): SeriesScoring {
  if (typeof raw !== 'object' || raw === null) return DEFAULT_SCORING
  const o = raw as Record<string, unknown>
  const pts = Array.isArray(o.placePoints) && o.placePoints.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0) ? (o.placePoints as number[]) : DEFAULT_SCORING.placePoints
  const part = typeof o.participation === 'number' && Number.isFinite(o.participation) && o.participation >= 0 ? o.participation : DEFAULT_SCORING.participation
  const best = typeof o.bestOf === 'number' && Number.isInteger(o.bestOf) && o.bestOf >= 1 ? o.bestOf : null
  return { placePoints: pts, participation: part, bestOf: best, tieRule: o.tieRule === 'top' ? 'top' : 'share' }
}

/**
 * The series table. Order: total points; then the number of firsts, seconds,
 * thirds and so on (more of the better finish wins); then more events played;
 * a player still level shares the place. Names are not an input here, so a
 * caller sorts equal places by name for display.
 */
export function seriesStandings(events: readonly SeriesEventInput[], scoring: SeriesScoring = DEFAULT_SCORING): SeriesRow[] {
  const byPlayer = new Map<string, SeriesEventScore[]>()
  for (const ev of events) {
    const tied = new Map<number, number>()
    const seen = new Set<string>()
    const valid = ev.placings.filter((p) => Number.isInteger(p.place) && p.place >= 1 && !seen.has(p.playerId) && (seen.add(p.playerId), true))
    for (const p of valid) tied.set(p.place, (tied.get(p.place) ?? 0) + 1)
    for (const p of valid) {
      const list = byPlayer.get(p.playerId) ?? []
      list.push({ eventId: ev.eventId, place: p.place, points: round2(pointsFor(p.place, tied.get(p.place) ?? 1, scoring)), counted: true })
      byPlayer.set(p.playerId, list)
    }
  }

  const rows = [...byPlayer.entries()].map(([playerId, scores]) => {
    if (scoring.bestOf !== null && scores.length > scoring.bestOf) {
      const keep = new Set([...scores].sort((a, b) => b.points - a.points || a.place - b.place || a.eventId.localeCompare(b.eventId)).slice(0, scoring.bestOf))
      for (const s of scores) s.counted = keep.has(s)
    }
    const total = round2(scores.filter((s) => s.counted).reduce((n, s) => n + s.points, 0))
    return { playerId, total, events: scores }
  })

  const finishes = (r: { events: SeriesEventScore[] }, place: number) => r.events.filter((e) => e.counted && e.place === place).length
  const deepest = Math.max(0, ...rows.flatMap((r) => r.events.map((e) => e.place)))
  const compare = (a: (typeof rows)[number], b: (typeof rows)[number]) => {
    if (a.total !== b.total) return b.total - a.total
    for (let p = 1; p <= deepest; p++) {
      const d = finishes(b, p) - finishes(a, p)
      if (d !== 0) return d
    }
    return b.events.length - a.events.length
  }
  rows.sort((a, b) => compare(a, b) || a.playerId.localeCompare(b.playerId))

  const out: SeriesRow[] = []
  rows.forEach((r, i) => {
    const place = i > 0 && compare(rows[i - 1], r) === 0 ? out[i - 1].place : i + 1
    out.push({ playerId: r.playerId, place, placeLabel: String(place), total: r.total, events: r.events.sort((a, b) => a.eventId.localeCompare(b.eventId)) })
  })
  for (const r of out) if (out.filter((o) => o.place === r.place).length > 1) r.placeLabel = `T-${r.place}`
  return out
}
