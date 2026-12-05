// functions/api/admin/mail/people-search.ts
//
// GET /api/admin/mail/people-search?q=&limit=&offset=: the members a letter's people picker may add, found by name,
// for Group email's "Specific people" and the Email page's letter to chosen people (src/areas/admin/mail/
// PeoplePicker.tsx). Its contract is mailPeopleSearchResponseSchema in domain/contracts/mailPeople.ts: one page of
// { id, name }, and whether there are more. No address and no other field is ever answered.
//
// Let in by requireListMailer: an LCA admin with a second factor, the President seat's holder, and, while
// MAIL_LISTS_ON is set, the Media manager seat's holder; everyone else gets its refusal. Nothing is written.
//
// The rules, as the picker has always offered members (GET /api/admin/members, read whole and searched in the
// browser), but on the server and by name alone:
// - Every member who is not a guest (a walk-in's stand-in account), as the member list reads them.
// - The search words, trimmed, held in the name anywhere, case blind for plain letters, with % and _ matched as
//   themselves. Never the email address: words with an @ in them, or fewer than PEOPLE_SEARCH_MIN characters, answer
//   no one, so no search can test whether an address belongs to a member.
// - Ordered by name, then id, so pages never overlap. `limit` is PEOPLE_SEARCH_PAGE when not given, at most
//   PEOPLE_SEARCH_MAX; `offset` is from 0 to PEOPLE_SEARCH_MAX_OFFSET; a value that is not a whole number takes the
//   default. `more` is true when a row stands after the page.
import type { Env } from '../../../types'
import type { MailPeopleSearchResponse } from '../../../../domain/contracts/mailPeople'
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

/** A whole number from the query between `low` and `high`, or `fallback` for anything else. */
function wholeNumber(value: string | null, fallback: number, low: number, high: number): number {
  if (value === null || !/^\d+$/.test(value.trim())) return fallback
  return Math.min(high, Math.max(low, Number(value.trim())))
}

/** The search words as a LIKE pattern that holds them anywhere, with \, % and _ matched as themselves. */
export function containsPattern(words: string): string {
  return `%${words.replace(/[\\%_]/g, (c) => `\\${c}`)}%`
}

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authed = await requireListMailer(context.request, context.env)
  if (isResponse(authed)) return authed

  const url = new URL(context.request.url)
  const words = (url.searchParams.get('q') ?? '').trim().slice(0, PEOPLE_SEARCH_MAX_WORDS)
  const limit = wholeNumber(url.searchParams.get('limit'), PEOPLE_SEARCH_PAGE, 1, PEOPLE_SEARCH_MAX)
  const offset = wholeNumber(url.searchParams.get('offset'), 0, 0, PEOPLE_SEARCH_MAX_OFFSET)

  const none: MailPeopleSearchResponse = { people: [], more: false }
  if ([...words].length < PEOPLE_SEARCH_MIN || words.includes('@')) return jsonResponse(none, 200, { 'Cache-Control': 'no-store' })

  // One row past the page says whether there are more.
  const { results } = await context.env.DB.prepare(
    `SELECT id, full_name AS name
       FROM members
      WHERE role != 'guest' AND full_name LIKE ?1 ESCAPE '\\'
      ORDER BY full_name ASC, id ASC
      LIMIT ?2 OFFSET ?3`,
  )
    .bind(containsPattern(words), limit + 1, offset)
    .all<{ id: string; name: string }>()

  const rows = results ?? []
  const body: MailPeopleSearchResponse = {
    people: rows.slice(0, limit).map((row) => ({ id: row.id, name: row.name })),
    more: rows.length > limit,
  }
  return jsonResponse(body, 200, { 'Cache-Control': 'no-store' })
}
