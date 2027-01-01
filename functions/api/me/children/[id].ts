// functions/api/me/children/[id].ts: read, edit or remove one of your children.
//
// GET (decision 104) is the one read a child's page makes: the child's
// details and the child's own entries, for the parent alone. It answers 404
// while FAMILY_VIEW_ON is unset, before it reads anything, signed in or not.
// With it set, one rule, `id = ? AND guardian_id = <caller>`, gives the one
// 404 to every other case: another parent's child, an unknown id, an adult
// member's id, the caller's own id, a child caller and a guest. Nothing here
// learns who is being viewed from a header, a cookie or stored state: the
// address names the child, and the caller is the signed-in member. Every
// answer of the GET carries Cache-Control: no-store. Its contract is
// childPageResponseSchema in domain/contracts/me.ts.
import type { Env } from '../../../types'
import type { ChildPageEntry, ChildPageResponse } from '../../../../domain/contracts/me'
import type { NameCheck } from '../../../../domain/members/nameParts'
import { withCancelTimes } from '../../../utils/events/cancelColumn'
import { isResponse, requireAuthedMember } from '../../../utils/auth'
import { listChildren } from '../../../utils/family'
import { dropLostPlayerFollows } from '../../../utils/live/alertsDb'
import { nameToWrite, readName, withNameParts } from '../../../utils/admin/members'
import { isValidUscfId, refreshUscfBriefly } from '../../../utils/uscf'
import { errorResponse, handleOptions, jsonResponse, parseJsonBody } from '../../../utils/response'
import { isMissingTableOrColumn } from '../../../utils/clubs/migrationLag'
import { FAMILY_VIEW_ON } from '../../../utils/familyView'
import { tooManyIdSaves } from '../../../utils/busy'
import { removeScansOf } from '../../../utils/scan/remove'

/** The one log line for the club references of migration 0066 a child profile's delete could not clear; it names no one. */
export const CHILD_CLUB_REFERENCES_UNCLEARED_LOG = 'child profile delete: the club tables of migration 0066 could not be read; the delete goes on without them'

/** The one log line for the club photos of migration 0077 a child profile's delete could not clear; it names no one. */
export const CHILD_PHOTOS_UNCLEARED_LOG = 'child profile delete: the club photos of migration 0077 could not be read; the delete goes on without them'

interface EditChildBody {
  /** The child's name as one line, which the server splits; or firstName and lastName, which win when sent. */
  fullName?: string
  firstName?: string
  lastName?: string
  uscfId?: string | null
}

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

async function ownChild(db: D1Database, childId: string, guardianId: string) {
  return db
    .prepare('SELECT id, full_name, uscf_id FROM members WHERE id = ? AND guardian_id = ?')
    .bind(childId, guardianId)
    .first<{ id: string; full_name: string; uscf_id: string | null }>()
}

/** A child's name in two parts as stored, or none while migration 0087's columns are not there yet. */
async function childParts(db: D1Database, childId: string): Promise<{ first_name: string | null; last_name: string | null; name_check: NameCheck | null }> {
  const none = { first_name: null, last_name: null, name_check: null }
  return withNameParts(
    async () => (await db.prepare('SELECT first_name, last_name, name_check FROM members WHERE id = ?').bind(childId)
      .first<{ first_name: string | null; last_name: string | null; name_check: NameCheck | null }>()) ?? none,
    async () => none,
  )
}

/** The answer as it is, with no-store set on it. */
function noStore(response: Response): Response {
  response.headers.set('Cache-Control', 'no-store')
  return response
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  // Read here, at each call: off is 404 for everyone, with no read at all.
  if (!FAMILY_VIEW_ON) return noStore(errorResponse('Not found', 404))

  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return noStore(authed)

  const childId = context.params.id as string
  // The whole row, picked below: a database the name columns of migration 0087 have not reached answers it the same.
  const row = await context.env.DB.prepare('SELECT * FROM members WHERE id = ? AND guardian_id = ?')
    .bind(childId, authed.member.id)
    .first<Record<string, unknown>>()
  if (!row) return noStore(errorResponse('Not found', 404))
  const text = (key: string) => (typeof row[key] === 'string' ? (row[key] as string) : null)
  const child: ChildPageResponse['child'] = {
    id: String(row.id),
    full_name: String(row.full_name),
    uscf_id: text('uscf_id'),
    uscf_rating: typeof row.uscf_rating === 'number' ? row.uscf_rating : null,
    uscf_expiration: text('uscf_expiration'),
    membership_status: String(row.membership_status),
    membership_expiry: text('membership_expiry'),
    membership_type: text('membership_type'),
    first_name: text('first_name'),
    last_name: text('last_name'),
  }

  // Named columns only: no email, no guardian, nobody else's entry.
  const { results } = await context.env.DB.prepare(
    `SELECT r.id, r.tournament_id, r.section, r.payment_status, r.withdrawn_at, r.waitlisted_at, r.registered_at,
            t.name AS tournament_name, t.date AS tournament_date, t.end_date AS tournament_end_date,
            t.location AS tournament_location,
            t.status AS tournament_status,
            (SELECT pay.amount FROM payments pay WHERE pay.reference_id = r.id AND pay.type = 'tournament'
              ORDER BY pay.created_at DESC, pay.rowid DESC LIMIT 1) AS payment_amount
       FROM registrations r
       JOIN tournaments t ON t.id = r.tournament_id
      WHERE r.member_id = ?
      ORDER BY t.date DESC, r.registered_at DESC`,
  )
    .bind(child.id)
    .all<ChildPageEntry>()

  const answer: ChildPageResponse = {
    child: {
      id: child.id,
      full_name: child.full_name,
      uscf_id: child.uscf_id,
      uscf_rating: child.uscf_rating,
      uscf_expiration: child.uscf_expiration,
      membership_status: child.membership_status,
      membership_expiry: child.membership_expiry,
      membership_type: child.membership_type,
      first_name: child.first_name,
      last_name: child.last_name,
    },
    // The amount stays only on an unpaid entry with something due: what Pay now will charge.
    registrations: await withCancelTimes(context.env.DB, (results ?? []).map(({ payment_amount, ...entry }) =>
      entry.payment_status === 'pending' && payment_amount ? { ...entry, payment_amount } : entry)),
  }
  return jsonResponse(answer, 200, { 'Cache-Control': 'no-store' })
}

export const onRequestPatch: PagesFunction<Env> = async (context) => {
  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed

  const childId = context.params.id as string
  const child = await ownChild(context.env.DB, childId, authed.member.id)
  if (!child) return errorResponse('Not found', 404)

  const body = await parseJsonBody<EditChildBody>(context.request)
  if (!body) return errorResponse('Invalid JSON body', 400)

  // A name not sent, or the same line again, keeps the child's own, parts and all.
  const read = readName(body)
  if (read && 'error' in read) return errorResponse(read.error, 400)
  const own = { ...child, ...(await childParts(context.env.DB, childId)) }
  const name = read
    ? nameToWrite(own, read.name)
    : { fullName: own.full_name, firstName: own.first_name, lastName: own.last_name, nameCheck: own.name_check }

  let uscfId = child.uscf_id
  if (body.uscfId !== undefined) {
    uscfId = body.uscfId?.trim() || null
    if (uscfId && !isValidUscfId(uscfId)) return errorResponse('A US Chess ID is 8 digits', 400)
    if (uscfId && uscfId !== child.uscf_id) {
      const busy = await tooManyIdSaves(context.env, context.request, authed.member.id)
      if (busy) return busy
      const taken = await context.env.DB.prepare(
        `SELECT 1 FROM members WHERE uscf_id = ? AND id != ? AND role != 'guest'`,
      ).bind(uscfId, childId).first()
      if (taken) return errorResponse('That US Chess ID already belongs to another LCA account', 409)
    }
  }

  const db = context.env.DB
  await withNameParts(
    () => db.prepare('UPDATE members SET full_name = ?, first_name = ?, last_name = ?, name_check = ?, uscf_id = ? WHERE id = ?')
      .bind(name.fullName, name.firstName, name.lastName, name.nameCheck, uscfId, childId)
      .run(),
    () => db.prepare('UPDATE members SET full_name = ?, uscf_id = ? WHERE id = ?').bind(name.fullName, uscfId, childId).run(),
  )
  if (uscfId !== child.uscf_id) await dropLostPlayerFollows(db, [child.uscf_id])
  if (uscfId && uscfId !== child.uscf_id) await refreshUscfBriefly(context, childId, uscfId)

  return jsonResponse({ children: await listChildren(context.env.DB, authed.member.id) })
}

export const onRequestDelete: PagesFunction<Env> = async (context) => {
  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed

  const childId = context.params.id as string
  const child = await ownChild(context.env.DB, childId, authed.member.id)
  if (!child) return errorResponse('Not found', 404)

  // A child who has played keeps their record: games, standings and rating
  // reports point at this row. Only a profile that was never used can go.
  const used = await context.env.DB.prepare(
    `SELECT 1 FROM registrations WHERE member_id = ?
     UNION ALL SELECT 1 FROM payments WHERE member_id = ? LIMIT 1`,
  ).bind(childId, childId).first()
  if (used) {
    return errorResponse(
      `${child.full_name} has tournament or payment history, so their profile can't be removed. Contact us if you need it changed.`,
      409,
    )
  }

  // Migration 0066's references to a member, none with a delete action, are
  // cleared in one batch with the profile, as the admin's member delete
  // clears them (functions/api/admin/members/[id].ts): a club's last save
  // and last check keep their dates and lose the name, a report or a rep
  // request decided keeps its outcome, and the profile's own rep requests
  // go. A child's profile is not a club's keeper, so the club columns are
  // empty in practice. It can still be listed among the people who run a
  // club (club_officers, which has no delete action either), by an admin
  // or a club's rep who chose it from the club's roster, so those rows go
  // too; the new search for the people who run a club offers no child
  // profile. Before 0066 has run the profile is deleted with its club
  // officer rows alone, with one log line. An activity log line about the
  // child (an LCA admin renamed the profile, say) keeps its words in
  // target_label and loses the link, as the admin's member delete does, in
  // either batch.
  //
  // Migration 0077's one reference to a member, club_photos.added_by (WS09
  // step 36), is cleared the same way, as the admin's member delete clears
  // it: a child's profile adds no photo today, but a role can change later,
  // so a photo it added would stay on its club's page and lose the name. A
  // read that changes nothing asks first whether the table is there; before
  // 0077 has run it is not, the clear is left out of both batches and the
  // delete goes on with one log line of its own.
  // The scanner's rows and photos of this child go first (removeScansOf): scanned games and their kept photos, which
  // nothing else removes and which would otherwise stop the delete below.
  await removeScansOf(context.env, childId)

  let photosClear: D1PreparedStatement[] = []
  try {
    await context.env.DB.prepare('SELECT added_by FROM club_photos LIMIT 0').all()
    photosClear = [context.env.DB.prepare('UPDATE club_photos SET added_by = NULL WHERE added_by = ?').bind(childId)]
  } catch (err) {
    if (!isMissingTableOrColumn(err)) throw err
    console.warn(CHILD_PHOTOS_UNCLEARED_LOG)
  }
  try {
    await context.env.DB.batch([
      context.env.DB.prepare('UPDATE clubs SET told_by = NULL WHERE told_by = ?').bind(childId),
      context.env.DB.prepare('UPDATE clubs SET confirmed_by = NULL WHERE confirmed_by = ?').bind(childId),
      context.env.DB.prepare('UPDATE club_reports SET resolved_by = NULL WHERE resolved_by = ?').bind(childId),
      context.env.DB.prepare('UPDATE club_rep_requests SET decided_by = NULL WHERE decided_by = ?').bind(childId),
      context.env.DB.prepare('DELETE FROM club_rep_requests WHERE member_id = ?').bind(childId),
      context.env.DB.prepare('DELETE FROM club_officers WHERE member_id = ?').bind(childId),
      ...photosClear,
      context.env.DB.prepare('UPDATE admin_audit_log SET target_member_id = NULL WHERE target_member_id = ? AND EXISTS (SELECT 1 FROM members WHERE id = ? AND guardian_id = ?)').bind(childId, childId, authed.member.id),
      context.env.DB.prepare('DELETE FROM members WHERE id = ? AND guardian_id = ?').bind(childId, authed.member.id),
    ])
  } catch (err) {
    if (!isMissingTableOrColumn(err)) throw err
    console.warn(CHILD_CLUB_REFERENCES_UNCLEARED_LOG)
    await context.env.DB.batch([
      context.env.DB.prepare('DELETE FROM club_officers WHERE member_id = ?').bind(childId),
      ...photosClear,
      context.env.DB.prepare('UPDATE admin_audit_log SET target_member_id = NULL WHERE target_member_id = ? AND EXISTS (SELECT 1 FROM members WHERE id = ? AND guardian_id = ?)').bind(childId, childId, authed.member.id),
      context.env.DB.prepare('DELETE FROM members WHERE id = ? AND guardian_id = ?').bind(childId, authed.member.id),
    ])
  }
  await dropLostPlayerFollows(context.env.DB, [child.uscf_id])

  return jsonResponse({ children: await listChildren(context.env.DB, authed.member.id) })
}
