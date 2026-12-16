// functions/utils/scan/games.ts
//
// Reading scanned games (WS15): who may open one, and the answer every
// endpoint about a game builds from its row.
//
// Nobody browses another person's games (D28, D9). A game opens for the
// profile's own login and that profile's guardians, and for nobody else: an
// LCA admin and the opponent get the same 404 as an unknown id. A guardian is
// read from members.guardian_id, the family link the site has today; the
// spec's member_guardians table is not in the tree yet.

import type { ScannedGameDetail, ScannedGameSummary } from '../../../domain/contracts/scanner'
import { addDays, scanDayOfStored } from '../../../domain/scanner/scanDay'
import { PHOTO_DAYS, type GameState, type ScanStage } from '../../../domain/scanner/words'

/** A scanned game's row with its job's columns and its owner's family link, as the readers here select it. */
export interface GameRow {
  id: string
  job_id: string
  member_id: string
  suggested_member_id: string | null
  status: 'reading' | 'unreadable' | 'to_check' | 'checked'
  flags_open: number | null
  fixes_json: string | null
  pgn: string | null
  final_fen: string | null
  move_count: number | null
  white_name: string | null
  black_name: string | null
  white_rating: number | null
  black_rating: number | null
  event_name: string | null
  section: string | null
  round: number | null
  board: number | null
  played_on: string | null
  result: '1-0' | '0-1' | '1/2-1/2' | '*' | null
  game_id: string | null
  suggested_game_id: string | null
  linked_at: string | null
  linked_by: string | null
  hidden_by_opponent_at: string | null
  hidden_by: string | null
  share_slug: string | null
  keep_photo: number
  created_at: string
  updated_at: string | null
  job_status: 'reading' | 'read' | 'unreadable' | 'failed'
  job_pages: number
  job_started_by: string
  job_reading_json: string | null
  job_notes_json: string | null
  job_sheet_result: '1-0' | '0-1' | '1/2-1/2' | null
  job_photos_deleted_at: string | null
  job_created_at: string
  owner_guardian_id: string | null
  owner_sharing_allowed_at: string | null
}

/** The columns every reader here selects, from scanned_games g, scan_jobs j and the owner's row m. */
export const GAME_COLUMNS = `g.*,
  j.status AS job_status, j.pages AS job_pages, j.started_by AS job_started_by, j.reading_json AS job_reading_json,
  j.notes_json AS job_notes_json, j.sheet_result AS job_sheet_result, j.photos_deleted_at AS job_photos_deleted_at,
  j.created_at AS job_created_at,
  m.guardian_id AS owner_guardian_id, m.game_sharing_allowed_at AS owner_sharing_allowed_at`

export const GAME_FROM = `scanned_games g JOIN scan_jobs j ON j.id = g.job_id JOIN members m ON m.id = g.member_id`

/** The game, when the caller is its profile's own login or that profile's guardian; otherwise null (a 404). */
export async function gameForCaller(db: D1Database, gameId: string, callerId: string): Promise<GameRow | null> {
  return db
    .prepare(`SELECT ${GAME_COLUMNS} FROM ${GAME_FROM} WHERE g.id = ?1 AND (g.member_id = ?2 OR m.guardian_id = ?2)`)
    .bind(gameId, callerId)
    .first<GameRow>()
}

/** The caller's own profile and every child profile they look after (members.guardian_id), the caller first. */
export async function ownedProfiles(db: D1Database, callerId: string): Promise<string[]> {
  const { results } = await db
    .prepare('SELECT id FROM members WHERE guardian_id = ? ORDER BY created_at ASC, rowid ASC')
    .bind(callerId)
    .all<{ id: string }>()
  return [callerId, ...(results ?? []).map((r) => r.id)]
}

/** The game's state in words' terms: the row's own status, read with its job's for a draft still marked reading. */
export function gameState(row: Pick<GameRow, 'status' | 'job_status'>): GameState {
  if (row.status !== 'reading') return row.status
  if (row.job_status === 'failed') return 'failed'
  if (row.job_status === 'unreadable') return 'unreadable'
  if (row.job_status === 'read') return 'to_check'
  return 'reading'
}

/** Where the job is: reading the handwriting until the reading is stored, then matching it to the pairings. */
export function jobStage(job: { status: GameRow['job_status']; reading_json: string | null }): ScanStage {
  if (job.status === 'reading') return job.reading_json === null ? 'reading' : 'matching'
  if (job.status === 'read') return 'ready'
  return job.status
}

/** A JSON column read back, or the fallback when it is empty or does not parse. */
export function parsedJson<T>(text: string | null, fallback: T): T {
  if (text === null) return fallback
  try {
    return JSON.parse(text) as T
  } catch {
    return fallback
  }
}

function photoDeletesOn(row: GameRow): string | null {
  if (row.keep_photo === 1 || row.job_photos_deleted_at !== null) return null
  const day = scanDayOfStored(row.job_created_at)
  return day === null ? null : addDays(day, PHOTO_DAYS)
}

export function gameSummary(row: GameRow): ScannedGameSummary {
  return {
    id: row.id,
    memberId: row.member_id,
    state: gameState(row),
    flagsOpen: row.flags_open,
    whiteName: row.white_name,
    blackName: row.black_name,
    whiteRating: row.white_rating,
    blackRating: row.black_rating,
    eventName: row.event_name,
    section: row.section,
    round: row.round,
    board: row.board,
    playedOn: row.played_on,
    result: row.result,
    finalFen: row.final_fen,
    moveCount: row.move_count,
    tournamentGameId: row.game_id,
    linked: row.linked_at !== null && row.game_id !== null,
    shared: row.share_slug !== null,
    photoKept: row.keep_photo === 1,
    photoAvailable: row.keep_photo === 1 || row.job_photos_deleted_at === null,
    photoDeletesOn: photoDeletesOn(row),
    createdAt: row.created_at,
  }
}

/** A junior's game: the profile has a guardian (D15's test). Sharing it needs the guardian's OK. */
export function isJunior(row: Pick<GameRow, 'owner_guardian_id'>): boolean {
  return row.owner_guardian_id !== null
}

export function sharingAllowed(row: Pick<GameRow, 'owner_guardian_id' | 'owner_sharing_allowed_at'>): boolean {
  return !isJunior(row) || row.owner_sharing_allowed_at !== null
}

export function gameDetail(row: GameRow): ScannedGameDetail {
  return {
    ...gameSummary(row),
    jobId: row.job_id,
    pages: row.job_pages,
    stage: jobStage({ status: row.job_status, reading_json: row.job_reading_json }),
    reading: parsedJson<unknown[] | null>(row.job_reading_json, null),
    notes: parsedJson<string[]>(row.job_notes_json, []),
    fixes: parsedJson<unknown[] | null>(row.fixes_json, null),
    pgn: row.pgn,
    shareSlug: row.share_slug,
    linkedAt: row.game_id !== null ? row.linked_at : null,
    hiddenByOpponent: row.hidden_by_opponent_at !== null,
    junior: isJunior(row),
    sharingAllowed: sharingAllowed(row),
    sheetResult: row.job_sheet_result,
    suggestedMemberId: row.suggested_member_id,
    suggestedGameId: row.suggested_game_id,
  }
}
