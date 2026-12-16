// domain/contracts/news.ts
// The contracts of the News rebuild (WS10): GET /api/news with Latest, Recent
// tournaments and From the clubs, GET /api/results, and Admin's News list with
// Promote to story, Hide and Unhide on a mirrored Facebook post.
//
// Response schemas are strict, like the other contracts: a field an endpoint
// starts or stops sending fails its contract test until the schema says so.
import { z } from 'zod'
import { flagSchema, idSchema, isoDateSchema } from './common'
import { NEWS_CATEGORIES, NEWS_SOURCES } from '../news/categories'

export const newsCategorySchema = z.enum(NEWS_CATEGORIES)
export const newsSourceFilterSchema = z.enum(NEWS_SOURCES)

/** The address of GET /api/news: the From switch, the category, a year and the cursor of Load 10 more. Words that are not one are read as none. */
export const newsQuerySchema = z.object({
  source: z.string().optional(),
  category: z.string().optional(),
  year: z.string().optional(),
  cursor: z.string().optional(),
})

/** One row of Latest. A mirrored post that was never promoted has no `href`: it links out to Facebook. */
export const latestRowSchema = z.strictObject({
  id: idSchema,
  slug: z.string().min(1),
  title: z.string().min(1),
  summary: z.string(),
  image_url: z.string().nullable(),
  category: newsCategorySchema.nullable(),
  source: z.enum(['lca', 'facebook']),
  published_at: isoDateSchema,
  href: z.string().nullable(),
  facebook_url: z.string().nullable(),
})

export const pinnedRowSchema = latestRowSchema.extend({ pinned_until: isoDateSchema.nullable() })

/** One club's post, with the club's name and colour (a club's colour is a dot beside its name, never words). */
export const clubNewsRowSchema = z.strictObject({
  id: idSchema,
  club_id: idSchema,
  club_name: z.string(),
  club_color: z.string().nullable(),
  title: z.string(),
  news_date: z.string(),
  excerpt: z.string(),
})

/** One finished LCA event with its section winners, full names; never a table of standings. */
export const finishedEventSchema = z.strictObject({
  id: idSchema,
  name: z.string(),
  date: z.string(),
  end_date: z.string().nullable(),
  location: z.string(),
  is_state_championship: flagSchema,
  winners: z.array(z.strictObject({ section: z.string(), names: z.array(z.string()).min(1) })),
  winners_line: z.string(),
})

const countsOf = <K extends readonly [string, ...string[]]>(keys: K) =>
  z.strictObject(Object.fromEntries(keys.map((k) => [k, z.number().int().min(0)])) as Record<K[number], z.ZodNumber>)

/** GET /api/news. `news` keeps today's answer (the latest 50 club posts); the rest is the new page's. */
export const newsFeedResponseSchema = z.strictObject({
  news: z.array(clubNewsRowSchema),
  latest: z.strictObject({
    pinned: pinnedRowSchema.nullable(),
    items: z.array(latestRowSchema),
    categories: countsOf(NEWS_CATEGORIES),
    sources: countsOf(NEWS_SOURCES),
    years: z.array(z.number().int()),
    next: z.string().nullable(),
  }),
  recent: z.array(finishedEventSchema),
  clubs: z.array(clubNewsRowSchema),
})

/** GET /api/results: the finished LCA events of one year (or the newest), newest first. */
export const resultsQuerySchema = z.object({
  year: z.string().optional(),
  type: z.string().optional(),
})

export const resultsResponseSchema = z.strictObject({
  events: z.array(finishedEventSchema),
  years: z.array(z.number().int()),
  year: z.number().int().nullable(),
})

/** What a post is, to the person who runs Content › News. */
export const adminNewsStateSchema = z.enum(['facebook', 'story', 'hidden'])

export const adminNewsRowSchema = z.strictObject({
  id: idSchema,
  slug: z.string().min(1),
  title: z.string().min(1),
  summary: z.string(),
  image_url: z.string().nullable(),
  category: newsCategorySchema.nullable(),
  source: z.enum(['lca', 'facebook']),
  state: adminNewsStateSchema,
  status: z.enum(['draft', 'published']),
  pinned: flagSchema,
  pinned_until: isoDateSchema.nullable(),
  published_at: z.string().nullable(),
  facebook_url: z.string().nullable(),
})

export const adminNewsResponseSchema = z.strictObject({ posts: z.array(adminNewsRowSchema) })
export const adminNewsPostResponseSchema = z.strictObject({ post: adminNewsRowSchema })

/** Promote to story: a headline, the category and, optionally, a picture's address. */
export const promoteRequestSchema = z.object({
  title: z.string().min(1).max(200),
  category: newsCategorySchema,
  image: z.string().max(500).nullable().optional(),
})

export type NewsFeedResponse = z.infer<typeof newsFeedResponseSchema>
export type LatestRow = z.infer<typeof latestRowSchema>
export type PinnedRow = z.infer<typeof pinnedRowSchema>
export type ClubNewsRow = z.infer<typeof clubNewsRowSchema>
export type FinishedEvent = z.infer<typeof finishedEventSchema>
export type ResultsResponse = z.infer<typeof resultsResponseSchema>
export type AdminNewsRow = z.infer<typeof adminNewsRowSchema>
