// functions/api/me/follows.ts
//
// GET, POST and DELETE /api/me/follows (WS07): the players, clubs and events the signed-in person follows. A follow
// is what lets the person get a followed player's or event's round email once followerAlerts is on (FOLLOWER_ALERTS_ON
// in functions/utils/live/alerts.ts); the list itself works whatever that switch says, since My board's follows live
// on the new live pages. Every answer is the person's whole list. A player is named by US Chess ID, a club or an event
// by its id. A player can be followed only by that person or a parent of theirs (a profile whose guardian_id is the
// follower's), and anyone else's US Chess ID is a 403. A club or event that does not exist, or an event that is a draft
// or hidden, is a 404; the limit comes first, before either check; and a person holds at most MAX_FOLLOWS, a condition
// of the insert itself. POST and DELETE
// are idempotent. A guardian needs no follow for their own children: their entries' emails reach them already.
// Contracts are in domain/contracts/liveAlerts.ts. Private, no-store.
import type { Env } from '../../types'
import { isResponse, requireAuthedMember } from '../../utils/auth'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../utils/response'
import { addFollow, guarded, isFollowableEvent, MAX_FOLLOWS, mayFollowPlayer, readFollows, removeFollow } from '../../utils/live/alertsDb'
import { followRequestSchema, type FollowsResponse } from '../../../domain/contracts/liveAlerts'
import { limit } from '../../utils/rateLimit'

/** The limit's route, one count for a person's follows and unfollows together, and what it lets through an hour. */
export const FOLLOWS_ROUTE = 'me/follows'
export const FOLLOW_CHANGES_AN_HOUR = 120
/** The words of the 429, once the hour's count is used up. */
export const FOLLOWING_TOO_FAST = 'You are changing follows too fast. Try again later.'

/** Counts one change for this person, and answers the refusal in these words, or null while the count is within the hour's. */
async function tooFast(context: Parameters<PagesFunction<Env>>[0], memberId: string): Promise<Response | null> {
  const counted = await limit(context.env, context.request, FOLLOWS_ROUTE, { perHour: FOLLOW_CHANGES_AN_HOUR, key: memberId })
  if (counted.ok) return null
  return errorResponse(counted.status === 429 ? FOLLOWING_TOO_FAST : counted.error, counted.status)
}

const NO_STORE = { 'Cache-Control': 'private, no-store' }
const CANT_NOW = "We can't save this right now."
/** The 403's words: a player can be followed only by themselves or their parent. */
export const NOT_YOUR_PLAYER = 'You can follow yourself and your own children. Clubs and events can be followed by anyone.'

async function listAnswer(db: D1Database, memberId: string): Promise<Response> {
  const read = await guarded(() => readFollows(db, memberId))
  const body: FollowsResponse = { follows: read.missing ? [] : read.value }
  return jsonResponse(body, 200, NO_STORE)
}

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed
  return listAnswer(context.env.DB, authed.member.id)
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed
  const body = await parseBody(context.request, followRequestSchema)
  if (isResponse(body)) return body
  // The limit first, before any read of the targets, so probing for ids costs the same as following.
  const refused = await tooFast(context, authed.member.id)
  if (refused) return refused
  const db = context.env.DB
  const gone = await guarded(async () => {
    if (body.kind === 'event') return (await isFollowableEvent(db, body.key)) ? null : errorResponse('No such event.', 404)
    if (body.kind === 'club') return (await db.prepare('SELECT 1 AS ok FROM clubs WHERE id = ?').bind(body.key).first()) ? null : errorResponse('No such club.', 404)
    // A player: only the person themselves or their own child.
    return (await mayFollowPlayer(db, authed.member.id, body.key)) ? null : errorResponse(NOT_YOUR_PLAYER, 403)
  })
  if (!gone.missing && gone.value) return gone.value
  const done = await guarded(() => addFollow(db, authed.member.id, body.kind, body.key))
  if (done.missing) return errorResponse(CANT_NOW, 503)
  if (done.value === 'full') return errorResponse(`You can follow up to ${MAX_FOLLOWS} players, clubs and events. Stop following one to add another.`, 409)
  return listAnswer(db, authed.member.id)
}

export const onRequestDelete: PagesFunction<Env> = async (context) => {
  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed
  const body = await parseBody(context.request, followRequestSchema)
  if (isResponse(body)) return body
  const refused = await tooFast(context, authed.member.id)
  if (refused) return refused
  const done = await guarded(() => removeFollow(context.env.DB, authed.member.id, body.kind, body.key))
  if (done.missing) return errorResponse(CANT_NOW, 503)
  return listAnswer(context.env.DB, authed.member.id)
}
