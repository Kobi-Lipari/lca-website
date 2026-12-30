// functions/api/admin/mail-archive/routes.ts
//
// PUT    /api/admin/mail-archive/routes  { address, destinations }  save one forwarding address, adding it or replacing it
// DELETE /api/admin/mail-archive/routes  { address }                take one forwarding address away
//
// The "Forwarding addresses" section of Admin's Mail archive page (mailArchive): the rows of mail_archive_routes, which the
// lca-mail-archive Worker reads for each message to know which people an LCA address is passed on to (the shared inbox always
// gets a copy, and an address with no row goes there alone). An LCA admin or the President seat's holder, each with the second
// sign-in step (requireMailArchiveEditor); the Secretary-Treasurer may read the rows (GET /api/admin/mail-archive) but not change them.
// Both answer 404 while MAIL_ARCHIVE_ON is unset, before anything else.
//
// A save is refused with 400 for an address that is not a plain name at @louisianachess.org, no people or more than 5, a person
// whose address is not an email address, is written twice, or is at an LCA address (mail passed on to it would come straight back
// to the archive), and with 409 for a sixth hundred address. A remove of an address with no row answers 404. Each change is
// written in one batch with its Admin activity row ('mail_archive_route_set' or 'mail_archive_route_removed': the address's name,
// whether it was added or changed and how many people; never a person's email address), so a change is never kept without its
// row and a row is never written for a change that failed. The answer is the whole list.
import { ROUTES_MAX, routeAddressOf, routeNameOf } from '../../../../domain/mail/archive'
import { mailArchiveRouteRemoveRequestSchema, mailArchiveRouteSaveRequestSchema } from '../../../../domain/contracts/mailArchive'
import type { Env } from '../../../types'
import { auditId } from '../../../utils/admin/auditId'
import { isResponse, requireMailArchiveEditor } from '../../../utils/auth'
import { readRoutes, switchedOff } from '../../../utils/mail/archiveReads'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../../utils/response'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

const NO_STORE = { 'Cache-Control': 'no-store' }
const NOT_KEPT = 'The change could not be saved. Try again.'

export const onRequestPut: PagesFunction<Env> = async (context) => {
  const off = switchedOff()
  if (off) return off
  const authed = await requireMailArchiveEditor(context.request, context.env)
  if (isResponse(authed)) return authed
  const body = await parseBody(context.request, mailArchiveRouteSaveRequestSchema)
  if (body instanceof Response) return body

  const db = context.env.DB
  const address = routeAddressOf(body.address)
  if (!address) return errorResponse('That is not an LCA address.', 400)
  const people = body.destinations.map((p) => p.trim().toLowerCase())

  const existing = await db.prepare('SELECT address FROM mail_archive_routes WHERE address = ?').bind(address).first()
  if (!existing) {
    const counted = await db.prepare('SELECT COUNT(*) AS n FROM mail_archive_routes').first<{ n: number }>()
    if ((counted?.n ?? 0) >= ROUTES_MAX) return errorResponse(`There are already ${ROUTES_MAX} forwarding addresses. Remove one first.`, 409)
  }

  try {
    await db.batch([
      db
        .prepare(
          `INSERT INTO mail_archive_routes (address, destinations, updated_at) VALUES (?, ?, datetime('now'))
           ON CONFLICT(address) DO UPDATE SET destinations = excluded.destinations, updated_at = excluded.updated_at`,
        )
        .bind(address, JSON.stringify(people)),
      db
        .prepare(`INSERT INTO admin_audit_log (id, actor_id, actor_email, action, target_member_id, target_label, detail) VALUES (?, ?, ?, 'mail_archive_route_set', NULL, NULL, ?)`)
        .bind(auditId(), authed.member.id, authed.member.email, JSON.stringify({ name: routeNameOf(address), was: existing ? 'changed' : 'added', people: people.length })),
    ])
  } catch (err) {
    console.warn('mail archive: forwarding address not saved:', err instanceof Error ? err.name : typeof err)
    return errorResponse(NOT_KEPT, 503)
  }
  return jsonResponse({ routes: await readRoutes(db) }, 200, NO_STORE)
}

export const onRequestDelete: PagesFunction<Env> = async (context) => {
  const off = switchedOff()
  if (off) return off
  const authed = await requireMailArchiveEditor(context.request, context.env)
  if (isResponse(authed)) return authed
  const body = await parseBody(context.request, mailArchiveRouteRemoveRequestSchema)
  if (body instanceof Response) return body

  const db = context.env.DB
  const address = routeAddressOf(body.address)
  if (!address) return errorResponse('That is not an LCA address.', 400)
  const existing = await db.prepare('SELECT address FROM mail_archive_routes WHERE address = ?').bind(address).first()
  if (!existing) return errorResponse('That address has no forwarding row.', 404)

  try {
    await db.batch([
      db.prepare('DELETE FROM mail_archive_routes WHERE address = ?').bind(address),
      db
        .prepare(`INSERT INTO admin_audit_log (id, actor_id, actor_email, action, target_member_id, target_label, detail) VALUES (?, ?, ?, 'mail_archive_route_removed', NULL, NULL, ?)`)
        .bind(auditId(), authed.member.id, authed.member.email, JSON.stringify({ name: routeNameOf(address) })),
    ])
  } catch (err) {
    console.warn('mail archive: forwarding address not removed:', err instanceof Error ? err.name : typeof err)
    return errorResponse(NOT_KEPT, 503)
  }
  return jsonResponse({ routes: await readRoutes(db) }, 200, NO_STORE)
}
