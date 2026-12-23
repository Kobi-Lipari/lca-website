// functions/utils/live/liveNow.ts
//
// Which listed LCA events are being played at `nowMs` (GET /api/live/now).
//
// An event is live while live_state is 'live' and either its current round
// still has games without a result, or every game of it has one and the next
// round's scheduled day is today (America/Chicago). From the moment the last
// published round's results are all in until the next round's day it is off,
// and it is off once its last round is done. A stale event, one whose last
// day was before yesterday, is never live. Round times come from the
// primary schedule through schedulesRepo, never the legacy JSON column.
import type { LiveNowEvent } from '../../../domain/contracts/live'
import { primarySchedule } from '../../../domain/events/schedules'
import { zonedParts } from '../../../domain/format/date'
import { lcaTimeToMs } from '../../../domain/format/centralTime'
import { getDb } from '../../db/client'
import { listedWhere } from '../events/listing'
import { loadSchedules } from '../events/schedulesRepo'

interface Row {
  id: string
  name: string
  date: string
  end_date: string | null
  rounds: number
  current_round: number | null
}

const day = (ms: number): string => {
  const p = zonedParts(ms)
  return p ? `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}` : ''
}

/** Whether a game list has a played game with no result yet. */
function hasOpenGame(results: Array<{ result: string }>): boolean {
  return results.some((g) => g.result === 'pending')
}

export async function liveNowEvents(d1: D1Database, nowMs: number): Promise<LiveNowEvent[]> {
  const { results } = await d1.prepare(
    `SELECT t.id, t.name, t.date, t.end_date, t.rounds, t.current_round
       FROM tournaments t
      WHERE ${listedWhere('t')} AND t.live_state = 'live' AND t.status <> 'completed' AND t.current_round IS NOT NULL
      ORDER BY t.date, t.id`,
  ).all<Row>()
  const today = day(nowMs)
  const yesterday = day(nowMs - 86_400_000)
  const db = getDb(d1)
  const out: Array<LiveNowEvent & { startsAt: number }> = []

  for (const t of results ?? []) {
    const last = (t.end_date || t.date).slice(0, 10)
    if (last < yesterday) continue
    const round = t.current_round as number
    const pub = await d1.prepare(
      `SELECT MAX(published_at) AS at FROM round_publications WHERE tournament_id = ? AND round = ?`,
    ).bind(t.id, round).first<{ at: string | null }>()
    if (!pub?.at) continue
    const games = await d1.prepare(
      `SELECT g.result FROM tournament_games g
         JOIN round_publications p ON p.tournament_id = g.tournament_id AND p.round = g.round AND p.section_id = g.section_id
        WHERE g.tournament_id = ? AND g.round = ? AND g.white_member_id IS NOT NULL AND g.black_member_id IS NOT NULL`,
    ).bind(t.id, round).all<{ result: string }>()
    const rounds = primarySchedule(await loadSchedules(db, t.id))?.rounds ?? []
    const startOf = (r: number) => {
      const s = rounds.find((x) => x.round === r)
      return s?.date ? `${s.date}${s.time ? ` ${s.time}` : ''}` : ''
    }
    let live = hasOpenGame(games.results ?? [])
    if (!live) {
      const next = rounds.find((x) => x.round === round + 1)
      live = Boolean(next?.date && next.date.slice(0, 10) === today)
    }
    if (!live) continue
    out.push({
      tournamentId: t.id,
      name: t.name,
      href: `/tournaments/${t.id}/pairings`,
      round,
      roundsTotal: Number(t.rounds) || round,
      publishedAt: pub.at,
      startsAt: startOf(round) ? lcaTimeToMs(startOf(round)) : Date.parse(`${pub.at.replace(' ', 'T')}Z`),
    })
  }
  out.sort((a, b) => a.startsAt - b.startsAt || a.tournamentId.localeCompare(b.tournamentId))
  return out.map((e) => ({ tournamentId: e.tournamentId, name: e.name, href: e.href, round: e.round, roundsTotal: e.roundsTotal, publishedAt: e.publishedAt }))
}
