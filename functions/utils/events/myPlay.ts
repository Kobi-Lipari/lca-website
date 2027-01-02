// functions/utils/events/myPlay.ts
//
// What GET /api/me adds to each of the person's entries (their children's
// included) about the games themselves, read only:
// - current_pairing, on a day of the event: the latest round posted in the
//   entry's section, and the player's board and color in it (both null for a
//   bye). Null when nothing is posted or the player is not in that round.
// - my_score, once the event is over: the points from the player's games in the
//   advertised rounds (a later round is a playoff and adds nothing),
//   or null when the site holds none.
// A round held back from the public page (utils/live/published) is held back
// here too.
import { isCancelled } from '../../../domain/events/cancelled'
import { scanDay } from '../../../domain/scanner/scanDay'
import { getDb } from '../../db/client'
import { settingOnFor } from '../siteSettings'
import { NEW_LIVE_ON, isOver, isPublicGame, publishedKeys } from '../live/published'

export interface CurrentPairing {
  round: number
  board: number | null
  color: 'white' | 'black' | null
}

interface Entry {
  tournament_id: string
  member_id: string
  section: string
  withdrawn_at?: string | null
  waitlisted_at?: string | null
  cancelled_at?: string | null
  tournament_date?: string | null
  tournament_end_date?: string | null
}

interface Game {
  tournament_id: string
  round: number
  board: number
  section: string
  section_id: string | null
  white_member_id: string | null
  black_member_id: string | null
  result: string
}

/** What a result is worth to the player on that side; null while there is none. */
function points(result: string, white: boolean): number | null {
  if (result === 'bye') return 1
  if (result === 'bye-half' || result === '1/2-1/2') return 0.5
  if (result === 'pending' || !result) return null
  return result.startsWith(white ? '1-0' : '0-1') ? 1 : 0
}

export async function withMyPlay<T extends Entry>(db: D1Database, entries: T[]): Promise<Array<T & { current_pairing: CurrentPairing | null; my_score: number | null }>> {
  const ids = [...new Set(entries.filter((e) => !e.withdrawn_at && !e.waitlisted_at).map((e) => e.tournament_id))]
  const today = scanDay()
  const first = (e: Entry) => (e.tournament_date ?? '').slice(0, 10)
  const last = (e: Entry) => (e.tournament_end_date ?? '').slice(0, 10) || first(e)
  // Only an event that has begun can have anything to say, so the games of the others are never read.
  const begun = ids.filter((id) => entries.some((e) => e.tournament_id === id && first(e) <= today))
  if (begun.length === 0) return entries.map((e) => ({ ...e, current_pairing: null, my_score: null }))

  const list = JSON.stringify(begun)
  const [events, rows] = await db.batch([
    db.prepare('SELECT id, status, live_state, rounds FROM tournaments WHERE id IN (SELECT value FROM json_each(?))').bind(list),
    db.prepare(
      `SELECT tournament_id, round, board, section, section_id, white_member_id, black_member_id, result
         FROM tournament_games WHERE tournament_id IN (SELECT value FROM json_each(?))`,
    ).bind(list),
  ])
  const state = new Map((events.results as unknown as Array<{ id: string; status: string; live_state: string; rounds: number }>).map((t) => [t.id, t]))
  let games = rows.results as unknown as Game[]
  if (NEW_LIVE_ON) {
    for (const id of begun) {
      const event = state.get(id)
      if (!event || !(await settingOnFor(db, 'live', id))) continue
      const published = await publishedKeys(getDb(db), id)
      games = games.filter((g) => g.tournament_id !== id || isPublicGame(g, published, isOver(event)))
    }
  }

  return entries.map((e) => {
    const event = state.get(e.tournament_id)
    const nothing = { ...e, current_pairing: null, my_score: null }
    if (!event || e.withdrawn_at || e.waitlisted_at || isCancelled(e.cancelled_at ?? undefined)) return nothing
    const here = games.filter((g) => g.tournament_id === e.tournament_id)
    const mine = here.filter((g) => g.white_member_id === e.member_id || g.black_member_id === e.member_id)
    if (isOver(event) || last(e) < today) {
      const scored = mine.filter((g) => !event.rounds || g.round <= event.rounds).map((g) => points(g.result, g.white_member_id === e.member_id)).filter((p): p is number => p !== null)
      return { ...nothing, my_score: scored.length > 0 ? scored.reduce((a, b) => a + b, 0) : null }
    }
    if (today < first(e)) return nothing
    const round = here.reduce((n, g) => (g.section === e.section && g.round > n ? g.round : n), 0)
    const game = mine.find((g) => g.section === e.section && g.round === round)
    if (!game) return nothing
    if (!game.black_member_id || !game.white_member_id) {
      return game.result.startsWith('bye') ? { ...nothing, current_pairing: { round, board: null, color: null } } : nothing
    }
    return { ...nothing, current_pairing: { round, board: game.board, color: game.white_member_id === e.member_id ? 'white' as const : 'black' as const } }
  })
}
