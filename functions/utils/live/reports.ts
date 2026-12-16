// functions/utils/live/reports.ts
//
// Result reports (WS07, resultReports): a player's own word on how a game
// ended, as a steer for the director. A report never sets a result:
// tournament_games.result stays the only result, written by the director and
// admin paths alone, which also stamp result_confirmed_by and
// result_confirmed_at. Changing a report marks the earlier row 'replaced' and
// adds a new one, so every report is kept. Confirming or entering a result
// marks the game's open reports 'accepted' where they match and 'overridden'
// where they do not; a result entered with no report touches no report row.
//
// No public endpoint reads result_reports. The two players of a game and
// whoever requireTournamentManager admits for the event are the only readers.

/**
 * Set: the player's Report your result, the director's queue of reported results and the confirm that answers
 * them, on the server (functions/api/tournaments/[id]/games/[gameId]/report.ts and the two admin routes beside the
 * games), which answer 404 while it is unset (the player route before reading anything, the two admin routes after their guard). Turned on with resultReports in
 * src/lib/features.ts, in the same change; test/unit/result-reports-switch.test.ts holds the two equal.
 */
export const RESULT_REPORTS_ON = false

/** The reports one member may send in an hour, whatever the games: a steer, so a handful is plenty. */
export const REPORTS_AN_HOUR = 20
/** The rate limit's route name. */
export const REPORT_ROUTE = 'result-report'

export const REPORT_NOT_FOUND = 'Not found'
export const REPORT_NOT_YOUR_GAME = 'Only the two players of a game, or a parent of one of them, can report its result.'
export const REPORT_CHANGED = 'This board changed while you were reporting. Reload it and try again.'
export const REPORT_NOT_STARTED = 'This round has not started yet.'
export const REPORT_CONFIRMED = 'Your TD has already confirmed this result.'
export const REPORT_NO_OPPONENT = 'This board has no opponent, so there is no result to report.'
export const REPORT_TOO_MANY = 'You have reported a lot of results this hour. Try again in a little while.'
export const REPORT_BAD_RESULT = 'Choose I won, Draw or I lost.'

export type ReportSide = 'white' | 'black'

export interface GameRow {
  id: string
  tournament_id: string
  round: number
  board: number
  section: string
  section_id: string | null
  white_member_id: string | null
  black_member_id: string | null
  result: string
  result_confirmed_at: string | null
}

export interface ReportRow {
  id: number
  game_id: string
  reporter_member_id: string
  reporter_side: ReportSide
  result: string
  status: string
  reported_at: string
}

/** The game of an event, or null. */
export function loadGame(db: D1Database, tournamentId: string, gameId: string): Promise<GameRow | null> {
  return db
    .prepare(
      `SELECT id, tournament_id, round, board, section, section_id, white_member_id, black_member_id, result, result_confirmed_at
       FROM tournament_games WHERE id = ? AND tournament_id = ?`,
    )
    .bind(gameId, tournamentId)
    .first<GameRow>()
}

/** Which side a member plays in a game, or null for anyone else. */
export function sideOf(game: GameRow, memberId: string): ReportSide | null {
  if (game.white_member_id === memberId) return 'white'
  if (game.black_member_id === memberId) return 'black'
  return null
}

/**
 * Which side a member may report for: the side they play, or the side of their own child (a profile whose
 * guardian_id is theirs) who plays the game. A parent of both players, which no real household has, gets null rather
 * than a guess. Anyone else gets null.
 */
export async function reportingSide(db: D1Database, game: GameRow, memberId: string): Promise<ReportSide | null> {
  const own = sideOf(game, memberId)
  if (own) return own
  const players = [game.white_member_id, game.black_member_id].filter((id): id is string => id !== null)
  if (players.length === 0) return null
  const { results } = await db
    .prepare(`SELECT id FROM members WHERE guardian_id = ? AND id IN (${players.map(() => '?').join(', ')})`)
    .bind(memberId, ...players)
    .all<{ id: string }>()
  const children = (results ?? []).map((r) => r.id)
  if (children.length !== 1) return null
  return sideOf(game, children[0])
}

/** A stored time, "2026-12-01 14:05:00" or ISO, as a moment; NaN when it cannot be read. */
export function momentOf(stored: string): number {
  const text = /[zZ]|[+-]\d\d:?\d\d$/.test(stored) ? stored : `${stored.replace(' ', 'T')}Z`
  return Date.parse(text)
}

/** Whether the game's round is published for its section and its publication time has come. */
export async function roundStarted(db: D1Database, game: GameRow, now: Date = new Date()): Promise<boolean> {
  if (!game.section_id) return false
  const row = await db
    .prepare('SELECT published_at FROM round_publications WHERE tournament_id = ? AND round = ? AND section_id = ?')
    .bind(game.tournament_id, game.round, game.section_id)
    .first<{ published_at: string }>()
  if (!row) return false
  const at = momentOf(row.published_at)
  return Number.isFinite(at) && at <= now.getTime()
}

/** Whether a director or admin has put a result on the game. */
export function hasDirectorResult(game: GameRow): boolean {
  return game.result_confirmed_at !== null || game.result !== 'pending'
}

/**
 * The condition every report write holds inside its own statement, so the game cannot change between the route's
 * check and the write: no director's result, the same two players, and the round still published for the section.
 * Binds, in order: game id, white, black, tournament, round, section id.
 */
const STILL_OPEN = `EXISTS (
  SELECT 1 FROM tournament_games g
   WHERE g.id = ? AND g.result = 'pending' AND g.result_confirmed_at IS NULL
     AND g.white_member_id IS ? AND g.black_member_id IS ?
     AND EXISTS (SELECT 1 FROM round_publications p WHERE p.tournament_id = ? AND p.round = ? AND p.section_id = ?))`

function stillOpenBinds(game: GameRow): [string, string | null, string | null, string, number, string | null] {
  return [game.id, game.white_member_id, game.black_member_id, game.tournament_id, game.round, game.section_id]
}

/**
 * Writes a report: the reporter's earlier open report is marked replaced and the new one added, in one batch, and
 * both only while the game is still as the caller read it (no director's result, the same players, the round still
 * published). Answers false when the game changed in between, with nothing written.
 */
export async function writeReport(db: D1Database, game: GameRow, memberId: string, side: ReportSide, result: string): Promise<boolean> {
  const [, inserted] = await db.batch([
    db.prepare(`UPDATE result_reports SET status = 'replaced' WHERE game_id = ? AND reporter_member_id = ? AND status = 'open' AND ${STILL_OPEN}`)
      .bind(game.id, memberId, ...stillOpenBinds(game)),
    db.prepare(
      `INSERT INTO result_reports (game_id, tournament_id, round, reporter_member_id, reporter_side, result, status)
       SELECT ?, ?, ?, ?, ?, ?, 'open' WHERE ${STILL_OPEN}`,
    ).bind(game.id, game.tournament_id, game.round, memberId, side, result, ...stillOpenBinds(game)),
  ])
  return (inserted.meta.changes ?? 0) > 0
}

/** The reports of a game the caller may see: their own and the opponent's, each open or resolved, never a replaced one. */
export async function reportsFor(db: D1Database, gameId: string): Promise<ReportRow[]> {
  const found = await db
    .prepare(
      `SELECT id, game_id, reporter_member_id, reporter_side, result, status, reported_at
       FROM result_reports WHERE game_id = ? AND status <> 'replaced' ORDER BY id`,
    )
    .bind(gameId)
    .all<ReportRow>()
  return found.results
}

/** The two statements that settle a game's open reports once a director has put a result on it: 'accepted' where the report matches, 'overridden' where it does not. */
export function resolveStatements(db: D1Database, gameId: string, result: string, resolvedBy: string): D1PreparedStatement[] {
  return [
    db.prepare(
      `UPDATE result_reports SET status = 'accepted', resolved_by = ?, resolved_at = datetime('now')
       WHERE game_id = ? AND status = 'open' AND result = ?`,
    ).bind(resolvedBy, gameId, result),
    db.prepare(
      `UPDATE result_reports SET status = 'overridden', resolved_by = ?, resolved_at = datetime('now')
       WHERE game_id = ? AND status = 'open'`,
    ).bind(resolvedBy, gameId),
  ]
}

/**
 * Marks a game's open reports once a director has put a result on it: 'accepted' where the report matches,
 * 'overridden' where it does not. A game with no open report changes nothing. Returns the two counts.
 */
export async function resolveReports(
  db: D1Database,
  gameId: string,
  result: string,
  resolvedBy: string,
): Promise<{ accepted: number; overridden: number }> {
  const [accepted, overridden] = await db.batch(resolveStatements(db, gameId, result, resolvedBy))
  return { accepted: accepted.meta.changes ?? 0, overridden: overridden.meta.changes ?? 0 }
}

/** Stamps who confirmed a game's result and when. */
export function confirmStatement(db: D1Database, gameId: string, memberId: string): D1PreparedStatement {
  return db
    .prepare("UPDATE tournament_games SET result_confirmed_by = ?, result_confirmed_at = datetime('now') WHERE id = ?")
    .bind(memberId, gameId)
}
