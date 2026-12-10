// functions/api/me/follows.ts
//
// GET, POST and DELETE /api/me/follows (WS07): the players, clubs and events the signed-in person follows. Contracts
// are in domain/contracts/follows.ts.
//
// - A follow is private to the follower. Every call reads or writes the caller's own rows, chosen by the login and
//   never by anything in the request, and no public answer carries a follow.
// - A player is named by US Chess ID, a club or an event by its id. A club or an event that does not exist, or an
//   event that is a hidden draft, answers the same 404, so a follow cannot be used to find out whether a draft exists.
//   A player's ID is checked for its shape only: a follow carries no name or rating, and answering whether an ID is
//   known would give a stranger's membership away.
// - Every answer is the person's whole list, oldest first. POST and DELETE are idempotent.
// - A person holds at most MAX_FOLLOWS, and the writes are rate-limited by the member (functions/utils/rateLimit.ts).
// - It works whatever the followerAlerts switch says: the switch governs the emails to followers, and the star that
//   shows the control, not the list.
// - A database before the migration that adds `follows` (0101) answers an empty list and a 503 to a write, so a
//   migration run that lags the site's build breaks nothing else.
import type { Env } from '../../types'
import { followBodySchema, type FollowListResponse, type FollowTargetKind } from '../../../domain/contracts/follows'
import { isResponse, requireAuthedMember } from '../../utils/auth'
import { isMissingTableOrColumn } from '../../utils/clubs/migrationLag'
import { limit } from '../../utils/rateLimit'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../utils/response'

/** The most one person follows. */
export const MAX_FOLLOWS = 200
/** Writes one person may make in an hour. */
export const FOLLOW_WRITES_AN_HOUR = 120
const LIMIT_ROUTE = 'me/follows'
const NO_STORE = { 'Cache-Control': 'private, no-store' }
const CANT_NOW = "We can't save this right now."
const US_CHESS_ID = /^\d{8}$/

interface FollowRow { target_kind: FollowTargetKind; target_key: string; created_at: string }

/** Runs a read or write on `follows`, answering null when migration 0101 has not reached the database. */
async function guarded<T>(run: () => Promise<T>): Promise<{ value: T } | null> {
  try {
    return { value: await run() }
  } catch (err) {
    if (isMissingTableOrColumn(err)) return null
    throw err
  }
}

async function readList(db: D1Database, memberId: string): Promise<FollowListResponse['follows']> {
  const rows = await db
    .prepare('SELECT target_kind, target_key, created_at FROM follows WHERE member_id = ? ORDER BY created_at, rowid')
    .bind(memberId)
    .all<FollowRow>()
  return rows.results.map((r) => ({ kind: r.target_kind, key: r.target_key, createdAt: r.created_at }))
}

async function listAnswer(db: D1Database, memberId: string): Promise<Response> {
  const read = await guarded(() => readList(db, memberId))
  const body: FollowListResponse = { follows: read ? read.value : [] }
  return jsonResponse(body, 200, NO_STORE)
}

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed
  return listAnswer(context.env.DB, authed.member.id)
}

/** Whether the target can be followed, as the words of the refusal, or null when it can. */
async function targetRefusal(db: D1Database, kind: FollowTargetKind, key: string): Promise<Response | null> {
  if (kind === 'player') {
    return US_CHESS_ID.test(key) ? null : errorResponse('A player is followed by their eight-digit US Chess ID.', 400)
  }
  if (kind === 'club') {
    const found = await db.prepare('SELECT 1 AS ok FROM clubs WHERE id = ?').bind(key).first()
    return found ? null : errorResponse('No such club.', 404)
  }
  const found = await db.prepare('SELECT 1 AS ok FROM tournaments WHERE id = ? AND is_visible = 1').bind(key).first()
  return found ? null : errorResponse('No such event.', 404)
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed
  const body = await parseBody(context.request, followBodySchema)
  if (isResponse(body)) return body
  const db = context.env.DB
  const refused = await targetRefusal(db, body.kind, body.key)
  if (refused) return refused
  const counted = await limit(context.env, context.request, LIMIT_ROUTE, { perHour: FOLLOW_WRITES_AN_HOUR, key: authed.member.id })
  if (!counted.ok) return errorResponse(counted.status === 429 ? 'You are changing follows too fast. Try again later.' : CANT_NOW, counted.status)
  const memberId = authed.member.id
  const done = await guarded(async () => {
    const held = await readList(db, memberId)
    if (held.some((f) => f.kind === body.kind && f.key === body.key)) return 'ok' as const
    if (held.length >= MAX_FOLLOWS) return 'full' as const
    await db
      .prepare('INSERT OR IGNORE INTO follows (member_id, target_kind, target_key) VALUES (?, ?, ?)')
      .bind(memberId, body.kind, body.key)
      .run()
    return 'ok' as const
  })
  if (!done) return errorResponse(CANT_NOW, 503)
  if (done.value === 'full') {
    return errorResponse(`You can follow up to ${MAX_FOLLOWS} players, clubs and events. Stop following one to add another.`, 409)
  }
  return listAnswer(db, memberId)
}

export const onRequestDelete: PagesFunction<Env> = async (context) => {
  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed
  const body = await parseBody(context.request, followBodySchema)
  if (isResponse(body)) return body
  const counted = await limit(context.env, context.request, LIMIT_ROUTE, { perHour: FOLLOW_WRITES_AN_HOUR, key: authed.member.id })
  if (!counted.ok) return errorResponse(counted.status === 429 ? 'You are changing follows too fast. Try again later.' : CANT_NOW, counted.status)
  const done = await guarded(() =>
    context.env.DB
      .prepare('DELETE FROM follows WHERE member_id = ? AND target_kind = ? AND target_key = ?')
      .bind(authed.member.id, body.kind, body.key)
      .run(),
  )
  if (!done) return errorResponse(CANT_NOW, 503)
  return listAnswer(context.env.DB, authed.member.id)
}
