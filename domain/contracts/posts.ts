// domain/contracts/posts.ts
// The contracts of Admin's News posts and site banners, the eleven methods of
// functions/api/admin/posts.ts, posts/[id].ts, posts/[id]/image.ts,
// announcement.ts and announcement/[id].ts. With the mail tools' switch set
// (decision 107) the holder of the Media manager seat calls them beside an
// LCA admin; the answers are the same for both.
//
// Response schemas are strict, like the other contracts: a field the
// endpoint starts or stops sending fails its contract test until the schema
// says so. The requests are loose, as every request schema is.
import { z } from 'zod'
import { flagSchema, idSchema, isoDateSchema, storedTimestampSchema } from './common'

/** A post's status: a draft no visitor sees, or published on the News page. */
export const postStatusSchema = z.enum(['draft', 'published'])

/** The columns of a post the list sends (POST_LIST_COLUMNS in functions/utils/posts.ts, with active_until and expired): everything but the body and who wrote it. */
const postListFields = {
  id: idSchema,
  slug: z.string().min(1),
  title: z.string().min(1),
  summary: z.string(),
  image_url: z.string().nullable(),
  link_url: z.string().nullable(),
  link_label: z.string().nullable(),
  status: postStatusSchema,
  pinned: flagSchema,
  published_at: isoDateSchema.nullable(),
  created_at: storedTimestampSchema,
  updated_at: storedTimestampSchema,
  // The last day the post shows on the public lists (migration 0110), null on a post made before it and on a draft
  // given none; and whether a published post is past it (functions/utils/posts.ts postExpired).
  active_until: isoDateSchema.nullable(),
  expired: z.boolean(),
}

/** One post in Admin's list. */
export const adminPostListItemSchema = z.strictObject(postListFields)

/** One post whole, as its row stands: the list's fields, the body and who made and last changed it. */
export const adminPostSchema = z.strictObject({
  ...postListFields,
  body_html: z.string(),
  created_by: idSchema.nullable(),
  updated_by: idSchema.nullable(),
  // The News rebuild's columns (migration 0097, WS10): the post's category, where it came from, and, for a post mirrored
  // from the LCA Facebook page, its address, when it was posted and who gave it a page of its own or hid it.
  category: z.string().nullable(),
  source: z.enum(['lca', 'facebook']),
  facebook_post_id: z.string().nullable(),
  facebook_url: z.string().nullable(),
  facebook_created_at: z.string().nullable(),
  promoted_at: z.string().nullable(),
  promoted_by: idSchema.nullable(),
  hidden_at: z.string().nullable(),
  hidden_by: idSchema.nullable(),
  pinned_until: z.string().nullable(),
})

/** GET /api/admin/posts: every post, drafts first, then pinned, then newest. */
export const adminPostsResponseSchema = z.strictObject({ posts: z.array(adminPostListItemSchema) })

/** The body of a create or an edit (PostBody in functions/utils/posts.ts); a field left out stays as it is. A create needs a title. */
export const adminPostRequestSchema = z.looseObject({
  title: z.string().optional(),
  slug: z.string().optional(),
  summary: z.string().optional(),
  bodyHtml: z.string().optional(),
  linkUrl: z.string().nullable().optional(),
  linkLabel: z.string().nullable().optional(),
  status: postStatusSchema.optional(),
  pinned: z.boolean().optional(),
  publishedAt: z.string().nullable().optional(),
  activeUntil: z.string().nullable().optional(),
})

/** POST /api/admin/posts (201), GET, PATCH /api/admin/posts/:id: the post whole. */
export const adminPostResponseSchema = z.strictObject({ post: adminPostSchema })

/** DELETE /api/admin/posts/:id, DELETE /api/admin/posts/:id/image and DELETE /api/admin/announcement/:id. */
export const adminRemovedResponseSchema = z.strictObject({ success: z.literal(true) })

/** POST /api/admin/posts/:id/image: the picture's address on this site, with a mark that changes at each upload. */
export const adminPostImageResponseSchema = z.strictObject({ imageUrl: z.string().regex(/^\/api\/post-images\/[^/?]+\?v=\d+$/) })

/** A banner's look: gold, navy, urgent or info. */
export const bannerToneSchema = z.enum(['gold', 'navy', 'urgent', 'info'])

/** A banner's height: the usual, or one tighter line. */
export const bannerSizeSchema = z.enum(['default', 'compact'])

/** The fields of a banner both the list and one banner send. */
const bannerFields = {
  id: idSchema,
  enabled: flagSchema,
  message: z.string(),
  link_url: z.string().nullable(),
  link_label: z.string().nullable(),
  tone: bannerToneSchema,
  size: bannerSizeSchema,
  sort_order: z.number().int(),
  starts_at: z.string().nullable(),
  ends_at: z.string().nullable(),
  updated_at: storedTimestampSchema,
}

/** One banner in Admin's list. */
export const adminBannerListItemSchema = z.strictObject(bannerFields)

/** One banner whole, as its row stands, with who last changed it. */
export const adminBannerSchema = z.strictObject({ ...bannerFields, updated_by: idSchema.nullable() })

/** GET /api/admin/announcement: every banner, turned off and past ones among them, in their order. */
export const adminBannersResponseSchema = z.strictObject({ announcements: z.array(adminBannerListItemSchema) })

/** The body of a banner's create or edit (AnnouncementBody in functions/api/admin/announcement.ts); a field left out stays as it is. */
export const adminBannerRequestSchema = z.looseObject({
  enabled: z.boolean().optional(),
  message: z.string().optional(),
  linkUrl: z.string().nullable().optional(),
  linkLabel: z.string().nullable().optional(),
  tone: z.string().optional(),
  size: z.string().optional(),
  sortOrder: z.number().optional(),
  startsAt: z.string().nullable().optional(),
  endsAt: z.string().nullable().optional(),
})

/** POST /api/admin/announcement (201) and PATCH /api/admin/announcement/:id: the banner whole. */
export const adminBannerResponseSchema = z.strictObject({ announcement: adminBannerSchema })
