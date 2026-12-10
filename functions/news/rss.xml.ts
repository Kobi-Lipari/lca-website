// functions/news/rss.xml.ts — /news/rss.xml: the site's stories as an RSS 2.0 file (WS10).
import type { Env } from '../types'
import { buildRss, readFeedItems } from '../utils/news/rss'
import { resolveSiteUrl } from '../utils/site'

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const items = await readFeedItems(context.env.DB)
  return new Response(buildRss(resolveSiteUrl(context.env, context.request), items), {
    status: 200,
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=900',
    },
  })
}
