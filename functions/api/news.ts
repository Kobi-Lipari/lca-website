// functions/api/news.ts
//
// The News page's data (WS10). `news` is today's answer, the latest 50 club
// posts with each club's name and colour. The rest is the new page's:
//   latest  one dated list with its one pin, the chips' counts, the years and a
//           cursor for "Load 10 more"; ?source=all|facebook|lca, ?category=,
//           ?year= and ?cursor=
//   recent  the three newest finished LCA events, with their section winners
//   clubs   the newest club posts, for From the clubs
// Public, and read-only. A hidden post is never read; club posts are not in Latest.

import { parseCategory, parseSource, parseYear } from '../../domain/news/categories'
import type { Env } from '../types'
import { readClubNews, readNewsFeed } from '../utils/news/feed'
import { handleOptions, jsonResponse } from '../utils/response'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  const params = new URL(ctx.request.url).searchParams
  const [news, feed] = await Promise.all([
    readClubNews(ctx.env.DB, 50),
    readNewsFeed(ctx.env.DB, {
      source: parseSource(params.get('source')),
      category: parseCategory(params.get('category')),
      year: parseYear(params.get('year')),
      cursor: params.get('cursor'),
    }),
  ])
  return jsonResponse({ news, ...feed })
}
