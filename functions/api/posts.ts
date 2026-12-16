// functions/api/posts.ts — public list of published LCA news posts.
// A post past its last day to show (active_until, or its own date plus 30
// days when it has none; domain/news/activeWindow.ts) is left off the list.
// Its own page (/api/posts/[slug]) still opens, so a shared link keeps working.
import type { Env } from '../types'
import { postActiveWhere } from '../../domain/news/activeWindow'
import { louisianaToday } from '../utils/news/dates'
import { pagePostWhere } from '../utils/news/readers'
import { POST_LIST_COLUMNS } from '../utils/posts'
import { handleOptions, jsonResponse } from '../utils/response'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const raw = Number(new URL(context.request.url).searchParams.get('limit') ?? 20)
  const limit = Number.isFinite(raw) ? Math.min(Math.max(Math.trunc(raw), 1), 50) : 20

  const { results } = await context.env.DB.prepare(
    `SELECT ${POST_LIST_COLUMNS}, facebook_url FROM lca_posts
      WHERE ${pagePostWhere()} AND ${postActiveWhere()}
      ORDER BY pinned DESC, published_at DESC, created_at DESC
      LIMIT ?`,
  ).bind(louisianaToday(), limit).all()

  return jsonResponse({ posts: results ?? [] }, 200)
}
