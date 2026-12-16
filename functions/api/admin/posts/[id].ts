// functions/api/admin/posts/[id].ts — edit or delete one LCA news post.
// With MAIL_TOOLS_ON set the holder of the Media manager seat is let in beside an LCA admin (requirePostReader and
// requirePostWriter in functions/utils/auth.ts), and an edit that publishes a draft and a delete each write an Admin
// activity row (functions/utils/admin/postAudit.ts); unset, each answers as before and reads nothing more.
// The post comes with `expired`, true for a published post the public lists no longer show (its active_until, migration
// 0110, is past); an edit may send activeUntil (YYYY-MM-DD, or null or empty for the default, 30 days after its date).
import type { Env } from '../../../types'
import { isResponse, requirePostReader, requirePostWriter } from '../../../utils/auth'
import { recordPostAction } from '../../../utils/admin/postAudit'
import { MAIL_TOOLS_ON } from '../../../utils/mail/switches'
import { errorResponse, handleOptions, jsonResponse, parseJsonBody } from '../../../utils/response'
import { louisianaToday } from '../../../utils/news/dates'
import { applyPostEdits, postExpired, type PostBody, type PostRow } from '../../../utils/posts'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authed = await requirePostReader(context.request, context.env)
  if (isResponse(authed)) return authed
  const post = await context.env.DB.prepare('SELECT * FROM lca_posts WHERE id = ?')
    .bind(context.params.id as string).first<PostRow>()
  if (!post) return errorResponse('Post not found', 404)
  return jsonResponse({ post: { ...post, expired: postExpired(post, louisianaToday()) } })
}

export const onRequestPatch: PagesFunction<Env> = async (context) => {
  const authed = await requirePostWriter(context.request, context.env)
  if (isResponse(authed)) return authed

  const body = await parseJsonBody<PostBody>(context.request)
  if (!body) return errorResponse('Invalid JSON body', 400)

  const id = context.params.id as string
  // Whether this edit publishes the post is read against the status before it, only while the switch is set.
  const before = MAIL_TOOLS_ON
    ? await context.env.DB.prepare('SELECT status FROM lca_posts WHERE id = ?').bind(id).first<{ status: string }>()
    : null
  const result = await applyPostEdits(context.env.DB, id, body, authed.member.id)
  if (typeof result === 'string') {
    return errorResponse(result, result === 'Post not found' ? 404 : 400)
  }
  if (before && before.status !== 'published' && result.status === 'published') {
    await recordPostAction(context.env.DB, authed.member, 'post_publish', result.title, { postId: id })
  }
  return jsonResponse({ post: { ...result, expired: postExpired(result, louisianaToday()) } })
}

export const onRequestDelete: PagesFunction<Env> = async (context) => {
  const authed = await requirePostWriter(context.request, context.env)
  if (isResponse(authed)) return authed

  const id = context.params.id as string
  const gone = MAIL_TOOLS_ON
    ? await context.env.DB.prepare('SELECT title FROM lca_posts WHERE id = ?').bind(id).first<{ title: string }>()
    : null
  const result = await context.env.DB.prepare('DELETE FROM lca_posts WHERE id = ?').bind(id).run()
  if (!result.meta.changes) return errorResponse('Post not found', 404)
  if (gone) await recordPostAction(context.env.DB, authed.member, 'post_delete', gone.title, { postId: id })
  // The picture goes too; a missing one is fine.
  try {
    await context.env.CLUB_LOGOS.delete(`posts/${id}.jpg`)
  } catch {
    // best effort
  }
  return jsonResponse({ success: true })
}
