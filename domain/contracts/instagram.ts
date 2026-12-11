// domain/contracts/instagram.ts
// The contract of GET /api/instagram-posts, the Instagram half of the news feed:
// the query it reads and the answer it gives.
//
// The answer holds LCA's latest Instagram posts, each with a picture and the
// address of the post on Instagram. When the posts come from the copy kept
// for when Instagram does not answer, it also says so (stale: true) and when
// that copy was kept (cachedAt, the database's UTC time, "YYYY-MM-DD
// HH:MM:SS"). Its errors, 404 while the instagram switch is off and 424 when
// Instagram fails with nothing kept, take the shape every error takes; with
// no key set and nothing kept it answers an empty list.
//
// Response schemas are strict, like the other contracts: a field the
// endpoint starts or stops sending fails its contract test until the schema
// says so.
import { z } from 'zod'

/** GET /api/instagram-posts's query string: how many posts, as typed; the endpoint keeps it between 1 and 12. */
export const instagramPostsQuerySchema = z.looseObject({
  limit: z.string().optional(),
})

/** One post: its picture (a video's cover picture), its caption, its time and where it opens on Instagram. */
export const instagramPostSchema = z.strictObject({
  id: z.string().min(1),
  caption: z.string(),
  createdAt: z.string(),
  permalinkUrl: z.string().url(),
  imageUrl: z.string().url(),
  kind: z.enum(['image', 'video', 'album']),
  /** An album's pictures in order, the first being imageUrl, when it has two or more: for the feed's gallery card. */
  images: z.array(z.string().url()).min(2).max(4).optional(),
})

/** GET /api/instagram-posts: the posts, and, when they are the kept copy, stale and the time it was kept. */
export const instagramPostsResponseSchema = z.union([
  z.strictObject({ posts: z.array(instagramPostSchema).max(12) }),
  z.strictObject({ posts: z.array(instagramPostSchema).min(1).max(12), stale: z.literal(true), cachedAt: z.string().min(1) }),
])

export type InstagramPostsQuery = z.infer<typeof instagramPostsQuerySchema>
export type InstagramPost = z.infer<typeof instagramPostSchema>
export type InstagramPostsResponse = z.infer<typeof instagramPostsResponseSchema>
