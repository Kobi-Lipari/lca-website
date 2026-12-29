// functions/api/admin/members.ts
import type { Env } from '../../types'
import { isObserver, isResponse, requireMemberList } from '../../utils/auth'
import { errorResponse, handleOptions, jsonResponse } from '../../utils/response'
import { PAST_MEMBER_NAME } from '../../../domain/members/pastMember'
import { MEMBERS_PAGE_DEFAULT, adminMembersQuerySchema, type MembersFilter } from '../../../domain/contracts/members'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

/** The query names that ask for a page rather than today's whole list. */
const PAGE_KEYS = ['filter', 'q', 'limit', 'offset', 'match', 'emails'] as const

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authResult = await requireMemberList(context.request, context.env)
  if (isResponse(authResult)) return authResult

  // Observers see the full admin view (they can't change any of it).
  const isAdmin = authResult.member.role === 'lca_admin' || isObserver(authResult.member)

  // Non-admins (auditor, club rep, director) get exactly the columns their view renders, plus
  // the USCF id the search box matches on. Hiding a column in the UI is not
  // hiding it — anyone can open the network tab — so role, club and the rest
  // are left out of the response rather than out of the table.
  // A club's rep is sent no address, and no search of theirs looks at one: the key stays, empty.
  const hideEmails = authResult.member.role === 'club_rep' && !authResult.seat
  const columns = isAdmin
    ? 'm.*, c.name as club_name'
    : `m.id, m.full_name, ${hideEmails ? "'' AS email" : 'm.email'}, m.uscf_id, m.membership_status, m.membership_expiry`

  const params = new URL(context.request.url).searchParams
  if (!PAGE_KEYS.some((key) => params.has(key))) {
    // role != 'guest' keeps walk-in synthetic members out of member management
    const { results } = await context.env.DB.prepare(
      `SELECT ${columns}
       FROM members m
       LEFT JOIN clubs c ON c.id = m.club_id
       WHERE m.role != 'guest'
       ORDER BY m.full_name ASC`,
    ).all()
    return jsonResponse({ members: results ?? [] })
  }

  const asked = adminMembersQuerySchema.safeParse(Object.fromEntries(PAGE_KEYS.filter((key) => params.has(key)).map((key) => [key, params.get(key)])))
  if (!asked.success) return errorResponse('The list was asked for in a way it cannot answer.', 400)
  const query = asked.data
  const limit = query.limit ?? MEMBERS_PAGE_DEFAULT
  const offset = query.offset ?? 0

  const search = (query.q ?? '').trim().toLowerCase()
  const db = context.env.DB
  if (query.emails) {
    const wanted = new Set(query.emails.map((e) => e.toLowerCase()))
    return jsonResponse(await findPage(db, columns, hideEmails, (m) => wanted.has(m.email.toLowerCase()), limit, offset))
  }
  if (search) {
    const nameEmail = query.match === 'name-email'
    return jsonResponse(await findPage(db, columns, hideEmails, (m) => (
      m.full_name.toLowerCase().includes(search) || m.email.toLowerCase().includes(search)
      || (!nameEmail && (m.uscf_id ?? '').toLowerCase().includes(search))), limit, offset))
  }

  // The rows the page and its total count, by the filter, with the counts in the same batch as the page.
  const { where, binds } = matching(query.filter ?? 'all')
  const [counts, page] = await db.batch([
    db.prepare(
      `SELECT COUNT(*) AS every_member,
              COALESCE(SUM(CASE WHEN m.full_name = ? THEN 1 ELSE 0 END), 0) AS unclaimed,
              COALESCE(SUM(CASE WHEN ${where} THEN 1 ELSE 0 END), 0) AS total
       FROM members m
       WHERE m.role != 'guest'`,
    ).bind(PAST_MEMBER_NAME, ...binds),
    db.prepare(
      `SELECT ${columns}
       FROM members m
       LEFT JOIN clubs c ON c.id = m.club_id
       WHERE m.role != 'guest' AND ${where}
       ORDER BY m.full_name ASC, m.id ASC
       LIMIT ? OFFSET ?`,
    ).bind(...binds, limit, offset),
  ])
  const count = (counts.results?.[0] ?? {}) as { every_member?: number; unclaimed?: number; total?: number }
  const members = page.results ?? []
  const total = Number(count.total ?? 0)
  return jsonResponse({
    members,
    total,
    all: Number(count.every_member ?? 0),
    unclaimed: Number(count.unclaimed ?? 0),
    nextOffset: offset + members.length < total ? offset + members.length : null,
  })
}

type Slim = { id: string; full_name: string; email: string; uscf_id: string | null }

/**
 * A search or a lookup, matched as the pages match today: the name, the email or the US Chess ID holding the words
 * typed, every letter's case set aside by the same toLowerCase, so "émile" finds "Émile" (SQLite's LIKE folds plain
 * letters alone). Four short columns of every member are read for the match; the page's rows are then read by id.
 */
async function findPage(db: D1Database, columns: string, hideEmails: boolean, found: (m: Slim) => boolean, limit: number, offset: number) {
  const { results } = await db.prepare(
    `SELECT m.id, m.full_name, ${hideEmails ? "'' AS email" : 'm.email'}, m.uscf_id
     FROM members m
     WHERE m.role != 'guest'
     ORDER BY m.full_name ASC, m.id ASC`,
  ).all<Slim>()
  const everyone = results ?? []
  const matched = everyone.filter(found)
  const ids = matched.slice(offset, offset + limit).map((m) => m.id)
  const page = ids.length === 0 ? [] : (await db.prepare(
    `SELECT ${columns}
     FROM members m
     LEFT JOIN clubs c ON c.id = m.club_id
     WHERE m.id IN (SELECT value FROM json_each(?))
     ORDER BY m.full_name ASC, m.id ASC`,
  ).bind(JSON.stringify(ids)).all()).results ?? []
  return {
    members: page,
    total: matched.length,
    all: everyone.length,
    unclaimed: everyone.filter((m) => m.full_name === PAST_MEMBER_NAME).length,
    nextOffset: offset + page.length < matched.length ? offset + page.length : null,
  }
}

/**
 * The condition a member must meet with no search, as the Members tab decides it: Active is an active membership,
 * No name yet the placeholder name an account made ahead carries, and All every member.
 */
function matching(filter: MembersFilter): { where: string; binds: unknown[] } {
  if (filter === 'active') return { where: "m.membership_status = 'active'", binds: [] }
  if (filter === 'unclaimed') return { where: 'm.full_name = ?', binds: [PAST_MEMBER_NAME] }
  return { where: '1 = 1', binds: [] }
}
