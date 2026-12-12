// functions/api/admin/posts.ts — LCA news posts: list all (admin) and create.
// With MAIL_TOOLS_ON set the holder of the Media manager seat is let in beside an LCA admin (requirePostReader and
// requirePostWriter in functions/utils/auth.ts), and a creation writes an Admin activity row, and a second one when the
// post is created published (functions/utils/admin/postAudit.ts); unset, both answer as before.
// Each post carries its last day to show (active_until, migration 0110) and `expired`, true for a published post the
// public lists no longer show, so the list can say so. A create may send activeUntil (YYYY-MM-DD, or null or empty for
// the default, 30 days after the post's date, written in when the post is published).
import type { Env } from '../../types'
import { isResponse, requirePostReader, requirePostWriter } from '../../utils/auth'
import { recordPostAction } from '../../utils/admin/postAudit'
import { errorResponse, handleOptions, jsonResponse, parseJsonBody } from '../../utils/response'
import { louisianaToday } from '../../utils/news/dates'
import { applyPostEdits, checkPostBody, POST_LIST_COLUMNS, postExpired, uniqueSlug, type PostBody, type PostRow } from '../../utils/posts'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authed = await requirePostReader(context.request, context.env)
  if (isResponse(authed)) return authed

  // Drafts first (they're what you're working on), then newest.
  const { results } = await context.env.DB.prepare(
    `SELECT ${POST_LIST_COLUMNS}, active_until FROM lca_posts
      WHERE source = 'lca' OR promoted_at IS NOT NULL
      ORDER BY (status = 'draft') DESC, pinned DESC, COALESCE(published_at, created_at) DESC`,
  ).all<Omit<PostRow, 'body_html'>>()
  const today = louisianaToday()
  return jsonResponse({ posts: (results ?? []).map((p) => ({ ...p, expired: postExpired(p, today) })) })
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const authed = await requirePostWriter(context.request, context.env)
  if (isResponse(authed)) return authed

  const body = await parseJsonBody<PostBody>(context.request)
  // Hold every field to its kind before the draft row is written, so a body
  // made by hand cannot throw past the title read below or leave a row behind.
  const fieldError = checkPostBody(body)
  if (fieldError) return errorResponse(fieldError, 400)
  const title = body?.title?.trim()
  if (!title) return errorResponse('A title is required', 400)

  const id = `post-${crypto.randomUUID()}`
  const slug = await uniqueSlug(context.env.DB, body?.slug?.trim() || title)
  await context.env.DB.prepare(
    `INSERT INTO lca_posts (id, slug, title, created_by, updated_by) VALUES (?, ?, ?, ?, ?)`,
  ).bind(id, slug, title, authed.member.id, authed.member.id).run()

  // Everything else goes through the same path as an edit.
  const result = await applyPostEdits(context.env.DB, id, { ...body, slug: undefined }, authed.member.id)
  if (typeof result === 'string') {
    await context.env.DB.prepare('DELETE FROM lca_posts WHERE id = ?').bind(id).run()
    return errorResponse(result, 400)
  }
  await recordPostAction(context.env.DB, authed.member, 'post_create', result.title, { postId: id })
  if (result.status === 'published') await recordPostAction(context.env.DB, authed.member, 'post_publish', result.title, { postId: id })
  return jsonResponse({ post: { ...result, expired: postExpired(result, louisianaToday()) } }, 201)
}
