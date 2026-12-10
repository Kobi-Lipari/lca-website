// functions/api/admin/news.ts — Content › News: every post with its source and state (WS10).
import type { Env } from '../../types'
import { isResponse, requireAdminView } from '../../utils/auth'
import { listAdminNews } from '../../utils/news/admin'
import { handleOptions, jsonResponse } from '../../utils/response'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authed = await requireAdminView(context.request, context.env)
  if (isResponse(authed)) return authed
  return jsonResponse({ posts: await listAdminNews(context.env.DB) })
}
