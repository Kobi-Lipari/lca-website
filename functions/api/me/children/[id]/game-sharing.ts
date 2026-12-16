// functions/api/me/children/[id]/game-sharing.ts
//
// PUT /api/me/children/:id/game-sharing (WS15, Juniors): a guardian's OK to
// share one child's scanned games, { allowed }, recorded with who gave it and
// when, and changeable at any time. Until it is given, a junior's game gets
// no share link and no crosstable link. Turned off, every share link of the
// child's games stops at once and every one of the child's games comes off
// every crosstable.
//
// A guardian is the parent on the child's row (members.guardian_id), as the
// child's own page reads it; the spec's member_guardians table is not in the
// tree yet. Anyone else, the child included, gets the same 404 as an unknown
// id; signed out gets 401.

import type { Env } from '../../../../types'
import type { GameSharingResponse } from '../../../../../domain/contracts/scanner'
import { gameSharingRequestSchema } from '../../../../../domain/contracts/scanner'
import { WORDS } from '../../../../../domain/scanner/words'
import { isResponse, requireAuthedMember } from '../../../../utils/auth'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../../../utils/response'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPut: PagesFunction<Env> = async (context) => {
  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed
  const db = context.env.DB
  const childId = typeof context.params.id === 'string' ? context.params.id : ''
  const child = await db.prepare('SELECT id FROM members WHERE id = ? AND guardian_id = ?').bind(childId, authed.member.id).first<{ id: string }>()
  if (!child) return errorResponse(WORDS.notFound, 404)
  const body = await parseBody(context.request, gameSharingRequestSchema)
  if (isResponse(body)) return body

  let sharesStopped = 0
  let linksRemoved = 0
  if (body.allowed) {
    await db.prepare(`UPDATE members SET game_sharing_allowed_by = ?, game_sharing_allowed_at = COALESCE(game_sharing_allowed_at, datetime('now'))
                       WHERE id = ?`).bind(authed.member.id, childId).run()
  } else {
    const [, shares, links] = await db.batch([
      db.prepare('UPDATE members SET game_sharing_allowed_by = NULL, game_sharing_allowed_at = NULL WHERE id = ?').bind(childId),
      db.prepare("UPDATE scanned_games SET share_slug = NULL, updated_at = datetime('now') WHERE member_id = ? AND share_slug IS NOT NULL").bind(childId),
      db.prepare(`UPDATE scanned_games SET linked_at = NULL, linked_by = NULL, hidden_by_opponent_at = NULL, hidden_by = NULL, updated_at = datetime('now')
                   WHERE member_id = ? AND linked_at IS NOT NULL`).bind(childId),
    ])
    sharesStopped = shares.meta?.changes ?? 0
    linksRemoved = links.meta?.changes ?? 0
  }

  const now = await db.prepare('SELECT game_sharing_allowed_at FROM members WHERE id = ?').bind(childId).first<{ game_sharing_allowed_at: string | null }>()
  const answer: GameSharingResponse = {
    memberId: childId,
    allowed: body.allowed,
    allowedAt: now?.game_sharing_allowed_at ?? null,
    sharesStopped,
    linksRemoved,
  }
  return jsonResponse(answer, 200, { 'Cache-Control': 'no-store' })
}
