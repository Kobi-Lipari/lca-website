// functions/api/admin/clubs/[id]/news/[newsId].ts
// One club post: PATCH changes its last day to show on the public lists
// (activeUntil: YYYY-MM-DD, or null or empty for the default, the news date
// plus 30 days; migration 0110, domain/news/activeWindow.ts), and DELETE
// takes it away. Both are the club's rep's, as posting is.
import type { Env } from '../../../../../types'
import { isResponse, requireClubRep } from '../../../../../utils/auth'
import { louisianaToday } from '../../../../../utils/news/dates'
import { errorResponse, handleOptions, jsonResponse, parseJsonBody } from '../../../../../utils/response'
import { defaultActiveUntil, isNewsActive, readActiveUntil } from '../../../../../../domain/news/activeWindow'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPatch: PagesFunction<Env> = async (context) => {
  const clubId = context.params.id as string
  const newsId = context.params.newsId as string
  const authResult = await requireClubRep(context.request, context.env, clubId)
  if (isResponse(authResult)) return authResult

  const body = await parseJsonBody<{ activeUntil?: unknown }>(context.request)
  if (!body || typeof body !== 'object' || Array.isArray(body)) return errorResponse('Invalid JSON body', 400)
  const until = readActiveUntil(body.activeUntil)
  if (!until.ok) return errorResponse(until.message, 400)
  if (until.value === undefined) return errorResponse('activeUntil is required', 400)

  const row = await context.env.DB.prepare('SELECT news_date FROM club_news WHERE id = ? AND club_id = ?')
    .bind(newsId, clubId)
    .first<{ news_date: string }>()
  if (!row) return errorResponse('News post not found', 404)

  const today = louisianaToday()
  const activeUntil = until.value ?? defaultActiveUntil(row.news_date) ?? defaultActiveUntil(today)
  await context.env.DB.prepare('UPDATE club_news SET active_until = ? WHERE id = ? AND club_id = ?')
    .bind(activeUntil, newsId, clubId)
    .run()

  const news = await context.env.DB.prepare('SELECT id, title, news_date, excerpt, active_until FROM club_news WHERE id = ?')
    .bind(newsId)
    .first<{ id: string; title: string; news_date: string; excerpt: string; active_until: string | null }>()
  if (!news) return errorResponse('News post not found', 404)
  return jsonResponse({ news: { ...news, expired: !isNewsActive(news.active_until, news.news_date, today) } })
}

export const onRequestDelete: PagesFunction<Env> = async (context) => {
  const clubId = context.params.id as string
  const newsId = context.params.newsId as string
  const authResult = await requireClubRep(context.request, context.env, clubId)
  if (isResponse(authResult)) return authResult

  const result = await context.env.DB.prepare(
    `DELETE FROM club_news WHERE id = ? AND club_id = ?`,
  )
    .bind(newsId, clubId)
    .run()

  if (result.meta.changes === 0) {
    return errorResponse('News post not found', 404)
  }

  return jsonResponse({ deleted: true })
}
