// functions/api/admin/tournaments/[id]/games/[gameId].ts
import type { Env } from '../../../../../types'
import { isResponse, requireTournamentManager } from '../../../../../utils/auth'
import { confirmStatement, resolveReports } from '../../../../../utils/live/reports'
import { recordAdminAction } from '../../../../../utils/admin/audit'
import {
  errorResponse,
  handleOptions,
  jsonResponse,
  parseJsonBody,
} from '../../../../../utils/response'

interface ResultBody {
  result?: string
  /**
   * The result the director's screen last saw for this board. When the board
   * now holds something else, and not what is being set, nothing is changed
   * and the answer is 409 with the board's current result, so a result entered
   * on a device that was offline never overwrites another director's.
   */
  expectedResult?: string
  /** When the director entered it on their device, if that was before it was sent (an instant). */
  enteredAt?: string
  /** Sent with the director's answer to such a 409: which they chose, and what each side held. */
  resolved?: { choice?: string; mine?: string; theirs?: string }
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
  ).bind(gameId, tournamentId).first<{ white_member_id: string | null; black_member_id: string | null; result: string; board: number }>()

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

  // Setting the result a board already holds is always fine (a resend after a lost answer). A different
  // result than the one the sender saw is a conflict, answered with what the board holds now.
  const held = (existing as { result?: string }).result
  if (typeof body.expectedResult === 'string' && held !== undefined && held !== body.expectedResult && held !== body.result) {
    // Who set it last, from the audit log, when the log has an entry for this board (a name only, never an address).
    // The id is read out of the JSON, not matched with LIKE: D1 refuses a LIKE pattern over 50 bytes, and a game id is longer.
    const last = await context.env.DB.prepare(
      `SELECT m.full_name AS name, a.created_at AS at
         FROM admin_audit_log a LEFT JOIN members m ON m.id = a.actor_id
        WHERE a.action = 'pairing_edit' AND CASE WHEN json_valid(a.detail) THEN json_extract(a.detail, '$.game_id') END = ?
        ORDER BY a.created_at DESC, a.rowid DESC LIMIT 1`,
    ).bind(gameId).first<{ name: string | null; at: string }>()
    const entered = last?.name ? { enteredBy: last.name, enteredAt: `${last.at.replace(' ', 'T')}Z` } : {}
    return jsonResponse({ error: 'This board has a different result now.', current: { result: held, ...entered } }, 409)
  }

  if (body.resolved?.choice === 'kept_server' || body.resolved?.choice === 'used_mine') {
    await recordAdminAction(context.env.DB, authResult.member, {
      action: 'pairing_edit',
      targetLabel: `Board ${(existing as { board?: number }).board ?? ''} result conflict`,
      detail: {
        tournament_id: tournamentId, game_id: gameId, kind: 'result_conflict', choice: body.resolved.choice,
        mine: body.resolved.mine ?? null, theirs: body.resolved.theirs ?? null,
      },
    })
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

  // A result sent from the console's outbox is logged with who set it and when, so a later conflict can say.
  if (typeof body.expectedResult === 'string' && !body.resolved) {
    await recordAdminAction(context.env.DB, authResult.member, {
      action: 'pairing_edit',
      targetLabel: `Board ${existing.board} result`,
      detail: { tournament_id: tournamentId, game_id: gameId, kind: 'result_entered', result: body.result, entered_at: body.enteredAt ?? null },
    })
  }

  const game = await context.env.DB.prepare(
    'SELECT * FROM tournament_games WHERE id = ?',
  ).bind(gameId).first()

  return jsonResponse({ game })
}