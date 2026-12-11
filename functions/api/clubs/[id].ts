// functions/api/clubs/[id].ts
// Public, read-only. The club PATCH lives at /api/admin/clubs/[id] —
// the duplicate PATCH that used to live here has been removed so there is
// exactly one write path per operation.
//
// With CLUB_PAGES_ON set (functions/utils/clubs/pages.ts) a player is no
// longer tied to a club, so the answer carries an empty officers list and
// club_officers is not read; the rows stay in the table. With it unset the
// answer is what it was.
import type { Env } from '../../types'
import { errorResponse, handleOptions, jsonResponse } from '../../utils/response'
import { getDb } from '../../db/client'
import { sectionResponsesFor } from '../../utils/events/sectionsRepo'
import { CLUB_EMAIL_HIDDEN, publicClubAnswer } from '../../utils/clubs/publicAnswer'
import { clubIdByShortAddress } from '../../utils/clubs/pageAnswer'
import { CLUB_PAGES_ON } from '../../utils/clubs/pages'
import { louisianaToday } from '../../utils/news/dates'
import { clubNewsActiveWhere } from '../../../domain/news/activeWindow'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const part = context.params.id as string

  // Today's 13 columns by name, in the table's own order, the ones
  // PUBLIC_CLUB_COLUMNS lists, so a column added to clubs later is not
  // answered by accident.
  const clubById = (id: string) => context.env.DB.prepare(
    `SELECT id, name, city, location, description, meeting_schedule, contact_email,
            created_at, color, image_url, region, latitude, longitude
     FROM clubs
     WHERE id = ?`,
  )
    .bind(id)
    .first()

  // The address part names a club by its id first, as it always has, so
  // every address that found a club finds the same one; then by the club's
  // short address, its current one or an old one, as the new club page
  // finds it (choice 8 (a)), whatever the switches say. Everything
  // after is read by the found club's id, so a club's answer is the same
  // bytes at either address.
  let club = await clubById(part)
  if (!club) {
    const found = await clubIdByShortAddress(context.env.DB, part)
    if (found) club = await clubById(found)
  }

  if (!club) {
    return errorResponse('Club not found', 404)
  }
  const clubId = club.id as string

  // Each officer by role and name: the public answer carries no officer's
  // email. None at all while CLUB_PAGES_ON is set, and nothing is read.
  const officers = CLUB_PAGES_ON ? { results: [] } : await context.env.DB.prepare(
    `SELECT co.id, co.role, m.full_name
     FROM club_officers co
     JOIN members m ON co.member_id = m.id
     WHERE co.club_id = ?
     ORDER BY co.role`,
  )
    .bind(clubId)
    .all()

  // Hidden (draft) tournaments must not leak onto public club pages — they
  // previously showed here with links that 404'd on the detail endpoint.
  const tournaments = await context.env.DB.prepare(
    `SELECT id, name, date, end_date, status, entry_fee, rounds
     FROM tournaments
     WHERE club_id = ? AND is_visible = 1
     ORDER BY date DESC`,
  )
    .bind(clubId)
    .all<{ id: string; name: string; date: string; end_date: string | null; status: string; entry_fee: number; rounds: number }>()
  // The live sections of all of them, read together from tournament_sections.
  const sections = await sectionResponsesFor(getDb(context.env.DB), tournaments.results.map((t) => t.id))

  // A club's post past its last day to show (domain/news/activeWindow.ts) is left off.
  const news = await context.env.DB.prepare(
    `SELECT id, title, excerpt, news_date
     FROM club_news
     WHERE club_id = ? AND ${clubNewsActiveWhere()}
     ORDER BY news_date DESC
     LIMIT 10`,
  )
    .bind(clubId, louisianaToday())
    .all()

  return jsonResponse({
    club: publicClubAnswer(club, CLUB_EMAIL_HIDDEN),
    officers: officers.results,
    tournaments: tournaments.results.map((t) => ({
      id: t.id,
      name: t.name,
      date: t.date,
      end_date: t.end_date,
      status: t.status,
      entry_fee: t.entry_fee,
      sections: sections.get(t.id) ?? [],
      rounds: t.rounds,
    })),
    news: news.results,
  })
}
