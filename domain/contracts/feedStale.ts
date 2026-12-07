// domain/contracts/feedStale.ts
// The contract of POST /api/feed-stale-report: "Let the webmaster know" on
// the yellow dot a home page feed shows while it serves saved posts.
//
// The request names the feed and nothing else; nothing about the visitor is
// sent or kept. The answer is the same whether this request opened the day's
// ticket for the LCA admins or one was already open from the last 24 hours,
// so the visitor is thanked either way. Its errors, 404 while the switch is
// off and 400 for a body that names no feed, take the shape every error
// takes.
import { z } from 'zod'

/** The feeds the home page shows. */
export const feedNameSchema = z.enum(['facebook', 'instagram'])

/** POST /api/feed-stale-report's body: which feed shows saved posts. */
export const feedStaleReportRequestSchema = z.strictObject({
  feed: feedNameSchema,
})

/** POST /api/feed-stale-report: the webmaster has been told. */
export const feedStaleReportResponseSchema = z.strictObject({
  told: z.literal(true),
})

export type FeedName = z.infer<typeof feedNameSchema>
export type FeedStaleReportRequest = z.infer<typeof feedStaleReportRequestSchema>
export type FeedStaleReportResponse = z.infer<typeof feedStaleReportResponseSchema>
