// functions/utils/results/archive.ts
//
// The finished LCA events, as the results index and Recent tournaments show
// them. Today an event's results are its own page (its standings, computed
// from its games), so this reads the events whose status is 'completed' and
// that have a game with a result, and computes each one's winners with the
// same standings the event page draws. No snapshot table is read: finalizing
// and the immutable snapshot arrive with the console's Finalize step, and
// this is the one place that then switches to them.
//
// Never a hidden draft (the listing condition, D26) and, once members can
// create events, never one of theirs: resultsEventWhere is the single place
// that second condition goes.
import { sectionWinners, winnersLine, type SectionWinners } from '../../../domain/news/winners'
import { listedWhere } from '../events/listing'
import { computeStandings } from '../events/tournament-manage'

export interface FinishedEvent {
  id: string
  name: string
  date: string
  end_date: string | null
  location: string
  is_state_championship: 0 | 1
  winners: SectionWinners[]
  winners_line: string
}

/**
 * The condition for an event that belongs in the archive besides being listed
 * and finished. No member-created event exists yet (nothing but LCA admins
 * and clubs' representatives create events); when one does, its mark goes here
 * and every reader of the archive follows.
 */
export function resultsEventWhere(alias: string): string {
  return `${listedWhere(alias)} AND ${alias}.status = 'completed'`
}

interface EventRow {
  id: string
  name: string
  date: string
  end_date: string | null
  location: string
  rounds: number
  is_state_championship: number
}

/** Games that carry a result: an event with none has nothing to show. */
const HAS_RESULT = `EXISTS (SELECT 1 FROM tournament_games g WHERE g.tournament_id = t.id AND g.result <> 'pending')`

async function winnersFor(db: D1Database, event: EventRow): Promise<SectionWinners[]> {
  const [games, roster] = await db.batch([
    db.prepare(
      `SELECT id, tournament_id, round, board, section, white_member_id, black_member_id, result
         FROM tournament_games WHERE tournament_id = ?`,
    ).bind(event.id),
    db.prepare(
      `SELECT r.member_id, m.full_name, r.section, r.rating_at_entry, m.uscf_rating
         FROM registrations r JOIN members m ON m.id = r.member_id
        WHERE r.tournament_id = ? AND r.waitlisted_at IS NULL`,
    ).bind(event.id),
  ])
  const standings = computeStandings(
    (games?.results ?? []) as never,
    (roster?.results ?? []) as Parameters<typeof computeStandings>[1],
    Number(event.rounds) || undefined,
  )
  return sectionWinners(standings)
}

function shape(event: EventRow, winners: SectionWinners[]): FinishedEvent {
  return {
    id: event.id,
    name: event.name,
    date: event.date,
    end_date: event.end_date,
    location: event.location,
    is_state_championship: event.is_state_championship ? 1 : 0,
    winners,
    winners_line: winnersLine(winners),
  }
}

/** The newest finished events first, `limit` of them, optionally one year's (by the event's first day). */
export async function finishedEvents(db: D1Database, options: { limit: number; year?: number | null; championshipOnly?: boolean }): Promise<FinishedEvent[]> {
  const where = [resultsEventWhere('t'), HAS_RESULT]
  const binds: Array<string | number> = []
  if (options.year) {
    where.push(`substr(t.date, 1, 4) = ?`)
    binds.push(String(options.year))
  }
  if (options.championshipOnly) where.push('t.is_state_championship = 1')
  const { results } = await db.prepare(
    `SELECT t.id, t.name, t.date, t.end_date, t.location, t.rounds, t.is_state_championship
       FROM tournaments t
      WHERE ${where.join(' AND ')}
      ORDER BY t.date DESC, t.name ASC
      LIMIT ?`,
  ).bind(...binds, options.limit).all<EventRow>()
  const rows = results ?? []
  const winners = await Promise.all(rows.map((row) => winnersFor(db, row)))
  return rows.map((row, i) => shape(row, winners[i]))
}

/** The years that have a finished event, newest first. */
export async function finishedYears(db: D1Database): Promise<number[]> {
  const { results } = await db.prepare(
    `SELECT DISTINCT substr(t.date, 1, 4) AS year FROM tournaments t
      WHERE ${resultsEventWhere('t')} AND ${HAS_RESULT} ORDER BY year DESC`,
  ).all<{ year: string }>()
  return (results ?? []).map((r) => Number(r.year)).filter((y) => Number.isInteger(y))
}
