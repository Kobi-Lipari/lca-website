// functions/api/admin/news/[id]/promote.ts — Promote to story: a mirrored Facebook post gets a headline and a page of its own.
// LCA admins only (assumed, P2.32), audited. The post keeps its link back to Facebook.
import { promoteRequestSchema } from '../../../../../domain/contracts'
import type { Env } from '../../../../types'
import { isResponse, requireAdmin } from '../../../../utils/auth'
import { promotePost } from '../../../../utils/news/admin'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../../../utils/response'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const authed = await requireAdmin(context.request, context.env)
  if (isResponse(authed)) return authed
  const body = await parseBody(context.request, promoteRequestSchema)
  if (body instanceof Response) return body
  const result = await promotePost(context.env.DB, authed.member, context.params.id as string, body)
  return result.ok ? jsonResponse({ post: result.post }) : errorResponse(result.error, result.status)
}
