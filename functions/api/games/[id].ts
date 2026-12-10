// functions/api/games/[id].ts
//
// GET, PATCH and DELETE /api/games/:id (WS15): one scanned game, for the
// profile's own login and that profile's guardians (members.guardian_id)
// alone. Anyone else, an LCA admin and the opponent included, gets the same
// 404 as an unknown id (D28, D9); signed out gets 401. Every answer carries
// Cache-Control: no-store.
//
// GET: the game with its reading as written, the owner's fixes and the
// details.
//
// PATCH, each part changed only when sent, every check made before anything
// is written, so a refusal writes nothing:
// - fixes and flagsOpen, as the browser that worked the game out sends them;
//   a second device's GET reads them back;
// - details (Edit game details);
// - memberId, whose game: the caller's own profile or a child they look
//   after (403 otherwise);
// - tournamentGameId, the tournament game it is: one the caller or a child
//   they look after played (403 otherwise); null unties it, and a tie that
//   changes takes the game off the old crosstable;
// - pgn, written once no move is left to check (409 before), and only when
//   it replays as legal moves with chess.js (400 otherwise); the server never
//   decodes a sheet;
// - keepPhoto, the photo copied under kept/<id>/ and kept with the game, or
//   that copy deleted (410 "Photo not kept" once the photo is gone);
// - keepInMyGames false, which removes the game and its photo;
// - shared, Anyone with the link: on gives a new link each time it is
//   turned on, off stops the old one at once;
// - linked, the crosstable link of a tied game (400 untied), with at most
//   one linked game for a tournament game (409 "This game is already on the
//   crosstable", and this copy stays private).
// Sharing and linking stay closed while a move is left to check (409), and a
// junior's game (a profile with a guardian, D15's test) gets neither without
// a guardian's OK: 403 "Sharing a junior's game needs a guardian's OK".
//
// DELETE: takes a linked game off the crosstable first, then removes the row
// and its kept photo, and the upload's photos too unless another player's
// copy of the same sheet still uses them.
//
// The ready email, the opponent's notice of a link and Ask a parent wait
// for the notifications outbox and My LCA's Today.

import type { Env } from '../../types'
import { scannedGamePatchRequestSchema } from '../../../domain/contracts/scanner'
import { replayPgn } from '../../../domain/scanner/pgn'
import { newShareSlug } from '../../../domain/scanner/shareSlug'
import { WORDS } from '../../../domain/scanner/words'
import { isResponse, requireAuthedMember } from '../../utils/auth'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../utils/response'
import { gameDetail, gameForCaller, ownedProfiles, type GameRow } from '../../utils/scan/games'
import { ownerIn, pairingById } from '../../utils/scan/match'
import { deleteKeptPhotos, keepPhotos } from '../../utils/scan/photos'
import { removeGame } from '../../utils/scan/remove'

const NO_STORE = { 'Cache-Control': 'no-store' }

function noStore(response: Response): Response {
  response.headers.set('Cache-Control', 'no-store')
  return response
}

const notFound = () => noStore(errorResponse(WORDS.notFound, 404))

/** The details' fields and the columns they write. */
const DETAIL_COLUMNS = {
  whiteName: 'white_name',
  blackName: 'black_name',
  whiteRating: 'white_rating',
  blackRating: 'black_rating',
  eventName: 'event_name',
  section: 'section',
  round: 'round',
  board: 'board',
  playedOn: 'played_on',
  result: 'result',
} as const

const UNLINKED = { linked_at: null, linked_by: null, hidden_by_opponent_at: null, hidden_by: null }

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

async function callerAndGame(context: Parameters<PagesFunction<Env>>[0]): Promise<Response | { callerId: string; row: GameRow }> {
  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed
  const id = typeof context.params.id === 'string' ? context.params.id : ''
  const row = await gameForCaller(context.env.DB, id, authed.member.id)
  if (!row) return notFound()
  return { callerId: authed.member.id, row }
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const found = await callerAndGame(context)
  if (isResponse(found)) return found
  return jsonResponse({ game: gameDetail(found.row) }, 200, NO_STORE)
}

export const onRequestDelete: PagesFunction<Env> = async (context) => {
  const found = await callerAndGame(context)
  if (isResponse(found)) return found
  await removeGame(context.env, found.row)
  return jsonResponse({ removed: true, id: found.row.id }, 200, NO_STORE)
}

export const onRequestPatch: PagesFunction<Env> = async (context) => {
  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed
  const db = context.env.DB
  const callerId = authed.member.id
  const id = typeof context.params.id === 'string' ? context.params.id : ''
  const row = await gameForCaller(db, id, callerId)
  if (!row) return notFound()
  const body = await parseBody(context.request, scannedGamePatchRequestSchema)
  if (isResponse(body)) return noStore(body)

  if (body.keepInMyGames === false) {
    await removeGame(context.env, row)
    return jsonResponse({ removed: true, id: row.id }, 200, NO_STORE)
  }

  const set: Record<string, unknown> = {}
  const owners = await ownedProfiles(db, callerId)

  // Whose game.
  let memberId = row.member_id
  let owner = { guardian_id: row.owner_guardian_id, game_sharing_allowed_at: row.owner_sharing_allowed_at }
  const fileUnder = async (to: string) => {
    memberId = to
    set.member_id = to
    owner = (await db.prepare('SELECT guardian_id, game_sharing_allowed_at FROM members WHERE id = ?').bind(to)
      .first<{ guardian_id: string | null; game_sharing_allowed_at: string | null }>()) ?? owner
  }
  if (body.memberId !== undefined && body.memberId !== row.member_id) {
    if (!owners.includes(body.memberId)) return noStore(errorResponse(WORDS.notYourProfile, 403))
    await fileUnder(body.memberId)
  }

  // Details, fixes and the moves left to check.
  for (const [field, column] of Object.entries(DETAIL_COLUMNS)) {
    const value = body.details?.[field as keyof typeof DETAIL_COLUMNS]
    if (value !== undefined) set[column] = value === '' ? null : value
  }
  if (body.fixes !== undefined) set.fixes_json = body.fixes === null ? null : JSON.stringify(body.fixes)
  const flags = body.flagsOpen ?? row.flags_open
  if (body.flagsOpen !== undefined) {
    set.flags_open = body.flagsOpen
    if (body.flagsOpen > 0 && row.status === 'checked') set.status = 'to_check'
  }

  // The tournament game it is.
  let tiedId = row.game_id
  let linkedNow = row.linked_at !== null && row.game_id !== null
  if (body.tournamentGameId !== undefined && body.tournamentGameId !== row.game_id) {
    if (body.tournamentGameId === null) {
      tiedId = null
    } else {
      const pairing = await pairingById(db, body.tournamentGameId)
      const played = pairing ? ownerIn(pairing, owners) : null
      if (!pairing || !played) return noStore(errorResponse(WORDS.notYourTournamentGame, 403))
      // The profile that played it owns the game, unless the game is already filed under one of its two players.
      if (pairing.white_member_id !== memberId && pairing.black_member_id !== memberId) await fileUnder(played)
      tiedId = pairing.id
    }
    set.game_id = tiedId
    if (linkedNow) Object.assign(set, UNLINKED)
    linkedNow = false
  }

  // The game record, once nothing is left to check.
  let pgn = row.pgn
  if (body.pgn !== undefined) {
    if (flags !== 0) return noStore(errorResponse(WORDS.checkFirst, 409))
    const replay = replayPgn(body.pgn)
    if (!replay.ok) return noStore(errorResponse(`This PGN does not replay as legal moves. ${replay.reason}`, 400))
    pgn = body.pgn
    Object.assign(set, { pgn, final_fen: replay.finalFen, move_count: replay.moveCount, status: 'checked' })
  }

  // Anyone with the link, and the crosstable.
  const juniorWithoutOk = owner.guardian_id !== null && owner.game_sharing_allowed_at === null
  const turnShareOn = body.shared === true && row.share_slug === null
  const turnLinkOn = body.linked === true && !linkedNow
  if (turnLinkOn && tiedId === null) return noStore(errorResponse(WORDS.tieFirst, 400))
  if (turnShareOn || turnLinkOn) {
    if (flags !== 0 || pgn === null) return noStore(errorResponse(WORDS.checkFirst, 409))
    if (juniorWithoutOk) return noStore(errorResponse(WORDS.juniorNeedsOk, 403))
  }
  if (turnLinkOn) {
    const taken = await db.prepare('SELECT 1 AS one FROM scanned_games WHERE game_id = ? AND linked_at IS NOT NULL AND id != ?')
      .bind(tiedId, row.id).first()
    if (taken) return noStore(errorResponse(WORDS.alreadyLinked, 409))
    Object.assign(set, { linked_at: new Date().toISOString().replace('T', ' ').slice(0, 19), linked_by: callerId, hidden_by_opponent_at: null, hidden_by: null })
  }
  if (body.linked === false && linkedNow) Object.assign(set, UNLINKED)
  if (turnShareOn) set.share_slug = newShareSlug()
  if (body.shared === false && row.share_slug !== null) set.share_slug = null
  // Filed under a junior with no OK: whatever was shared or linked stops.
  if (juniorWithoutOk && set.member_id !== undefined) {
    set.share_slug = null
    if (linkedNow) Object.assign(set, UNLINKED)
  }

  // The photo, kept with the game or not.
  let dropKept = false
  if (body.keepPhoto === true && row.keep_photo === 0) {
    const bucket = context.env.SCANS
    if (!bucket || row.job_photos_deleted_at !== null || !(await keepPhotos(bucket, row.job_id, row.id, row.job_pages))) {
      return noStore(errorResponse(WORDS.photoNotKept, 410))
    }
    set.keep_photo = 1
  }
  if (body.keepPhoto === false && row.keep_photo === 1) {
    set.keep_photo = 0
    dropKept = true
  }

  const columns = Object.keys(set)
  if (columns.length > 0) {
    try {
      await db.prepare(`UPDATE scanned_games SET ${columns.map((c) => `${c} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ?`)
        .bind(...columns.map((c) => set[c]), row.id)
        .run()
    } catch (err) {
      if (/UNIQUE/i.test(err instanceof Error ? err.message : '')) {
        // A second link that came in at the same moment, or a share slug drawn twice.
        return noStore(errorResponse(set.linked_at !== undefined && set.linked_at !== null ? WORDS.alreadyLinked : WORDS.down, 409))
      }
      throw err
    }
  }
  if (dropKept && context.env.SCANS) await deleteKeptPhotos(context.env.SCANS, row.id, row.job_pages)

  const fresh = await gameForCaller(db, row.id, callerId)
  if (!fresh) return notFound()
  return jsonResponse({ game: gameDetail(fresh) }, 200, NO_STORE)
}
