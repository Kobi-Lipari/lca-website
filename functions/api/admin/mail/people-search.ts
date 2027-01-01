// functions/api/admin/mail/people-search.ts
//
// GET /api/admin/mail/people-search?q=&limit=&offset=: the members a letter's people picker may add, found by name,
// for Group email's "Specific people" and the Email page's letter to chosen people (src/areas/admin/mail/
// PeoplePicker.tsx). Its contract is mailPeopleSearchResponseSchema in domain/contracts/mailPeople.ts: one page of
// { id, name, hint? }, and whether there are more. A member whose name two or more findable members share carries a
// `hint`, the start of their own email address up to where it differs from every other address of that name, never
// the @ or past it, then "•••" (sameNameHints in domain/mail/sameNameHints.ts). Members of one name who share one
// address get "Same email as another member" (SAME_EMAIL_HINT), with no part of it. The groups are compared by
// SQLite's own LOWER(TRIM(full_name)), and read across every findable member, not the page alone, so a member's hint
// is the same on every page and a twin on the next page still counts. No address, no domain and no other field is
// answered.
//
// Let in by requireListMailer: an LCA admin with a second factor, the President seat's holder, and, while
// MAIL_LISTS_ON is set, the Media manager seat's holder; everyone else gets its refusal. Nothing is written.
//
// The rules, as the picker has always offered members (GET /api/admin/members, read whole and searched in the
// browser), but on the server and by name alone:
// - Every member who is not a guest (a walk-in's stand-in account) and has an account of their own: a child's profile,
//   which a guardian holds, is never answered, since its mail is the guardian's. Nor are three
//   kinds of name, which this search never finds, so no name it answers can be, or give away, an address: a name with an @ in it;
//   a name that is the member's own email before its @, letter for letter, case blind; and the placeholder name of a
//   past member whose name is still to be added (PAST_MEMBER_NAME, functions/utils/admin/pastMembers.ts), which tells
//   no one apart. These members are not findable here; Group email's typed addresses still reach them.
// - The search words, trimmed, held in the name anywhere, case blind for plain letters, with % and _ matched as
//   themselves. Never the email address: words with an @ in them, or fewer than PEOPLE_SEARCH_MIN characters, answer
//   no one, so no search can test whether an address belongs to a member.
// - Ordered by name, then id, so pages never overlap. `limit` is PEOPLE_SEARCH_PAGE when not given, at most
//   PEOPLE_SEARCH_MAX; `offset` is from 0 to PEOPLE_SEARCH_MAX_OFFSET, and one past it answers an empty page rather
//   than the last page again; a value that is not a whole number takes the default. `more` is true when a row stands
//   after the page.
import type { Env } from '../../../types'
import type { MailPeopleSearchResponse } from '../../../../domain/contracts/mailPeople'
import { PAST_MEMBER_NAME } from '../../../../domain/members/pastMember'
import { SAME_EMAIL_HINT, hintKey, sameNameHints } from '../../../../domain/mail/sameNameHints'
import { isResponse, requireListMailer } from '../../../utils/auth'
import { handleOptions, jsonResponse } from '../../../utils/response'

/** The fewest characters a search holds before anyone is answered, as the picker asks after two letters. */
export const PEOPLE_SEARCH_MIN = 2
/** The page when no limit is given: the six matches the picker has always shown. */
export const PEOPLE_SEARCH_PAGE = 6
/** The most one page holds. */
export const PEOPLE_SEARCH_MAX = 50
/** The furthest a page may start. */
export const PEOPLE_SEARCH_MAX_OFFSET = 10_000
/** The longest search read; anything after it is left off. */
export const PEOPLE_SEARCH_MAX_WORDS = 100

/** A whole number from the query, or `fallback` for anything else. */
function wholeNumber(value: string | null, fallback: number): number {
  if (value === null || !/^\d+$/.test(value.trim())) return fallback
  return Number(value.trim())
}

/** The search words as a LIKE pattern that holds them anywhere, with \, % and _ matched as themselves. */
export function containsPattern(words: string): string {
  return `%${words.replace(/[\\%_]/g, (c) => `\\${c}`)}%`
}

/**
 * Who this search can find, as SQL over `m` (members) with ?4 the placeholder name: not a guest; not a child's profile
 * (guardian_id); no @ in the name; not
 * the placeholder name; and not a name that is the member's own email before its @, case blind.
 */
const FINDABLE = `m.role != 'guest'
        AND m.guardian_id IS NULL
        AND instr(m.full_name, '@') = 0
        AND m.full_name != ?4
        AND (instr(m.email, '@') = 0 OR LOWER(TRIM(m.full_name)) != LOWER(substr(m.email, 1, instr(m.email, '@') - 1)))`

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authed = await requireListMailer(context.request, context.env)
  if (isResponse(authed)) return authed

  const url = new URL(context.request.url)
  const words = (url.searchParams.get('q') ?? '').trim().slice(0, PEOPLE_SEARCH_MAX_WORDS)
  const limit = Math.min(PEOPLE_SEARCH_MAX, Math.max(1, wholeNumber(url.searchParams.get('limit'), PEOPLE_SEARCH_PAGE)))
  const offset = wholeNumber(url.searchParams.get('offset'), 0)

  const none: MailPeopleSearchResponse = { people: [], more: false }
  if ([...words].length < PEOPLE_SEARCH_MIN || words.includes('@') || offset > PEOPLE_SEARCH_MAX_OFFSET) {
    return jsonResponse(none, 200, { 'Cache-Control': 'no-store' })
  }

  // One row past the page says whether there are more.
  // Each row's name_key is its name as the same-name groups compare it, made by SQLite itself (LOWER(TRIM(...)), which
  // lowers A to Z alone and trims spaces alone), so an accented or oddly spaced name finds its group below.
  const { results } = await context.env.DB.prepare(
    `SELECT m.id, m.full_name AS name, LOWER(TRIM(m.full_name)) AS name_key
       FROM members m
      WHERE ${FINDABLE} AND m.full_name LIKE ?1 ESCAPE '\\'
      ORDER BY m.full_name ASC, m.id ASC
      LIMIT ?2 OFFSET ?3`,
  )
    .bind(containsPattern(words), limit + 1, offset, PAST_MEMBER_NAME)
    .all<{ id: string; name: string; name_key: string }>()
  const rows = (results ?? []).slice(0, limit)

  // Every findable member who has a name on this page, read whole, so a name's group is the same on every page. The
  // addresses are read here to make the hints, and never answered.
  const keys = [...new Set(rows.map((row) => row.name_key))]
  const hints = new Map<string, string>()
  if (keys.length > 0) {
    const { results: named } = await context.env.DB.prepare(
      `SELECT m.id, LOWER(TRIM(m.full_name)) AS name_key, m.email
         FROM members m
        WHERE ${FINDABLE} AND LOWER(TRIM(m.full_name)) IN (${keys.map((_, i) => `?${i + 5}`).join(', ')})
        ORDER BY m.id ASC`,
    )
      .bind(null, null, null, PAST_MEMBER_NAME, ...keys)
      .all<{ id: string; name_key: string; email: string }>()
    const groups = new Map<string, Array<{ id: string; email: string }>>()
    for (const row of named ?? []) groups.set(row.name_key, [...(groups.get(row.name_key) ?? []), row])
    for (const group of groups.values()) {
      if (group.length < 2) continue
      // The group by address first: members of one name who share one address (a household, or a row twice) are told
      // only that, with no part of it, and the hints are made over the addresses that differ.
      const byAddress = new Map<string, string[]>()
      for (const row of group) byAddress.set(hintKey(row.email), [...(byAddress.get(hintKey(row.email)) ?? []), row.id])
      const addresses = [...byAddress.keys()]
      const made = addresses.length > 1 ? sameNameHints(addresses) : []
      addresses.forEach((address, at) => {
        const ids = byAddress.get(address) ?? []
        const hint = ids.length > 1 ? SAME_EMAIL_HINT : made[at]
        if (hint) for (const id of ids) hints.set(id, hint)
      })
    }
  }

  const body: MailPeopleSearchResponse = {
    people: rows.map((row) => {
      const hint = hints.get(row.id)
      return hint ? { id: row.id, name: row.name, hint } : { id: row.id, name: row.name }
    }),
    more: (results ?? []).length > limit,
  }
  return jsonResponse(body, 200, { 'Cache-Control': 'no-store' })
}
