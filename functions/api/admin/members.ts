// functions/api/admin/members.ts
import type { Env } from '../../types'
import { isObserver, isResponse, requireMemberList, requireNameSearch } from '../../utils/auth'
import { limit as countAgainst } from '../../utils/rateLimit'
import { errorResponse, handleOptions, jsonResponse } from '../../utils/response'
import { PAST_MEMBER_NAME } from '../../../domain/members/pastMember'
import {
  MEMBERS_FIND_CAP, MEMBERS_FIND_MIN, MEMBERS_PAGE_DEFAULT, MEMBERS_SEARCH_MAX, adminMembersQuerySchema, type MembersFilter,
} from '../../../domain/contracts/members'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

/** The query names that ask for a page rather than today's whole list. */
const PAGE_KEYS = ['filter', 'q', 'limit', 'offset', 'match', 'emails'] as const

/** How many name lookups one person may make in an hour, counted by their member id. */
export const FINDS_AN_HOUR = 200
/** The rate limit's route for the lookups (functions/utils/rateLimit.ts). */
export const FIND_LIMIT_ROUTE = 'admin/members:find'

export const FIND_WORDS = {
  tooShort: `Type at least ${MEMBERS_FIND_MIN} letters of the person's name.`,
  tooLong: `Type no more than ${MEMBERS_SEARCH_MAX} characters of the person's name.`,
  busy: 'You have searched too many times this hour. Try again in an hour.',
  cannot: 'The search cannot be made right now. Try again later.',
} as const

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const find = new URL(context.request.url).searchParams.get('find')
  if (find !== null) return findByName(context, find.trim())

  const authResult = await requireMemberList(context.request, context.env)
  if (isResponse(authResult)) return authResult

  // Observers see the full admin view (they can't change any of it).
  const isAdmin = authResult.member.role === 'lca_admin' || isObserver(authResult.member)

  // An LCA admin and the view-only roles read the whole row. The only other reader today is the Secretary-Treasurer
  // seat's holder (requireMemberList), who gets these six columns alone. Hiding a column in the page is not hiding it,
  // so role, club and the rest are left out of the answer.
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

  const search = (query.q ?? '').trim().toLowerCase()
  const db = context.env.DB
  if (query.emails) {
    const wanted = new Set(query.emails.map((e) => e.toLowerCase()))
    return jsonResponse(await findPage(db, columns, (m) => wanted.has(m.email.toLowerCase()), limit, offset))
  }
  if (search) {
    const nameEmail = query.match === 'name-email'
    return jsonResponse(await findPage(db, columns, (m) => (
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
async function findPage(db: D1Database, columns: string, found: (m: Slim) => boolean, limit: number, offset: number) {
  const { results } = await db.prepare(
    `SELECT m.id, m.full_name, m.email, m.uscf_id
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
 * One person looked up by name: at least MEMBERS_FIND_MIN characters, at most MEMBERS_FIND_CAP people, each with
 * their name, US Chess ID and membership. Never an address. A guardian's child profile, a walk-in row and an account
 * nobody has named yet are never answered. instr() reads the words as they are, so no character in them is a pattern.
 */
async function findByName(context: Parameters<PagesFunction<Env>>[0], text: string): Promise<Response> {
  const authed = await requireNameSearch(context.request, context.env)
  if (isResponse(authed)) return authed
  if (text.length < MEMBERS_FIND_MIN) return errorResponse(FIND_WORDS.tooShort, 400)
  if (text.length > MEMBERS_SEARCH_MAX) return errorResponse(FIND_WORDS.tooLong, 400)
  const counted = await countAgainst(context.env, context.request, FIND_LIMIT_ROUTE, { perHour: FINDS_AN_HOUR, key: authed.member.id })
  if (!counted.ok) return errorResponse(counted.status === 429 ? FIND_WORDS.busy : FIND_WORDS.cannot, counted.status)
  const { results } = await context.env.DB.prepare(
    `SELECT m.id, m.full_name, m.uscf_id, m.membership_status, m.membership_expiry
       FROM members m
      WHERE m.role != 'guest' AND m.guardian_id IS NULL AND m.full_name != ? AND instr(lower(m.full_name), lower(?)) > 0
      ORDER BY m.full_name COLLATE NOCASE, m.id
      LIMIT ?`,
  ).bind(PAST_MEMBER_NAME, text, MEMBERS_FIND_CAP + 1).all()
  const found = results ?? []
  return jsonResponse({ members: found.slice(0, MEMBERS_FIND_CAP), more: found.length > MEMBERS_FIND_CAP }, 200, { 'Cache-Control': 'no-store' })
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
