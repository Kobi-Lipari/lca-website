// functions/api/admin/announcement.ts: site banners, list all (admin) and create.
// With MAIL_TOOLS_ON set the holder of the Media manager seat is let in beside an LCA admin (requirePostReader and
// requirePostWriter in functions/utils/auth.ts), and a creation writes an Admin activity row, and a second one when the
// banner is created turned on (functions/utils/admin/postAudit.ts); unset, both answer as before.
import type { Env } from '../../types'
import { isResponse, requirePostReader, requirePostWriter } from '../../utils/auth'
import { bannerLabel, recordPostAction } from '../../utils/admin/postAudit'
import { MAIL_TOOLS_ON } from '../../utils/mail/switches'
import { isSafeLink } from '../../utils/posts'
import { errorResponse, handleOptions, jsonResponse, parseJsonBody } from '../../utils/response'
import { lcaTimeToMs } from '../../utils/time'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

const TONES = ['gold', 'navy', 'urgent', 'info'] as const
const SIZES = ['default', 'compact'] as const

export interface AnnouncementBody {
  enabled?: boolean
  message?: string
  linkUrl?: string | null
  linkLabel?: string | null
  tone?: string
  size?: string
  sortOrder?: number
  startsAt?: string | null
  endsAt?: string | null
}

/** The refusal of a banner link that is not a page on this site or an http, https or mailto address, in a post's words. */
export const BANNER_LINK_REFUSAL = 'The link must be a page on this site, starting with a single /, or start with http://, https:// or mailto:'

/** A start or end as an admin may send it: a date and a time, with a space or a "T", seconds optional. */
const BANNER_TIME = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/

/**
 * A banner's start or end in the shape it is stored in, "2026-10-15 14:00:00",
 * which is Louisiana wall-clock time (utils/time). Empty or absent gives null;
 * a value that is not a real date and time gives false.
 */
export function bannerTime(value: unknown): string | null | false {
  if (value === undefined || value === null || value === '') return null
  if (typeof value !== 'string') return false
  const m = BANNER_TIME.exec(value)
  if (!m) return false
  const [y, mo, d, h, mi, s] = m.slice(1).map((n) => Number(n ?? 0))
  // Date.UTC rolls "2026-02-30" or "25:00" over into the next day; refuse those.
  const t = new Date(Date.UTC(y, mo - 1, d, h, mi, s))
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d
    || t.getUTCHours() !== h || t.getUTCMinutes() !== mi || t.getUTCSeconds() !== s) return false
  const stored = `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}:${m[6] ?? '00'}`
  return Number.isFinite(lcaTimeToMs(stored)) ? stored : false
}

/** True when both are set and the start is after the end, read as Louisiana time. */
export function startsAfterEnds(startsAt: string | null, endsAt: string | null): boolean {
  return !!startsAt && !!endsAt && lcaTimeToMs(startsAt) > lcaTimeToMs(endsAt)
}

export const BANNER_START_REFUSAL = 'Enter the start as a date and time.'
export const BANNER_END_REFUSAL = 'Enter the end as a date and time.'
export const BANNER_ORDER_REFUSAL = 'The start must come before the end'

/**
 * Shared validation for create and update.
 *
 * tone and size are also constrained by CHECK in the schema, so a bad value
 * would be rejected either way — but as a 500 from D1 rather than something
 * an admin can read. Returns a message, or null when the body is fine.
 */
export function validateAnnouncement(body: AnnouncementBody): string | null {
  if (body.tone !== undefined && !TONES.includes(body.tone as typeof TONES[number])) {
    return `tone must be one of: ${TONES.join(', ')}`
  }
  if (body.size !== undefined && !SIZES.includes(body.size as typeof SIZES[number])) {
    return `size must be one of: ${SIZES.join(', ')}`
  }
  // A banner with neither renders as an empty coloured bar.
  if (body.message !== undefined && body.linkLabel !== undefined) {
    if (!body.message.trim() && !body.linkLabel?.trim()) {
      return 'A banner needs a message or a link label'
    }
  }
  const startsAt = bannerTime(body.startsAt)
  if (startsAt === false) return BANNER_START_REFUSAL
  const endsAt = bannerTime(body.endsAt)
  if (endsAt === false) return BANNER_END_REFUSAL
  if (startsAfterEnds(startsAt, endsAt)) return BANNER_ORDER_REFUSAL
  // While the mail tools are on, a banner's link is held to what a post's button may hold (isSafeLink, decision 61),
  // since the Media manager seat, asked for no second factor, writes banners then. Read at each call.
  if (MAIL_TOOLS_ON && typeof body.linkUrl === 'string' && body.linkUrl.trim() && !isSafeLink(body.linkUrl.trim())) {
    return BANNER_LINK_REFUSAL
  }
  return null
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authed = await requirePostReader(context.request, context.env)
  if (isResponse(authed)) return authed

  // Every banner, including disabled and expired ones — this is the
  // management view, not the public one.
  const { results } = await context.env.DB.prepare(
    `SELECT id, enabled, message, link_url, link_label, tone, size,
            sort_order, starts_at, ends_at, updated_at
       FROM site_announcements
      ORDER BY sort_order ASC, updated_at DESC`,
  ).all()

  return jsonResponse({ announcements: results ?? [] })
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const authed = await requirePostWriter(context.request, context.env)
  if (isResponse(authed)) return authed

  const body = await parseJsonBody<AnnouncementBody>(context.request)
  if (!body) return errorResponse('Invalid JSON body', 400)

  if (!body.message?.trim() && !body.linkLabel?.trim()) {
    return errorResponse('A banner needs a message or a link label', 400)
  }
  const problem = validateAnnouncement(body)
  if (problem) return errorResponse(problem, 400)

  const id = `ann-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

  await context.env.DB.prepare(
    `INSERT INTO site_announcements
       (id, enabled, message, link_url, link_label, tone, size, sort_order,
        starts_at, ends_at, updated_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(
    id,
    body.enabled === false ? 0 : 1,
    body.message ?? '',
    body.linkUrl || null,
    body.linkLabel || null,
    body.tone ?? 'gold',
    body.size ?? 'default',
    body.sortOrder ?? 0,
    // Stored with a space and seconds, whichever form was sent; validated above.
    bannerTime(body.startsAt) || null,
    bannerTime(body.endsAt) || null,
    authed.member.id,
  ).run()

  const announcement = await context.env.DB.prepare(
    'SELECT * FROM site_announcements WHERE id = ?',
  ).bind(id).first<{ message: string; link_label: string | null; enabled: number }>()

  if (announcement) {
    await recordPostAction(context.env.DB, authed.member, 'banner_create', bannerLabel(announcement), { bannerId: id })
    if (announcement.enabled === 1) {
      await recordPostAction(context.env.DB, authed.member, 'banner_publish', bannerLabel(announcement), { bannerId: id })
    }
  }
  return jsonResponse({ announcement }, 201)
}
