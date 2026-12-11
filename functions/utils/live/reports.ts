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
export const REPORT_NOT_YOUR_GAME = 'Only the two players of a game can report its result.'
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

/** Writes a player's report: the caller's earlier open report is marked replaced and the new one added, in one batch. */
export async function writeReport(db: D1Database, game: GameRow, memberId: string, side: ReportSide, result: string): Promise<void> {
  await db.batch([
    db.prepare("UPDATE result_reports SET status = 'replaced' WHERE game_id = ? AND reporter_member_id = ? AND status = 'open'")
      .bind(game.id, memberId),
    db.prepare(
      `INSERT INTO result_reports (game_id, tournament_id, round, reporter_member_id, reporter_side, result, status)
       VALUES (?, ?, ?, ?, ?, ?, 'open')`,
    ).bind(game.id, game.tournament_id, game.round, memberId, side, result),
  ])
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

/**
 * Marks a game's open reports once a director has put a result on it: 'accepted' where the report matches, 'overridden'
 * where it does not. A game with no open report changes nothing. Returns the two counts.
 */
export async function resolveReports(
  db: D1Database,
  gameId: string,
  result: string,
  resolvedBy: string,
): Promise<{ accepted: number; overridden: number }> {
  const [accepted, overridden] = await db.batch([
    db.prepare(
      `UPDATE result_reports SET status = 'accepted', resolved_by = ?, resolved_at = datetime('now')
       WHERE game_id = ? AND status = 'open' AND result = ?`,
    ).bind(resolvedBy, gameId, result),
    db.prepare(
      `UPDATE result_reports SET status = 'overridden', resolved_by = ?, resolved_at = datetime('now')
       WHERE game_id = ? AND status = 'open'`,
    ).bind(resolvedBy, gameId),
  ])
  return { accepted: accepted.meta.changes ?? 0, overridden: overridden.meta.changes ?? 0 }
}

/** Stamps who confirmed a game's result and when. */
export function confirmStatement(db: D1Database, gameId: string, memberId: string): D1PreparedStatement {
  return db
    .prepare("UPDATE tournament_games SET result_confirmed_by = ?, result_confirmed_at = datetime('now') WHERE id = ?")
    .bind(memberId, gameId)
}
