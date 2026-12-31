// functions/utils/mail/archiveReads.ts
//
// What the mail archive's routes share: the switch and the bucket checks, the filters of the list read from the address,
// the row as the page's contract names it, the forwarding addresses as the page lists them, and the one place a read is written
// to the Admin activity log. Nothing here changes a message or a file.
import { ARCHIVE_PAGE_SIZE, isArchiveKey, isForwardStatus, oneLine, readDestinations, type ForwardStatus } from '../../../domain/mail/archive'
import { LINK_MARKS, cutSignInLinks } from '../../../domain/mail/signInLinks'
import { lcaTimeToMs } from '../time'
import type { Env, MemberRow } from '../../types'
import type { AdminAction } from '../admin/audit'
import { auditId } from '../admin/auditId'
import { errorResponse } from '../response'
import { MAIL_ARCHIVE_ON } from './switches'

/** The columns a list or a message reads from mail_archive. */
export const ARCHIVE_COLUMNS =
  'id, received_at, envelope_from, envelope_to, header_from, header_to, header_cc, subject, size, has_attachments, snippet, r2_key, forward_status, likely_junk'

export interface ArchiveRow {
  id: string
  received_at: string
  envelope_from: string
  envelope_to: string
  header_from: string | null
  header_to: string | null
  header_cc: string | null
  subject: string | null
  size: number
  has_attachments: number
  snippet: string
  r2_key: string | null
  forward_status: string
  likely_junk: number
}

/** The row as the list shows it. */
export function itemOf(row: ArchiveRow) {
  const status: ForwardStatus = isForwardStatus(row.forward_status) ? row.forward_status : 'pending'
  return {
    id: row.id,
    receivedAt: row.received_at,
    from: row.header_from || row.envelope_from,
    to: row.envelope_to,
    subject: row.subject,
    // Taken out again here for a row filed before the archive left these links out.
    snippet: cutSignInLinks(row.snippet),
    size: row.size,
    hasAttachments: row.has_attachments === 1,
    forward: status,
    hasFile: isArchiveKey(row.r2_key),
    likelyJunk: row.likely_junk === 1,
  }
}

/** The 404 every route gives while the switch is unset, before it reads anything. */
export const switchedOff = (): Response | null => (MAIL_ARCHIVE_ON ? null : errorResponse('Not found', 404))

/** The 503 for a site with no bucket bound (the binding is held until the bucket exists). */
export const noBucket = (env: Env): Response | null => (env.MAIL_ARCHIVE ? null : errorResponse('The mail archive is not set up yet.', 503))

/** Escapes the characters LIKE reads as its own, for use with ESCAPE '\'. */
export const likeOf = (text: string): string => `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`

/**
 * A column of a message's text as far as the words search reads it: up to the first one-time sign-in link, when a row filed
 * before the archive left these out still has one. LINK_MARKS are fixed words of this code, never anything typed.
 */
const searchable = (column: string): string => {
  const firstMark = `min(${LINK_MARKS.map((mark) => `ifnull(nullif(instr(lower(${column}), '${mark}'), 0), length(${column}) + 1)`).join(', ')})`
  return `lower(substr(${column}, 1, ${firstMark} - 1))`
}

/** The 422 for a file whose sign-in link could not be taken out. */
export const linkInFile = (): Response => errorResponse('This file holds a personal sign-in link that could not be taken out, so it is not sent.', 422)

export interface ArchiveFilters {
  address: string
  from: string
  q: string
  /** "YYYY-MM-DD", Central time, or ''. */
  start: string
  end: string
  /** True for ?junk=hide: leave out the messages the Worker flagged as likely junk. Nothing else turns it on. */
  hideJunk: boolean
  page: number
}

const DAY = /^\d{4}-\d{2}-\d{2}$/

/** Whether a text is a real calendar day, "2026-12-01": "2026-13-45" and "2026-02-30" are not. */
const isDay = (value: string): boolean => {
  if (!DAY.test(value)) return false
  const at = new Date(`${value}T00:00:00Z`)
  return Number.isFinite(at.getTime()) && at.toISOString().slice(0, 10) === value
}

/** The filters a request names. A day that is not a day is ignored, and a page below 1 is page 1. */
export function filtersOf(url: URL): ArchiveFilters {
  const text = (name: string, max: number) => oneLine(url.searchParams.get(name) ?? '', max)
  const day = (name: string) => {
    const value = (url.searchParams.get(name) ?? '').trim()
    return isDay(value) ? value : ''
  }
  const page = Number(url.searchParams.get('page') ?? 1)
  return {
    address: text('address', 200).toLowerCase(),
    from: text('from', 200).toLowerCase(),
    q: text('q', 200).toLowerCase(),
    start: day('start'),
    end: day('end'),
    hideJunk: url.searchParams.get('junk') === 'hide',
    page: Number.isInteger(page) && page >= 1 && page <= 100000 ? page : 1,
  }
}

/** The names of the filters in use, for the activity log; never what was typed. */
export function filterNames(f: ArchiveFilters): string[] {
  const used: string[] = (['address', 'from', 'q', 'start', 'end'] as const).filter((name) => f[name] !== '')
  if (f.hideJunk) used.push('hide junk')
  return used
}

/** The stored time a Central day starts at, "2026-12-01 06:00:00" in UTC, and the one after it ends at. */
function storedAt(ms: number): string {
  return new Date(ms).toISOString().slice(0, 19).replace('T', ' ')
}

/** The WHERE of the list and its binds, from the filters. Text matches are case-insensitive substrings. */
export function whereOf(f: ArchiveFilters): { where: string; binds: string[] } {
  const clauses: string[] = []
  const binds: string[] = []
  if (f.address) {
    clauses.push(`(lower(envelope_to) LIKE ? ESCAPE '\\' OR lower(coalesce(header_to, '')) LIKE ? ESCAPE '\\' OR lower(coalesce(header_cc, '')) LIKE ? ESCAPE '\\')`)
    binds.push(likeOf(f.address), likeOf(f.address), likeOf(f.address))
  }
  if (f.from) {
    clauses.push(`(lower(envelope_from) LIKE ? ESCAPE '\\' OR lower(coalesce(header_from, '')) LIKE ? ESCAPE '\\')`)
    binds.push(likeOf(f.from), likeOf(f.from))
  }
  if (f.q) {
    // The subject, the 2,000 characters kept for searching (migration 0112) and the snippet: a row filed before that migration has
    // no kept text, and its snippet is the part of its text that can still be searched.
    clauses.push(`(lower(coalesce(subject, '')) LIKE ? ESCAPE '\\' OR ${searchable('search_text')} LIKE ? ESCAPE '\\' OR ${searchable('snippet')} LIKE ? ESCAPE '\\')`)
    binds.push(likeOf(f.q), likeOf(f.q), likeOf(f.q))
  }
  if (f.hideJunk) clauses.push('likely_junk = 0')
  if (f.start) {
    clauses.push('received_at >= ?')
    binds.push(storedAt(lcaTimeToMs(`${f.start} 00:00:00`)))
  }
  if (f.end) {
    // The end day is included: the list stops at the start of the day after it, Central time.
    const next = new Date(Date.parse(`${f.end}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
    clauses.push('received_at < ?')
    binds.push(storedAt(lcaTimeToMs(`${next} 00:00:00`)))
  }
  return { where: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', binds }
}

export const pageCount = (total: number): number => Math.max(1, Math.ceil(total / ARCHIVE_PAGE_SIZE))

/**
 * Writes a read to the Admin activity log: the reader, the action and a detail that names the message by its id or the
 * list by the filters used (never what was typed) and the page. Unlike recordAdminAction, which swallows a failed write so
 * a role change is never undone by it, this one fails closed: it returns false when the row could not be written, and the
 * routes then show nothing, so no read of the archive goes unrecorded.
 */
export async function recordRead(env: Env, reader: MemberRow, action: AdminAction, detail: Record<string, unknown>): Promise<boolean> {
  try {
    await env.DB.prepare(
      `INSERT INTO admin_audit_log (id, actor_id, actor_email, action, target_member_id, target_label, detail)
       VALUES (?, ?, ?, ?, NULL, NULL, ?)`,
    )
      .bind(auditId(), reader.id, reader.email, action, JSON.stringify(detail))
      .run()
    return true
  } catch (err) {
    console.warn(`mail archive: read not recorded (${action}):`, err instanceof Error ? err.name : typeof err)
    return false
  }
}

/** The 503 a route answers with when its read could not be recorded. */
export const notRecorded = (): Response => errorResponse('This read could not be recorded, so nothing was shown. Try again.', 503)

/** The most forwarding addresses an answer lists. */
export const ROUTES_LISTED_MAX = 200

/** Every address that has a route and the people it is passed on to, in order of address. */
export async function readRoutes(db: D1Database): Promise<Array<{ address: string; destinations: string[] }>> {
  const { results } = await db.prepare('SELECT address, destinations FROM mail_archive_routes ORDER BY address LIMIT ?').bind(ROUTES_LISTED_MAX).all<{ address: string; destinations: string }>()
  return (results ?? []).map((r) => ({ address: r.address, destinations: readDestinations(r.destinations) }))
}

/** The longest file name the answer carries, in characters. */
const NAME_MAX = 100

/**
 * A file name that is safe to put in Content-Disposition, from the name a message gave: the last part after any slash, with
 * accents dropped, everything but letters, digits, dots, hyphens, underscores and spaces made an underscore, no leading dots, cut to NAME_MAX
 * with its extension kept when it is short. `fallback` when nothing usable is left.
 */
export function attachmentFilename(name: string, fallback: string): string {
  const last = name.split(/[\\/]/).pop() ?? ''
  const plain = last.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9._ -]/g, '_').replace(/\s+/g, ' ').replace(/^[. _]+/, '').trim()
  if (!plain || /^[._ -]*$/.test(plain)) return fallback
  if (plain.length <= NAME_MAX) return plain
  const dot = plain.lastIndexOf('.')
  const extension = dot > 0 && plain.length - dot <= 10 ? plain.slice(dot) : ''
  return plain.slice(0, NAME_MAX - extension.length) + extension
}
