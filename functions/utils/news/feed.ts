// functions/utils/news/feed.ts
//
// What GET /api/news answers for the News page: Latest (one dated list, its
// one pin, the chips' counts, the years and a cursor), Recent tournaments
// (the newest finished LCA events with their winners) and From the clubs.
//
// Facebook posts the site mirrors sit in Latest with their own text and
// photo; one that was never promoted has no page, so its `href` is null and
// the row links out to Facebook. A hidden post is never read. Club posts are
// never in Latest (they are their own section).
import {
  NEWS_CATEGORIES,
  NEWS_PAGE_SIZE,
  RECENT_EVENT_COUNT,
  type NewsCategory,
  type NewsSourceFilter,
} from '../../../domain/news/categories'
import { clubNewsActiveWhere } from '../../../domain/news/activeWindow'
import { finishedEvents, type FinishedEvent } from '../results/archive'
import { louisianaToday } from './dates'
import { listablePostWhere } from './readers'

export interface LatestRow {
  id: string
  slug: string
  title: string
  summary: string
  image_url: string | null
  category: NewsCategory | null
  source: 'lca' | 'facebook'
  /** The date shown on the row, "2026-10-01". */
  published_at: string
  /** The row's own page, or null for a mirrored post that was not promoted. */
  href: string | null
  facebook_url: string | null
}

export interface PinnedRow extends LatestRow {
  pinned_until: string | null
}

export interface ClubNewsRow {
  id: string
  club_id: string
  club_name: string
  club_color: string | null
  title: string
  news_date: string
  excerpt: string
}

export interface NewsFeed {
  latest: {
    pinned: PinnedRow | null
    items: LatestRow[]
    /** Rows of the whole list per category, under the From switch as it stands. */
    categories: Record<NewsCategory, number>
    /** Rows of the whole list per source, under the category as it stands. */
    sources: Record<NewsSourceFilter, number>
    years: number[]
    next: string | null
  }
  recent: FinishedEvent[]
  clubs: ClubNewsRow[]
}

export interface NewsQuery {
  source: NewsSourceFilter
  category: NewsCategory | null
  year: number | null
  cursor: string | null
  /** Today in Louisiana, "2026-10-09"; read once so a pin's last day is whole. */
  today?: string
}

interface PostRow {
  id: string
  slug: string
  title: string
  summary: string
  image_url: string | null
  category: string | null
  source: string
  facebook_url: string | null
  promoted_at: string | null
  pinned: number
  pinned_until: string | null
  published_at: string | null
  created_at: string
}

/** The date a row sorts and shows by: its published date, or the day it was made. */
function dateOf(row: PostRow): string {
  return (row.published_at ?? row.created_at).slice(0, 10)
}

function shape(row: PostRow): LatestRow {
  const mirrored = row.source === 'facebook'
  const hasPage = !mirrored || row.promoted_at !== null
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    image_url: row.image_url,
    category: (NEWS_CATEGORIES as readonly string[]).includes(row.category ?? '') ? (row.category as NewsCategory) : null,
    source: mirrored ? 'facebook' : 'lca',
    published_at: dateOf(row),
    href: hasPage ? `/news/${row.slug}` : null,
    facebook_url: row.facebook_url,
  }
}

/** A cursor is "<date>|<id>" of the last row sent, made safe for an address. */
export function encodeCursor(row: { published_at: string; id: string }): string {
  return btoa(`${row.published_at}|${row.id}`).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function decodeCursor(value: string | null): { date: string; id: string } | null {
  if (!value) return null
  try {
    const padded = value.replace(/-/g, '+').replace(/_/g, '/')
    const [date, ...rest] = atob(padded).split('|')
    const id = rest.join('|')
    return /^\d{4}-\d{2}-\d{2}$/.test(date) && id ? { date, id } : null
  } catch {
    return null
  }
}

const SORT_DATE = `substr(COALESCE(published_at, created_at), 1, 10)`

const COLUMNS = `id, slug, title, summary, image_url, category, source, facebook_url, promoted_at, pinned, pinned_until, published_at, created_at`

export async function readNewsFeed(db: D1Database, query: NewsQuery): Promise<NewsFeed> {
  const today = query.today ?? louisianaToday()
  const base = listablePostWhere()

  // The chips' counts and the years, from one light read of every listable row.
  const { results: all } = await db.prepare(
    `SELECT category, source, ${SORT_DATE} AS day FROM lca_posts WHERE ${base}`,
  ).all<{ category: string | null; source: string; day: string }>()
  const rows = all ?? []
  const counted = rows.filter((r) => !query.year || r.day.startsWith(`${query.year}-`))
  const categories = Object.fromEntries(NEWS_CATEGORIES.map((c) => [c, 0])) as Record<NewsCategory, number>
  const sources: Record<NewsSourceFilter, number> = { all: 0, facebook: 0, lca: 0 }
  for (const r of counted) {
    if ((query.source === 'all' || r.source === query.source) && r.category && r.category in categories) {
      categories[r.category as NewsCategory] += 1
    }
    if (!query.category || r.category === query.category) {
      sources.all += 1
      if (r.source === 'facebook') sources.facebook += 1
      else sources.lca += 1
    }
  }
  const years = [...new Set(rows.map((r) => Number(r.day.slice(0, 4))))].filter((y) => y > 0).sort((a, b) => b - a)

  // The filters that narrow the rows themselves.
  const where = [base]
  const binds: Array<string | number> = []
  if (query.source !== 'all') { where.push('source = ?'); binds.push(query.source) }
  if (query.category) { where.push('category = ?'); binds.push(query.category) }
  if (query.year) { where.push(`${SORT_DATE} LIKE ?`); binds.push(`${query.year}-%`) }

  // The one pin: the newest pinned post whose last day has not passed. It sits above the list on the first page only.
  let pinned: PinnedRow | null = null
  const cursor = decodeCursor(query.cursor)
  if (!cursor) {
    const pin = await db.prepare(
      `SELECT ${COLUMNS} FROM lca_posts
        WHERE ${where.join(' AND ')} AND pinned = 1 AND (pinned_until IS NULL OR pinned_until >= ?)
        ORDER BY ${SORT_DATE} DESC, id DESC LIMIT 1`,
    ).bind(...binds, today).first<PostRow>()
    if (pin) pinned = { ...shape(pin), pinned_until: pin.pinned_until }
  }

  const listWhere = [...where]
  const listBinds = [...binds]
  if (pinned) { listWhere.push('id <> ?'); listBinds.push(pinned.id) }
  if (cursor) {
    listWhere.push(`(${SORT_DATE} < ? OR (${SORT_DATE} = ? AND id < ?))`)
    listBinds.push(cursor.date, cursor.date, cursor.id)
  }
  const { results } = await db.prepare(
    `SELECT ${COLUMNS} FROM lca_posts WHERE ${listWhere.join(' AND ')}
      ORDER BY ${SORT_DATE} DESC, id DESC LIMIT ?`,
  ).bind(...listBinds, NEWS_PAGE_SIZE + 1).all<PostRow>()
  const found = results ?? []
  const items = found.slice(0, NEWS_PAGE_SIZE).map(shape)
  const next = found.length > NEWS_PAGE_SIZE ? encodeCursor(items[items.length - 1]) : null

  const [recent, clubs] = await Promise.all([
    cursor ? Promise.resolve([] as FinishedEvent[]) : finishedEvents(db, { limit: RECENT_EVENT_COUNT }),
    cursor ? Promise.resolve([] as ClubNewsRow[]) : readClubNews(db, 6, today),
  ])

  return { latest: { pinned, items, categories, sources, years, next }, recent, clubs }
}

/** The latest club posts, newest first, with each club's name and colour. */
export async function readClubNews(db: D1Database, limit: number, today: string = louisianaToday()): Promise<ClubNewsRow[]> {
  // A club's post past its last day to show (domain/news/activeWindow.ts) is left off.
  const { results } = await db.prepare(
    `SELECT cn.id, cn.club_id, cn.title, cn.news_date, cn.excerpt, c.name AS club_name, c.color AS club_color
       FROM club_news cn JOIN clubs c ON cn.club_id = c.id
      WHERE ${clubNewsActiveWhere('cn')}
      ORDER BY cn.news_date DESC, cn.created_at DESC LIMIT ?`,
  ).bind(today, limit).all<ClubNewsRow>()
  return results ?? []
}
