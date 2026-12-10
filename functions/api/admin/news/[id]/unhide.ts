// functions/api/admin/news/[id]/unhide.ts — unhide a mirrored Facebook post on the site. Facebook itself is untouched.
// LCA admins only (assumed, P2.32), audited.
import type { Env } from '../../../../types'
import { isResponse, requireAdmin } from '../../../../utils/auth'
import { setHidden } from '../../../../utils/news/admin'
import { errorResponse, handleOptions, jsonResponse } from '../../../../utils/response'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const authed = await requireAdmin(context.request, context.env)
  if (isResponse(authed)) return authed
  const result = await setHidden(context.env.DB, authed.member, context.params.id as string, false)
  return result.ok ? jsonResponse({ post: result.post }) : errorResponse(result.error, result.status)
}
