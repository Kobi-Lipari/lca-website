// functions/api/admin/clubs/[id]/news.ts
// Rewritten: the old version expected { title, body, news_date } while the
// frontend sends { title, newsDate, excerpt } and the schema (per the public
// club GET's SELECT) is excerpt-based — so date and excerpt were silently
// dropped, or the INSERT failed outright on a missing `body` column.
//
// Each post has a last day to show on the public lists (active_until,
// migration 0110; domain/news/activeWindow.ts). A post may send activeUntil
// (YYYY-MM-DD); left out, null or empty, the default is written in: the news
// date plus 30 days. The list answers each post's active_until and
// `expired`, true once the public lists no longer show it. A rep changes the
// day later with PATCH on ./news/[newsId].ts.
import type { Env } from '../../../../types'
import { isResponse, requireClubRep, requireClubView } from '../../../../utils/auth'
import { louisianaToday } from '../../../../utils/news/dates'
import {
  errorResponse,
  handleOptions,
  jsonResponse,
  parseJsonBody,
} from '../../../../utils/response'
import { defaultActiveUntil, isNewsActive, readActiveUntil } from '../../../../../domain/news/activeWindow'

interface CreateNewsBody {
  title?: string
  newsDate?: string
  excerpt?: string
  activeUntil?: string | null
}

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const clubId = context.params.id as string
  const authResult = await requireClubView(context.request, context.env, clubId)
  if (isResponse(authResult)) return authResult

  const { results } = await context.env.DB.prepare(
    `SELECT id, title, news_date, excerpt, active_until FROM club_news WHERE club_id = ? ORDER BY news_date DESC`,
  )
    .bind(clubId)
    .all<{ id: string; title: string; news_date: string; excerpt: string; active_until: string | null }>()

  const today = louisianaToday()
  return jsonResponse({
    news: (results ?? []).map((n) => ({ ...n, expired: !isNewsActive(n.active_until, n.news_date, today) })),
  })
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const clubId = context.params.id as string
  const authResult = await requireClubRep(context.request, context.env, clubId)
  if (isResponse(authResult)) return authResult

  const club = await context.env.DB.prepare('SELECT id FROM clubs WHERE id = ?')
    .bind(clubId)
    .first()

  if (!club) return errorResponse('Club not found', 404)

  const body = await parseJsonBody<CreateNewsBody>(context.request)
  const title = body?.title?.trim()
  const excerpt = body?.excerpt?.trim()
  if (!title || !excerpt) {
    return errorResponse('title and excerpt are required', 400)
  }
  const until = readActiveUntil(body?.activeUntil)
  if (!until.ok) return errorResponse(until.message, 400)

  // Today in Louisiana, not the UTC day, which is already tomorrow in the evening.
  const newsDate = body?.newsDate || louisianaToday()
  // A news date that is not a day leaves the default to today's, so the post still has a last day.
  const activeUntil = until.value ?? defaultActiveUntil(newsDate) ?? defaultActiveUntil(louisianaToday())
  const id = `news-${clubId}-${Date.now().toString(36)}`

  await context.env.DB.prepare(
    `INSERT INTO club_news (id, club_id, title, news_date, excerpt, active_until)
     VALUES (?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, clubId, title, newsDate, excerpt, activeUntil)
    .run()

  const news = await context.env.DB.prepare(
    'SELECT * FROM club_news WHERE id = ?',
  ).bind(id).first()

  return jsonResponse({ news }, 201)
}
