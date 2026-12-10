// domain/contracts/follows.ts
//
// GET, POST and DELETE /api/me/follows (WS07): what the signed-in person follows. A follow is private to the
// follower: it is read and written only through the follower's own login, and no public answer carries one.
//
// - A player is named by US Chess ID (eight digits), a club or an event by its id.
// - Every answer is the person's whole list, oldest follow first.
// - POST and DELETE are idempotent: following what is already followed, or leaving what is not, answers the list as it is.
//
// Response schemas are strict, like the other contracts; the request is loose, so a key a page sends beside the ones
// named here passes through and is ignored.
import { z } from 'zod'
import { storedTimestampSchema } from './common'

/** What a follow can point at. */
export const followTargetKindSchema = z.enum(['player', 'club', 'event'])

/** One follow, as the follower sees it. */
export const followEntrySchema = z.strictObject({
  kind: followTargetKindSchema,
  key: z.string().min(1),
  createdAt: storedTimestampSchema,
})

/** GET /api/me/follows, and the answer of POST and DELETE: the person's whole list. */
export const followListResponseSchema = z.strictObject({ follows: z.array(followEntrySchema) })

/** POST and DELETE /api/me/follows' body: what is followed. */
export const followBodySchema = z.looseObject({
  kind: followTargetKindSchema,
  key: z.string().trim().min(1).max(80),
})

export type FollowTargetKind = z.infer<typeof followTargetKindSchema>
export type FollowEntry = z.infer<typeof followEntrySchema>
export type FollowListResponse = z.infer<typeof followListResponseSchema>
