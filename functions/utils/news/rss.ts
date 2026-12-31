// functions/utils/news/rss.ts
//
// The RSS 2.0 file for /news/rss.xml: the posts News lists, newest first. A
// story or a promoted post links to its page here; a mirrored Facebook post
// with none links to Facebook, as its row on News does. A hidden post is never
// in it. Built as text here so a test can
// read it without a server.
import { listablePostWhere, pagePostWhere } from './readers'
import { WEEKDAYS, MONTHS } from '../../../domain/format/date'

export interface FeedItem {
  slug: string
  title: string
  summary: string
  published_at: string | null
  created_at: string
  /** Where the post is, when it has no page here: its Facebook address. */
  facebook_url?: string | null
}

/** Characters XML cannot carry as text, written as entities; control characters dropped. */
export function xmlText(value: string): string {
  return value
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/** "2026-10-01" as RFC 822 noon UTC: "Thu, 01 Oct 2026 12:00:00 GMT". */
export function rfc822(day: string): string {
  const ms = Date.parse(`${day.slice(0, 10)}T12:00:00Z`)
  if (Number.isNaN(ms)) return ''
  const d = new Date(ms)
  const two = (n: number) => String(n).padStart(2, '0')
  return `${WEEKDAYS[d.getUTCDay()]}, ${two(d.getUTCDate())} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()} 12:00:00 GMT`
}

export function buildRss(origin: string, items: readonly FeedItem[]): string {
  const newest = items.map((i) => (i.published_at ?? i.created_at).slice(0, 10)).sort().reverse()[0]
  const body = items.map((i) => {
    const link = i.facebook_url ?? `${origin}/news/${encodeURIComponent(i.slug)}`
    const day = (i.published_at ?? i.created_at).slice(0, 10)
    return [
      '    <item>',
      `      <title>${xmlText(i.title)}</title>`,
      `      <link>${xmlText(link)}</link>`,
      `      <guid isPermaLink="true">${xmlText(link)}</guid>`,
      `      <pubDate>${rfc822(day)}</pubDate>`,
      i.summary ? `      <description>${xmlText(i.summary)}</description>` : null,
      '    </item>',
    ].filter((line): line is string => line !== null).join('\n')
  }).join('\n')
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    '    <title>Louisiana Chess Association news</title>',
    `    <link>${xmlText(`${origin}/news`)}</link>`,
    `    <atom:link href="${xmlText(`${origin}/news/rss.xml`)}" rel="self" type="application/rss+xml" />`,
    '    <description>Stories and updates from the Louisiana Chess Association.</description>',
    '    <language>en-us</language>',
    newest ? `    <lastBuildDate>${rfc822(newest)}</lastBuildDate>` : null,
    body || null,
    '  </channel>',
    '</rss>',
    '',
  ].filter((line): line is string => line !== null).join('\n')
}

/** The newest posts News lists, as the feed carries them. */
export async function readFeedItems(db: D1Database, limit = 30): Promise<FeedItem[]> {
  const { results } = await db.prepare(
    `SELECT slug, title, summary, published_at, created_at,
            CASE WHEN ${pagePostWhere()} THEN NULL ELSE facebook_url END AS facebook_url
       FROM lca_posts
      WHERE ${listablePostWhere()} AND ((${pagePostWhere()}) OR facebook_url LIKE 'https://%')
      ORDER BY COALESCE(published_at, created_at) DESC, id DESC LIMIT ?`,
  ).bind(limit).all<FeedItem>()
  return results ?? []
}
