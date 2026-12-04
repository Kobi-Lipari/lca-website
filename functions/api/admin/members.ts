// functions/api/admin/members.ts
import type { Env } from '../../types'
import { isObserver, isResponse, requireMemberDirectory } from '../../utils/auth'
import { errorResponse, handleOptions, jsonResponse } from '../../utils/response'
import { PAST_MEMBER_NAME } from '../../../domain/members/pastMember'
import { MEMBERS_PAGE_DEFAULT, adminMembersQuerySchema, type MembersFilter } from '../../../domain/contracts/members'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

/** The query names that ask for a page rather than today's whole list. */
const PAGE_KEYS = ['filter', 'q', 'limit', 'offset'] as const

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authResult = await requireMemberDirectory(context.request, context.env)
  if (isResponse(authResult)) return authResult

  // Observers see the full admin view (they can't change any of it).
  const isAdmin = authResult.member.role === 'lca_admin' || isObserver(authResult.member)

  // Non-admins (auditor, club rep, director) get exactly the columns their view renders, plus
  // the USCF id the search box matches on. Hiding a column in the UI is not
  // hiding it — anyone can open the network tab — so role, club and the rest
  // are left out of the response rather than out of the table.
  const columns = isAdmin
    ? 'm.*, c.name as club_name'
    : 'm.id, m.full_name, m.email, m.uscf_id, m.membership_status, m.membership_expiry'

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

  // The rows the page and its total count: a search across every member, else the filter, by the Members tab's rules.
  const { where, binds } = matching(query.filter ?? 'all', (query.q ?? '').trim())
  const db = context.env.DB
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

/**
 * The condition a member must meet, as the Members tab decides it: a search matches the name, the email or the
 * US Chess ID, whatever the filter; with no search, Active is an active membership, No name yet the placeholder name
 * an account made ahead carries, and All every member. LIKE ignores the case of ASCII letters, as the tab's search does.
 */
function matching(filter: MembersFilter, search: string): { where: string; binds: unknown[] } {
  if (search) {
    const like = `%${search.replace(/[\\%_]/g, (c) => `\\${c}`)}%`
    return {
      where: "(m.full_name LIKE ? ESCAPE '\\' OR m.email LIKE ? ESCAPE '\\' OR COALESCE(m.uscf_id, '') LIKE ? ESCAPE '\\')",
      binds: [like, like, like],
    }
  }
  if (filter === 'active') return { where: "m.membership_status = 'active'", binds: [] }
  if (filter === 'unclaimed') return { where: 'm.full_name = ?', binds: [PAST_MEMBER_NAME] }
  return { where: '1 = 1', binds: [] }
}
