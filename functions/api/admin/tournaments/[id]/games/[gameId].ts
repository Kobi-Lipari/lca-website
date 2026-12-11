// functions/api/admin/tournaments/[id]/games/[gameId].ts
import type { Env } from '../../../../../types'
import { isResponse, requireTournamentManager } from '../../../../../utils/auth'
import { confirmStatement, resolveReports } from '../../../../../utils/live/reports'
import {
  errorResponse,
  handleOptions,
  jsonResponse,
  parseJsonBody,
} from '../../../../../utils/response'

interface ResultBody {
  result?: string
}

// Full GameResult union — matches the pairing engine and the 0019 CHECK.
const VALID_RESULTS = [
  '1-0', '0-1', '1/2-1/2',
  '1-0 F', '0-1 F', '0-0 F',
  'bye', 'bye-half', 'pending',
]

const BYES = ['bye', 'bye-half']

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPatch: PagesFunction<Env> = async (context) => {
  const tournamentId = context.params.id as string
  const gameId = context.params.gameId as string

  const authResult = await requireTournamentManager(
    context.request,
    context.env,
    tournamentId,
  )
  if (isResponse(authResult)) return authResult

  const body = await parseJsonBody<ResultBody>(context.request)
  if (!body?.result || !VALID_RESULTS.includes(body.result)) {
    return errorResponse('Valid result is required', 400)
  }

  const existing = await context.env.DB.prepare(
    'SELECT * FROM tournament_games WHERE id = ? AND tournament_id = ?',
  ).bind(gameId, tournamentId).first<{ white_member_id: string | null; black_member_id: string | null }>()

  if (!existing) return errorResponse('Game not found', 404)

  // A bye goes on a board with one player; any other result needs two. The
  // rating report would otherwise send US Chess a round that cannot be.
  const twoPlayers = !!existing.white_member_id && !!existing.black_member_id
  if (twoPlayers && BYES.includes(body.result)) {
    return errorResponse('A bye can only go on a board with one player.', 400)
  }
  if (!twoPlayers && !BYES.includes(body.result) && body.result !== 'pending') {
    return errorResponse('This board has one player, so it can only take a bye.', 400)
  }

  // The director's or admin's word is the only result: it is stamped with who set it and when, and a result put back
  // to pending clears the stamp. The game's open reports are marked against it (WS07); a game with none changes nothing.
  const db = context.env.DB
  if (body.result === 'pending') {
    await db.prepare(
      'UPDATE tournament_games SET result = ?, result_confirmed_by = NULL, result_confirmed_at = NULL WHERE id = ?',
    ).bind(body.result, gameId).run()
  } else {
    await db.batch([
      db.prepare('UPDATE tournament_games SET result = ? WHERE id = ?').bind(body.result, gameId),
      confirmStatement(db, gameId, authResult.member.id),
    ])
    await resolveReports(db, gameId, body.result, authResult.member.id)
  }

  const game = await context.env.DB.prepare(
    'SELECT * FROM tournament_games WHERE id = ?',
  ).bind(gameId).first()

  return jsonResponse({ game })
}