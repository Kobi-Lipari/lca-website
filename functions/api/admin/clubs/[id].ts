// functions/api/admin/clubs/[id].ts
// The single write path for club edits: this is what the admin UI calls.
// Merged from the two previous copies: full field set (color, imageUrl,
// region) from one, hex-color validation from the other.
//
// With CLUB_KEEPERS_ON set (functions/utils/clubs/pages.ts) the GET also
// answers the listing's fifteen new columns and its places, and the PATCH
// takes the new fields, an admin's new page address and, from the club
// editor, the club's places, saved in one batch with the keepers' stamps
// (functions/utils/clubs/save.ts), so one press of the editor is one save
// and one notice. With it unset both answer and write exactly what they did
// before, and a body carrying a new field or places is refused 403. With it
// set the GET also finds a club by its page address (WS09 step 9), under the
// same check as by its id; the PATCH takes the id alone. With
// REGION_EVENTS_ON set (WS09 step 19) the GET gives every person it admits
// the club's events with the approval wait's columns, and `eventRights`,
// what the person may do with them; with it unset the answer is as before.
// With CLUB_PAGES_ON set (WS09 step 37) a player is no longer tied to a
// club: the GET answers no roster and reads none, and still tells a person
// admitted by a regional seat alone that the roster is kept back, as the
// pages read that for the club's events. The people who run the club stay
// (decision 19): the GET answers them as `officers`, without anyone's email,
// to everyone it admits. The DELETE clears the club's officer rows whatever
// the constant says, and (WS09 step 36) the club's photos, their rows and
// their pictures in the bucket, whatever any switch says.
import type { Env, MemberRow } from '../../../types'
import { isResponse, requireClubRep, requireAdmin, requireClubView } from '../../../utils/auth'
import {
  errorResponse,
  handleOptions,
  jsonResponse,
  parseBody,
} from '../../../utils/response'
import { recordAdminAction } from '../../../utils/admin/audit'
import { admittedByRegionAlone, listClubPeople, listClubReps, officersWithoutEmail } from '../../../utils/clubs/memberView'
import { ADMIN_CLUB_COLUMNS } from '../../../utils/clubs/adminAnswer'
import { isMissingTableOrColumn } from '../../../utils/clubs/migrationLag'
import { CLUB_KEEPERS_ON } from '../../../utils/clubs/pages'
import { REGION_EVENTS_ON } from '../../../utils/clubs/pages'
import { CLUB_PAGES_ON } from '../../../utils/clubs/pages'
import { clubEventRights } from '../../../utils/clubs/eventRights'
import {
  KEEPER_FLAG_FIELDS,
  KEEPER_TEXT_FIELDS,
  carriesKeeperFields,
  readKeeperColumns,
  readPlaces,
  saveListing,
  slugLeadsElsewhere,
  storedText,
  type SavedChange,
} from '../../../utils/clubs/save'
import { sendClubSaveNotice } from '../../../utils/clubs/emails'
import { openSuggestionsOf } from '../../../utils/clubs/suggestions'
import { repRequestsFor } from '../../../utils/clubs/repRequests'
import { newClubProblem } from '../clubs'
import { canManageClub, isRegionalRepFor } from '../../../utils/admin/permissions'
import { isReservedSlug } from '../../../../domain/clubs/slug'
import {
  todaysClubSaveRequestSchema,
  updateClubRequestSchemaFor,
  type UpdateClubRequest,
} from '../../../../domain/contracts/clubs'
import { EMAIL_ADDRESS } from '../../../../domain/format/emailAddress'
import { listedRow } from '../../../../domain/events/cancelled'

/** The one log line for a club's rows in migration 0066's tables that the delete could not clear; it names no club. */
export const CLUB_ROWS_UNCLEARED_LOG = 'club delete: the club tables of migration 0066 could not be read; the delete goes on without them'

/** The one log line for a club's photos, migration 0077's table, that the delete could not read; it names no club. */
export const CLUB_PHOTOS_UNCLEARED_LOG = 'club delete: the club photos of migration 0077 could not be read; the delete goes on without them'

/** The one log line for a deleted club's pictures the bucket did not take out; it names no club and no key. */
export const CLUB_PHOTO_FILES_LEFT_LOG = 'club delete: the club photos could not all be taken out of the bucket; the club is deleted'

/** The 403 a body carrying any of the new listing's fields gets while CLUB_KEEPERS_ON is unset. */
export const KEEPER_FIELDS_CLOSED = 'The new club page fields cannot be saved yet.'

/** The 403 a club's rep or a region's representative gets for a new page address. */
export const SLUG_KEPT_FOR_ADMINS = 'Only LCA admins can change a club\'s page address'

/** The 400 for an address the club pages keep for their own use. */
export const SLUG_RESERVED = 'That page address is kept for the club pages\' own use'

/** The 409 for an address that leads, or once led, to another club. */
export const SLUG_ELSEWHERE = 'That page address leads to another club, so it cannot be used'

/** The 409 for a save whose batch failed on a unique key, as when another save took the address first. */
export const SAVE_CLASHED = 'The page address clashed with one already kept, so nothing was saved.'

/** The 409 for a keeper's save from a form opened before the club was saved again, by another keeper or in another tab. */
export const SAVED_SINCE = 'This club\'s page was saved after you opened it. Copy what you want to keep, then reload the page to see the latest version'

/**
 * Today's columns a keeper's body can carry, with the body's key, and
 * whether only an LCA admin writes it. On the keepers' path a column is
 * written only when the body carries it, never from the row read before the
 * save, so a change someone made in between is never put back.
 */
const TODAYS_CARRIED: ReadonlyArray<readonly [keyof UpdateClubRequest, string, boolean]> = [
  ['name', 'name', true],
  ['city', 'city', false],
  ['location', 'location', false],
  ['description', 'description', false],
  ['meetingSchedule', 'meeting_schedule', false],
  ['contactEmail', 'contact_email', false],
  ['color', 'color', false],
  ['imageUrl', 'image_url', true],
  ['region', 'region', true],
  ['mapLocation', 'latitude', false],
  ['mapLocation', 'longitude', false],
]

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

/**
 * The club a GET names, while CLUB_KEEPERS_ON is set: the club whose id the
 * value is, else the club whose page address it is now, so that Your club's
 * page can ask by the address it shows. An id is read first, and an old
 * address is not followed. A value that names no club comes back as it
 * came, so the check below answers it exactly as it answers any unknown id:
 * not found for an LCA admin or an observer, 403 for everyone else, and no
 * person learns from the answer whether an address is in use. It reads the
 * slug column of migration 0066, which the constant needs in any case.
 */
async function clubNamedBy(db: D1Database, value: string): Promise<string> {
  const byId = await db.prepare('SELECT id FROM clubs WHERE id = ?').bind(value).first<{ id: string }>()
  if (byId) return byId.id
  const bySlug = await db.prepare('SELECT id FROM clubs WHERE slug = ?').bind(value).first<{ id: string }>()
  return bySlug?.id ?? value
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  // With CLUB_KEEPERS_ON unset the value is the club's id alone, as before.
  const clubId = CLUB_KEEPERS_ON
    ? await clubNamedBy(context.env.DB, context.params.id as string)
    : context.params.id as string
  const authResult = await requireClubView(context.request, context.env, clubId)
  if (isResponse(authResult)) return authResult

  // Today's 13 columns by name, so the answer is what it was before 0066.
  const club = await context.env.DB.prepare(`SELECT ${ADMIN_CLUB_COLUMNS} FROM clubs WHERE id = ?`)
    .bind(clubId)
    .first()

  if (!club) return errorResponse('Club not found', 404)

  // A person admitted by a regional seat alone gets the club, its officers
  // without their emails and an empty roster (functions/utils/clubs/memberView.ts).
  const regionAlone = admittedByRegionAlone(authResult.member, clubId)
  // While CLUB_PAGES_ON is set the roster is not read or answered, and the
  // people who run the club are read without any email (decision 19).
  const pagesOn = CLUB_PAGES_ON

  const people = pagesOn ? await listClubPeople(context.env.DB, clubId) : null
  const reps = pagesOn ? await listClubReps(context.env.DB, clubId) : []
  const officers = pagesOn ? { results: [] } : await context.env.DB.prepare(
    `SELECT co.id, co.member_id, co.role, m.full_name, m.email
     FROM club_officers co
     JOIN members m ON co.member_id = m.id
     WHERE co.club_id = ? ORDER BY co.created_at`,
  ).bind(clubId).all()

  const roster = regionAlone || pagesOn
    ? { results: [] }
    : await context.env.DB.prepare(
      `SELECT m.id, m.full_name, m.email, m.uscf_id, m.uscf_rating, m.membership_status
       FROM members m WHERE m.club_id = ? AND m.role != 'guest' ORDER BY m.full_name`,
    ).bind(clubId).all()

  // Unlike the public club endpoint, this includes hidden drafts for an LCA
  // admin, an observer and the club's own rep, the people who manage those
  // drafts. A person admitted by a regional seat alone gets the visible
  // events only, as GET /api/tournaments/[id] answers them a draft with 404
  // unless they direct it. While REGION_EVENTS_ON is set that person runs
  // every club event in their region (canManageTournament), so they get the
  // club's events as its own rep does, and every row carries the three
  // columns of the approval wait (WS09 step 19); the roster rule above stays
  // as it is.
  const regionEvents = REGION_EVENTS_ON
  const read = regionEvents
    ? { results: await readWaitingEvents(context.env.DB, clubId) }
    : await context.env.DB.prepare(regionAlone
      ? `SELECT id, name, date, end_date, status, is_visible, registration_status, "cancelled_at" AS cancelled_at
     FROM tournaments WHERE club_id = ? AND is_visible = 1 ORDER BY date DESC`
      : `SELECT id, name, date, end_date, status, is_visible, registration_status, "cancelled_at" AS cancelled_at
     FROM tournaments WHERE club_id = ? ORDER BY date DESC`,
    ).bind(clubId).all()
  // A cancelled event carries when it was cancelled, so the list says so; an event that is on carries nothing more.
  const tournaments = { results: ((read.results ?? []) as Record<string, unknown>[]).map(listedRow) }

  const answer = {
    club,
    // Who may edit the page, beside who runs the club, while there is a rep.
    ...(reps.length > 0 ? { reps } : {}),
    ...(people ? { officers: people } : {
      officers: regionAlone ? officersWithoutEmail(officers.results) : officers.results,
      roster: roster.results,
    }),
    // Says the empty roster above is held back, not empty, so the admin club page can say so.
    ...(regionAlone ? { rosterKeptBack: true } : {}),
    tournaments: tournaments.results,
    // What the person may do with the club's events, for the pages, only while REGION_EVENTS_ON is set.
    ...(regionEvents ? { eventRights: await clubEventRights(context.env.DB, authResult.member, clubId) } : {}),
  }
  if (!CLUB_KEEPERS_ON) return jsonResponse(answer)

  // With CLUB_KEEPERS_ON set the club's fifteen new columns join it (two of
  // them member ids, never an email) and its places follow, for each person
  // admitted; the roster rule above stays as it is. A keeper of the club
  // (canManageClub, so not an observer who only views it) is also answered
  // its open suggestions (WS09 step 28), only while one is open, so the
  // answer with none is as before; never an address.
  const keeperColumns = await readKeeperColumns(context.env.DB, clubId)
  const places = await readPlaces(context.env.DB, clubId)
  const waiting = (await openSuggestionsOf(context.env.DB, [clubId], Date.now())).get(clubId) ?? []
  const open = waiting.length > 0 && await canManageClub(context.env.DB, authResult.member, clubId) ? waiting : []
  // The club's open requests of Ask to be its named rep (WS09 step 31), only to a keeper who may decide them, only
  // when one is open, and then kept by no cache, since the member's name and address are in each.
  const repRequests = await repRequestsFor(context.env.DB, authResult.member, clubId)
  if (repRequests.length > 0) {
    return jsonResponse({
      ...answer,
      club: { ...club, ...keeperColumns },
      places,
      ...(open.length > 0 ? { openSuggestions: open } : {}),
      repRequests,
    }, 200, { 'Cache-Control': 'no-store' })
  }
  return jsonResponse({
    ...answer,
    club: { ...club, ...keeperColumns },
    places,
    ...(open.length > 0 ? { openSuggestions: open } : {}),
  })
}

/**
 * The club's events with the three columns of the approval wait (migration
 * 0070), every event of the club, read only while REGION_EVENTS_ON is set; a
 * blank stored time is answered as null, as the wait reads it.
 */
async function readWaitingEvents(db: D1Database, clubId: string): Promise<Record<string, unknown>[]> {
  const { results } = await db.prepare(
    `SELECT id, name, date, end_date, status, is_visible, registration_status, needs_lca_approval, approval_requested_at, approved_at, "cancelled_at" AS cancelled_at
     FROM tournaments WHERE club_id = ? ORDER BY date DESC`,
  ).bind(clubId).all<Record<string, unknown> & { needs_lca_approval: unknown; approval_requested_at: unknown; approved_at: unknown }>()
  const stamp = (value: unknown) => (typeof value === 'string' && value.trim() !== '' ? value : null)
  return (results ?? []).map((row) => ({
    ...row,
    needs_lca_approval: row.needs_lca_approval === 1 ? 1 : 0,
    approval_requested_at: stamp(row.approval_requested_at),
    approved_at: stamp(row.approved_at),
  }))
}

export const onRequestPatch: PagesFunction<Env> = async (context) => {
  const clubId = context.params.id as string
  const authResult = await requireClubRep(context.request, context.env, clubId)
  if (isResponse(authResult)) return authResult

  const existing = await context.env.DB.prepare('SELECT * FROM clubs WHERE id = ?')
    .bind(clubId)
    .first<Record<string, unknown>>()

  if (!existing) return errorResponse('Club not found', 404)

  // While CLUB_KEEPERS_ON is unset the body is read by today's contract
  // alone, and one that carries any of the new listing's fields is refused
  // before anything is checked or written; once it is set the new fields
  // are read with their limits (domain/contracts/clubs.ts), and a field of
  // today's already stored over its limit may come back unchanged.
  const keepersOn = CLUB_KEEPERS_ON
  const schema = keepersOn
    ? updateClubRequestSchemaFor({
        name: existing.name,
        city: existing.city,
        location: existing.location,
        description: existing.description,
        meetingSchedule: existing.meeting_schedule,
        contactEmail: existing.contact_email,
        color: existing.color,
        imageUrl: existing.image_url,
        region: existing.region,
      })
    : todaysClubSaveRequestSchema
  const parsed = await parseBody(context.request, schema)
  if (isResponse(parsed)) return parsed
  const body = parsed as UpdateClubRequest
  if (!keepersOn && carriesKeeperFields(body)) return errorResponse(KEEPER_FIELDS_CLOSED, 403)
  // A form opened before another keeper's save would put that save's words
  // back, so its press is refused and nothing is written. The stamp is the
  // club's told_updated_at as the form read it, null only for a club with
  // no stamp, since migration 0067 stamps every club; a body without it is
  // not checked.
  if (keepersOn && body.toldUpdatedAt !== undefined && (body.toldUpdatedAt ?? null) !== (existing.told_updated_at ?? null)) {
    return errorResponse(SAVED_SINCE, 409)
  }

  // A club's name and region decide how it is listed and filtered site-wide,
  // so those stay with LCA admins, except that the holder of an active
  // regional seat may correct the name of a club in a region the seat covers,
  // by the create's own name rules; the page's address stays. Sending the unchanged value is fine: the
  // edit form always sends the whole record.
  const isAdmin = authResult.member.role === 'lca_admin'
  let mayRename = false
  if (!isAdmin) {
    if (body.name !== undefined && body.name !== existing.name) {
      mayRename = authResult.member.role !== 'guest' && await isRegionalRepFor(context.env.DB, authResult.member.id, clubId)
      if (!mayRename) return errorResponse('Only LCA admins can rename a club', 403)
      const problem = newClubProblem(body.name.trim(), String(body.city ?? existing.city).trim())
      if (body.name.trim() && problem) return errorResponse(problem, 400)
    }
    if (body.region !== undefined && (body.region || null) !== (existing.region || null)) {
      return errorResponse('Only LCA admins can change a club\'s region', 403)
    }
    // Logos go through the upload endpoint, which stores them on our own
    // storage; a rep pointing image_url at an arbitrary site is not needed.
    if (body.imageUrl !== undefined && body.imageUrl !== existing.image_url) {
      return errorResponse('Upload a new image instead of setting its URL', 403)
    }
    // The page's address too: an old address keeps leading to the club, so
    // a change is for an LCA admin to weigh.
    if (body.slug !== undefined && body.slug !== existing.slug) {
      return errorResponse(SLUG_KEPT_FOR_ADMINS, 403)
    }
  }

  if (body.name !== undefined && !body.name.trim()) {
    return errorResponse('Club name cannot be empty', 400)
  }
  if (body.city !== undefined && !body.city.trim()) {
    return errorResponse('City cannot be empty', 400)
  }
  if (body.contactEmail && !EMAIL_ADDRESS.test(body.contactEmail)) {
    return errorResponse('Contact email is not a valid address', 400)
  }

  let latitude = existing.latitude ?? null
  let longitude = existing.longitude ?? null
  if (body.mapLocation !== undefined) {
    if (body.mapLocation === null) {
      latitude = null
      longitude = null
    } else {
      const lat = Number(body.mapLocation?.lat)
      const lng = Number(body.mapLocation?.lng)
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
        return errorResponse('Map location must be a valid latitude and longitude', 400)
      }
      latitude = Math.round(lat * 1e6) / 1e6
      longitude = Math.round(lng * 1e6) / 1e6
    }
  }

  // Hex-validate color when provided; explicit null clears it, an invalid
  // string is ignored in favor of the existing value.
  const color = body.color !== undefined
    ? (body.color === null
        ? null
        : /^#[0-9A-Fa-f]{6}$/.test(body.color) ? body.color : existing.color)
    : existing.color

  // Today's eleven columns, as today's save has always written them.
  const todays: Record<string, unknown> = {
    name: body.name?.trim() ?? existing.name,
    city: body.city?.trim() ?? existing.city,
    location: body.location !== undefined ? body.location : existing.location,
    description: body.description !== undefined ? body.description : existing.description,
    meeting_schedule: body.meetingSchedule !== undefined ? body.meetingSchedule : existing.meeting_schedule,
    contact_email: body.contactEmail !== undefined ? body.contactEmail : existing.contact_email,
    color,
    image_url: body.imageUrl !== undefined ? body.imageUrl : existing.image_url,
    region: body.region !== undefined ? (body.region || null) : existing.region,
    latitude,
    longitude,
  }

  if (keepersOn) {
    const refused = await saveKeepersListing(context, authResult.member, existing, todays, body, mayRename)
    if (refused) return refused
  } else {
    await context.env.DB.prepare(
      `UPDATE clubs SET
        name = ?, city = ?, location = ?, description = ?,
        meeting_schedule = ?, contact_email = ?,
        color = ?, image_url = ?, region = ?, latitude = ?, longitude = ?
       WHERE id = ?`,
    ).bind(
      todays.name,
      todays.city,
      todays.location,
      todays.description,
      todays.meeting_schedule,
      todays.contact_email,
      todays.color,
      todays.image_url,
      todays.region,
      todays.latitude,
      todays.longitude,
      clubId,
    ).run()
  }

  // Today's 13 columns by name, so the answer is what it was before 0066.
  const club = await context.env.DB.prepare(`SELECT ${ADMIN_CLUB_COLUMNS} FROM clubs WHERE id = ?`)
    .bind(clubId).first<Record<string, unknown>>()

  // With CLUB_KEEPERS_ON set the save above wrote its own activity row in
  // its batch, and the answer carries the fifteen new columns too, and the
  // places as saved when the body sent them, so the editor shows what was
  // stored.
  if (keepersOn) {
    const saved = { club: { ...club, ...(await readKeeperColumns(context.env.DB, clubId)) } }
    if (body.places === undefined) return jsonResponse(saved)
    return jsonResponse({ ...saved, places: await readPlaces(context.env.DB, clubId) })
  }

  // Which fields actually changed, for the activity log.
  const COLUMNS = ['name', 'city', 'location', 'description', 'meeting_schedule',
    'contact_email', 'color', 'image_url', 'region', 'latitude', 'longitude']
  const changed = club
    ? COLUMNS.filter((c) => (club[c] ?? null) !== ((existing as Record<string, unknown>)[c] ?? null))
    : []
  if (changed.length) {
    await recordAdminAction(context.env.DB, authResult.member, {
      action: 'club_edit',
      targetLabel: String(club?.name ?? existing.name),
      detail: { club_id: clubId, fields: changed },
    })
  }

  return jsonResponse({ club })
}

/**
 * The keepers' save, while CLUB_KEEPERS_ON is set: those of today's eleven
 * columns the body carries (the name, the region and the logo's address an
 * LCA admin's alone), the new fields the body carries, the mirror of About and the statement
 * into today's description and meeting schedule, an admin's new page
 * address, and the places when the body sends them, with place 1 copied
 * into today's location and pin, written in one batch with the stamps and
 * the activity row (functions/utils/clubs/save.ts); then one notice to the
 * region's representatives, naming every field that changed across the
 * listing and the places, after the answer, when the activity row says it
 * goes (at most once an hour for one club and one saver). Answers a refusal,
 * or null once the save is written.
 */
async function saveKeepersListing(
  context: EventContext<Env, string, unknown>,
  saver: MemberRow,
  existing: Record<string, unknown>,
  todays: Record<string, unknown>,
  body: UpdateClubRequest,
  /** A regional representative correcting the name of a club their seat covers. */
  mayRename: boolean,
): Promise<Response | null> {
  const clubId = context.params.id as string
  // Today's columns the body carries, each as today's save reads it; the
  // name, the region and the logo's address only for an LCA admin, and a
  // colour only when it is cleared or a colour's form.
  const next: Record<string, unknown> = {}
  const fields = body as Record<string, unknown>
  const admin = saver.role === 'lca_admin'
  for (const [key, column, adminOnly] of TODAYS_CARRIED) {
    if (fields[key] === undefined || (adminOnly && !admin)) continue
    if (column === 'color' && fields[key] !== null && todays.color !== fields[key]) continue
    next[column] = todays[column]
  }
  // The name is carried for the region's representative too, who may correct it.
  if (mayRename && fields.name !== undefined) next.name = todays.name
  for (const [key, column] of KEEPER_TEXT_FIELDS) {
    if (fields[key] !== undefined) next[column] = storedText(fields[key] as string | null)
  }
  for (const [key, column] of KEEPER_FLAG_FIELDS) {
    if (fields[key] !== undefined) next[column] = fields[key] ? 1 : 0
  }
  // The mirror: a new text that is not empty is written to today's field
  // too, over what the body sent for it; an empty one leaves today's alone.
  if (typeof next.about_text === 'string') next.description = next.about_text
  if (typeof next.how_we_meet_text === 'string') next.meeting_schedule = next.how_we_meet_text

  if (body.slug !== undefined && body.slug !== existing.slug) {
    if (isReservedSlug(body.slug)) return errorResponse(SLUG_RESERVED, 400)
    if (await slugLeadsElsewhere(context.env.DB, body.slug, clubId)) return errorResponse(SLUG_ELSEWHERE, 409)
    next.slug = body.slug
  }

  let changed: SavedChange | null
  try {
    changed = await saveListing(context.env.DB, { clubId, saver, existing, next, places: body.places })
  } catch (err) {
    if (/UNIQUE constraint failed/i.test(err instanceof Error ? err.message : String(err))) return errorResponse(SAVE_CLASHED, 409)
    throw err
  }
  // The club was deleted after this save read it: nothing was written, and no one is told.
  if (changed === null) return errorResponse('Club not found', 404)
  // The save's activity row says whether its notice goes: at most once an hour for this club and this saver.
  if (!changed.notice) return null

  context.waitUntil(sendClubSaveNotice(context.env, context.request, {
    clubId,
    clubName: String(next.name ?? existing.name),
    saver,
    columns: changed.fields,
  }))
  return null
}

export const onRequestDelete: PagesFunction<Env> = async (context) => {
  const clubId = context.params.id as string
  const authResult = await requireAdmin(context.request, context.env)
  if (isResponse(authResult)) return authResult

  const existing = await context.env.DB.prepare('SELECT * FROM clubs WHERE id = ?')
    .bind(clubId).first()

  if (!existing) return errorResponse('Club not found', 404)

  await context.env.DB.prepare('UPDATE members SET club_id = NULL WHERE club_id = ?').bind(clubId).run()
  // Tournaments keep their history but stop pointing at a deleted club
  await context.env.DB.prepare('UPDATE tournaments SET club_id = NULL WHERE club_id = ?').bind(clubId).run()
  await context.env.DB.prepare('DELETE FROM club_officers WHERE club_id = ?').bind(clubId).run()
  await context.env.DB.prepare('DELETE FROM club_news WHERE club_id = ?').bind(clubId).run()
  // The club's photos (migration 0077, WS09 step 36), which reference it with
  // no delete action: their rows go first in the batch below with the club,
  // and the keys that statement answers are the pictures taken out of the
  // bucket once the club is gone, so a club whose own delete fails keeps its
  // photos and their pictures, and a photo added after any earlier read is
  // never left behind. A read that changes nothing asks first whether the
  // table is there: before 0077 has run it is not, and the delete goes on
  // without it, with one log line.
  let photoRows: D1PreparedStatement[] = []
  try {
    await context.env.DB.prepare('SELECT r2_key FROM club_photos LIMIT 0').all()
    photoRows = [context.env.DB.prepare('DELETE FROM club_photos WHERE club_id = ? RETURNING r2_key').bind(clubId)]
  } catch (err) {
    if (!isMissingTableOrColumn(err)) throw err
    console.warn(CLUB_PHOTOS_UNCLEARED_LOG)
  }
  // The club's rows in migration 0066's tables, which reference it with no
  // delete action, go in one batch with the club itself, so a club whose own
  // delete fails keeps its places, old slugs, reports and rep requests. A club
  // that owns a mail list (mail_lists.club_id, 0060) still cannot be deleted,
  // as before. Before 0066 has run the four tables are not there, and the club
  // is deleted on its own as before, with one log line.
  /** The keys the batch's own delete of the photos answered, when it ran. */
  const keysOf = (done: D1Result[]) => (photoRows.length > 0 ? ((done[0]?.results ?? []) as Array<{ r2_key: string }>).map((row) => row.r2_key) : [])
  let photoKeys: string[]
  try {
    photoKeys = keysOf(await context.env.DB.batch([
      ...photoRows,
      context.env.DB.prepare('DELETE FROM club_places WHERE club_id = ?').bind(clubId),
      context.env.DB.prepare('DELETE FROM club_slug_history WHERE club_id = ?').bind(clubId),
      context.env.DB.prepare('DELETE FROM club_reports WHERE club_id = ?').bind(clubId),
      context.env.DB.prepare('DELETE FROM club_rep_requests WHERE club_id = ?').bind(clubId),
      context.env.DB.prepare('DELETE FROM clubs WHERE id = ?').bind(clubId),
    ]))
  } catch (err) {
    if (!isMissingTableOrColumn(err)) throw err
    console.warn(CLUB_ROWS_UNCLEARED_LOG)
    photoKeys = keysOf(await context.env.DB.batch([...photoRows, context.env.DB.prepare('DELETE FROM clubs WHERE id = ?').bind(clubId)]))
  }
  // The club is gone: its pictures leave the bucket. One that stays is no
  // longer named by any row, so nothing serves it; the delete still stands.
  // The logo goes too: it is served by the club's id from the bucket alone (/api/clubs/<id>/logo), whatever rows are
  // left, so a file that stayed would go on being served for a club that is gone.
  try {
    await context.env.CLUB_LOGOS?.delete([...photoKeys, `clubs/${clubId}/logo.jpg`])
  } catch {
    console.warn(CLUB_PHOTO_FILES_LEFT_LOG)
  }

  return jsonResponse({ success: true })
}
