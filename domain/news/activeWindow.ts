// domain/news/activeWindow.ts
//
// How long an on-site news post stays on the public lists: an LCA post
// (lca_posts) and a club's post (club_news) each carry a last day to show,
// active_until (migration 0110). A post is shown through that day and drops
// off the lists the day after; its own page, the RSS file and search keep it,
// so a link someone shared still opens.
//
// A post with no active_until counts as showing for NEWS_ACTIVE_DAYS days
// after its own date. Every post written before 0110 has none, so the old
// posts stop showing without their rows being touched. A new post is saved
// with the default written in, so the date the admin page shows is the date
// the lists go by.
//
// Pure code: no database, DOM or Workers types. The days are Louisiana days
// ("2026-12-11"); the caller passes today (functions/utils/news/dates.ts
// louisianaToday on the server).

/** How many days after its own date a post shows when nobody chose a last day. */
export const NEWS_ACTIVE_DAYS = 30

/** The one refusal for a last day that is not a real YYYY-MM-DD date. */
export const ACTIVE_UNTIL_REFUSAL = 'The "show until" date must be a real date, written YYYY-MM-DD, or left empty.'

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/

/** True for a real calendar day written YYYY-MM-DD ("2026-02-30" is not one). */
export function isNewsDay(value: string): boolean {
  const m = DAY.exec(value)
  if (!m) return false
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const at = new Date(Date.UTC(y, mo - 1, d))
  return at.getUTCFullYear() === y && at.getUTCMonth() === mo - 1 && at.getUTCDate() === d
}

/** The day `days` days after a YYYY-MM-DD day. */
export function addNewsDays(day: string, days: number): string {
  const [y, mo, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, mo - 1, d + days)).toISOString().slice(0, 10)
}

/**
 * The last day a post shows when nobody chose one: its own date plus
 * NEWS_ACTIVE_DAYS. The date may be a day or a stored time ("2026-10-09" or
 * "2026-10-09 12:00:00"); only its first ten characters are read, as the SQL
 * below reads them. Null when those are not a real day.
 */
export function defaultActiveUntil(postDate: string | null | undefined): string | null {
  const day = (postDate ?? '').trim().slice(0, 10)
  return isNewsDay(day) ? addNewsDays(day, NEWS_ACTIVE_DAYS) : null
}

/** The last day a post shows: the one saved, or the default from its own date. */
export function lastActiveDay(activeUntil: string | null | undefined, postDate: string | null | undefined): string | null {
  return activeUntil ? activeUntil : defaultActiveUntil(postDate)
}

/**
 * Whether a post still shows on `today` (a Louisiana day, YYYY-MM-DD). The
 * last day is inclusive. A post with neither a saved last day nor a readable
 * date of its own is not shown, as the SQL below leaves it out.
 */
export function isNewsActive(activeUntil: string | null | undefined, postDate: string | null | undefined, today: string): boolean {
  const last = lastActiveDay(activeUntil, postDate)
  return last !== null && last >= today
}

/**
 * Reads the last day a create or edit request sends. Left out (undefined)
 * means "leave it as it is"; null or empty text means "the default"; a real
 * YYYY-MM-DD day is kept as it is. Anything else is refused with the one
 * message above.
 */
export function readActiveUntil(value: unknown): { ok: true; value: string | null | undefined } | { ok: false; message: string } {
  if (value === undefined) return { ok: true, value: undefined }
  if (value === null) return { ok: true, value: null }
  if (typeof value !== 'string') return { ok: false, message: ACTIVE_UNTIL_REFUSAL }
  const day = value.trim()
  if (day === '') return { ok: true, value: null }
  return isNewsDay(day) ? { ok: true, value: day } : { ok: false, message: ACTIVE_UNTIL_REFUSAL }
}

const ALIAS = /^[A-Za-z_][A-Za-z0-9_]*$/

function prefix(alias: string): string {
  if (alias !== '' && !ALIAS.test(alias)) throw new Error(`a table alias, not "${alias}"`)
  return alias === '' ? '' : `${alias}.`
}

/** The SQL for the last day a row shows, given the expression for the row's own date. */
function lastDaySql(untilColumn: string, dateExpression: string): string {
  return `COALESCE(${untilColumn}, date(substr(${dateExpression}, 1, 10), '+${NEWS_ACTIVE_DAYS} days'))`
}

/**
 * The WHERE piece that keeps an lca_posts row still showing. It takes one
 * bound value, today's Louisiana day. The post's own date is its published
 * day, or the day it was made when it has none.
 */
export function postActiveWhere(alias = ''): string {
  const p = prefix(alias)
  return `${lastDaySql(`${p}active_until`, `COALESCE(${p}published_at, ${p}created_at)`)} >= ?`
}

/** The WHERE piece that keeps a club_news row still showing, by its news date. It takes one bound value, today's Louisiana day. */
export function clubNewsActiveWhere(alias = ''): string {
  const p = prefix(alias)
  return `${lastDaySql(`${p}active_until`, `${p}news_date`)} >= ?`
}
