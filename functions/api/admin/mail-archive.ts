// functions/api/admin/mail-archive.ts
//
// GET /api/admin/mail-archive?address=&from=&q=&start=&end=&junk=hide&page=
//   one page of the mail archive, newest first, 25 to a page: the messages that reached an @louisianachess.org address and
//   were kept by the lca-mail-archive Worker (workers/mail-archive), with the number the filters match, the addresses mail
//   has arrived at, and where each address is passed on to.
//
// Admin's Mail archive page (mailArchive). An LCA admin, the President seat's holder or the Secretary-Treasurer seat's holder,
// the seats with the second sign-in step only while the authenticator switch is on (requireMailArchiveReader). Answers 404 while MAIL_ARCHIVE_ON is unset, before anything else.
// Read only: nothing here changes a message (the forwarding addresses are changed by ./mail-archive/routes.ts). Each page read is written to the Admin activity log first, naming the filters
// used and the page, never what was typed; if that row cannot be written nothing is shown.
//
// The filters: `address` (the address it arrived at, or one in To or Cc), `from` (the sender's address or name), `q` (words in
// the subject or the first 2,000 characters of the text, and for a message filed before migration 0112 its snippet), `start` and
// `end` (days, "2026-12-01", Central time, both included), and `junk=hide` (leave out what the Worker flagged as likely junk; any
// other value, and no value, leaves everything in). Text matches are case-insensitive substrings. A page past the last is the last.
import { ARCHIVE_PAGE_SIZE } from '../../../domain/mail/archive'
import type { Env } from '../../types'
import { isResponse, requireMailArchiveReader } from '../../utils/auth'
import { ARCHIVE_COLUMNS, filterNames, filtersOf, itemOf, notRecorded, pageCount, readRoutes, recordRead, switchedOff, whereOf, type ArchiveRow } from '../../utils/mail/archiveReads'
import { holdsPresidentSeat } from '../../utils/admin/presidentSeat'
import { handleOptions, jsonResponse } from '../../utils/response'

/** The most addresses and routes an answer carries. */
const LISTED_MAX = 200

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const off = switchedOff()
  if (off) return off
  const authed = await requireMailArchiveReader(context.request, context.env)
  if (isResponse(authed)) return authed

  const db = context.env.DB
  const filters = filtersOf(new URL(context.request.url))
  const { where, binds } = whereOf(filters)

  const counted = await db.prepare(`SELECT COUNT(*) AS n FROM mail_archive ${where}`).bind(...binds).first<{ n: number }>()
  const total = counted?.n ?? 0
  const pages = pageCount(total)
  const page = Math.min(filters.page, pages)

  const [{ results: rows }, { results: addresses }, routes, canEdit] = await Promise.all([
    db
      .prepare(`SELECT ${ARCHIVE_COLUMNS} FROM mail_archive ${where} ORDER BY received_at DESC, id DESC LIMIT ? OFFSET ?`)
      .bind(...binds, ARCHIVE_PAGE_SIZE, (page - 1) * ARCHIVE_PAGE_SIZE)
      .all<ArchiveRow>(),
    db.prepare(`SELECT DISTINCT envelope_to AS address FROM mail_archive WHERE envelope_to <> '' ORDER BY envelope_to LIMIT ?`).bind(LISTED_MAX).all<{ address: string }>(),
    readRoutes(db),
    // An LCA admin and the President seat's holder may change the forwarding addresses; the Secretary-Treasurer may only read them.
    Promise.resolve(authed.member.role === 'lca_admin' || holdsPresidentSeat(db, authed.member.id)),
  ])

  if (!(await recordRead(context.env, authed.member, 'mail_archive_list', { page, filters: filterNames(filters), count: (rows ?? []).length }))) return notRecorded()

  return jsonResponse(
    {
      page,
      pageSize: ARCHIVE_PAGE_SIZE,
      total,
      pages,
      messages: (rows ?? []).map(itemOf),
      addresses: (addresses ?? []).map((r) => r.address),
      routes,
      canEdit,
    },
    200,
    { 'Cache-Control': 'no-store' },
  )
}
