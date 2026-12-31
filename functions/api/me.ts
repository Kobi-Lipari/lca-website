import type { Env, MemberRow } from '../types'
import { normalizeAddress } from '../../domain/mail/address'
import { ownPreferencesToken } from '../utils/mail/linkAnswers'
import { isResponse, requireUser } from '../utils/auth'
import {
  getMemberById,
  readName,
  SignupsPausedError,
  updateMemberProfile,
  uscfIdTaken,
  upsertMemberFromAuth,
} from '../utils/admin/members'
import { signupsPausedResponse } from '../utils/pauses'
import { tooManyIdSaves } from '../utils/busy'
import { isValidUscfId, refreshUscfBriefly, refreshUscfSoon } from '../utils/uscf'
import { PAST_MEMBER_NAME } from '../../domain/members/pastMember'
import { CANCEL_TIME_COLUMN, listedRow } from '../../domain/events/cancelled'
import { syncSupabaseUserFullName } from '../utils/supabase'
import { getDirectedTournamentIds } from '../utils/admin/permissions'
import { listChildren } from '../utils/family'
import { withMyPlay } from '../utils/events/myPlay'
import { openRepRequestsOf } from '../utils/clubs/repRequests'
import { CLUB_PAGES_ON } from '../utils/clubs/pages'
import {
  errorResponse,
  handleOptions,
  jsonResponse,
  parseJsonBody,
} from '../utils/response'

interface PatchMeBody {
  /** The name as one line, which the server splits; or firstName and lastName, which win when sent. */
  fullName?: string
  firstName?: string
  lastName?: string
  uscfId?: string | null
}

/** Said where the deployment cannot make the link, as on a preview. */
const CHOICES_NOT_HERE = 'Email settings are not available just now. The link at the foot of any LCA newsletter opens them.'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

/** The US Chess ID given at sign-up, looked up after the answer to a first sign-in has gone. */
function lookUpFirstId(context: Parameters<PagesFunction<Env>>[0], member: MemberRow): void {
  if (member.uscf_id) context.waitUntil(refreshUscfSoon(context.env.DB, member.id, member.uscf_id))
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authResult = await requireUser(context.request, context.env)
  if (isResponse(authResult)) return authResult

  // ?emailChoices: the token for the signed-in person's own email choices page, for "Email settings" on My LCA. The
  // address is the sign-in's own, never one the request names.
  if (new URL(context.request.url).searchParams.has('emailChoices')) {
    const token = await ownPreferencesToken(context.env, normalizeAddress(authResult.email ?? ''))
    if (!token) return errorResponse(CHOICES_NOT_HERE, 503)
    return jsonResponse({ token }, 200, { 'Cache-Control': 'private, no-store' })
  }

  let member = await getMemberById(context.env.DB, authResult.id)
  if (!member) {
    try {
      member = await upsertMemberFromAuth(context.env.DB, authResult, context.env)
      lookUpFirstId(context, member)
    } catch (err) {
      if (err instanceof SignupsPausedError) return signupsPausedResponse(context.env.DB)
      throw err
    }
  }

  // The member's own entries plus their children's (family accounts), with
  // the player's name so the dashboard can say who each entry is for. The
  // entries are found by member id, through its index, so only these rows are
  // read; an OR across the join read every entry on the site. Entries made in
  // the same second keep the order they were written in, as before.
  const registrations = await context.env.DB.prepare(
    `SELECT r.*, t.name as tournament_name, t.date as tournament_date, t.location as tournament_location,
            p.full_name AS player_name, (r.member_id != ?1) AS is_child_entry,
            -- Read-only, for the dashboard (decision 126, domain/contracts/me.ts): the amount Pay now reads, when
            -- entry closes, the event's last day, whether it is rated, and round 1 of the entry's schedule as the setup wrote it.
            (SELECT pay.amount FROM payments pay WHERE pay.reference_id = r.id AND pay.type = 'tournament'
              ORDER BY pay.created_at DESC, pay.rowid DESC LIMIT 1) AS payment_amount,
            COALESCE(t.registration_closes_at, t.registration_deadline) AS registration_closes_at,
            t.end_date AS tournament_end_date,
            t.is_rated AS tournament_is_rated,
            ${CANCEL_TIME_COLUMN},
            (SELECT CASE WHEN TRIM(COALESCE(sr.date, '')) = '' THEN NULL
                         WHEN TRIM(COALESCE(sr.time, '')) = '' THEN TRIM(sr.date)
                         ELSE TRIM(sr.date) || ' ' || TRIM(sr.time) END
               FROM tournament_schedule_rounds sr
              WHERE sr.schedule_id = COALESCE(r.schedule_id, (SELECT ps.id FROM tournament_schedules ps
                                                              WHERE ps.tournament_id = r.tournament_id AND ps.is_primary = 1 AND ps.archived_at IS NULL))
                AND sr.round = 1) AS first_round_at
     FROM registrations r
     JOIN tournaments t ON t.id = r.tournament_id
     JOIN members p ON p.id = r.member_id
     WHERE r.member_id IN (SELECT ?1 UNION ALL SELECT id FROM members WHERE guardian_id = ?1)
     ORDER BY r.registered_at DESC, r.rowid ASC`,
  )
    .bind(authResult.id)
    .all()

  const children = await listChildren(context.env.DB, authResult.id)

  const directedTournamentIds = await getDirectedTournamentIds(
    context.env.DB,
    authResult.id,
  )

  let directedTournaments: unknown[] = []
  if (directedTournamentIds.length > 0) {
    const placeholders = directedTournamentIds.map(() => '?').join(', ')
    const directed = await context.env.DB.prepare(
      `SELECT id, name, date, status FROM tournaments WHERE id IN (${placeholders})`,
    )
      .bind(...directedTournamentIds)
      .all()
    directedTournaments = directed.results ?? []
  }

  // The person's own requests to be a club's rep that nobody has answered yet, so My LCA can say they are waiting.
  // Left out when there are none.
  const repRequests = CLUB_PAGES_ON ? await openRepRequestsOf(context.env.DB, authResult.id) : []

  return jsonResponse({
    ...(repRequests.length > 0 ? { repRequests } : {}),
    member,
    registrations: await withMyPlay(context.env.DB, (registrations.results ?? []).map((r) => listedRow(r as Record<string, unknown>)) as unknown as Parameters<typeof withMyPlay>[1]),
    directedTournaments,
    children,
  })
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const authResult = await requireUser(context.request, context.env)
  if (isResponse(authResult)) return authResult

  let member: MemberRow
  try {
    const first = !(await getMemberById(context.env.DB, authResult.id))
    member = await upsertMemberFromAuth(context.env.DB, authResult, context.env)
    if (first) lookUpFirstId(context, member)
  } catch (err) {
    // New sign-ups paused on Admin (sitePauses): a first sign-in gets no record, and is told so.
    if (err instanceof SignupsPausedError) return signupsPausedResponse(context.env.DB)
    throw err
  }
  return jsonResponse({ member }, 201)
}

export const onRequestPatch: PagesFunction<Env> = async (context) => {
  const authResult = await requireUser(context.request, context.env)
  if (isResponse(authResult)) return authResult

  const body = await parseJsonBody<PatchMeBody>(context.request)
  if (!body) {
    return errorResponse('Invalid JSON body', 400)
  }

  // Validate before touching the row. Absent fields are left alone; the
  // difference between "not sent" and "sent empty" is the whole contract of
  // a PATCH, and only the latter is an error.
  const read = readName(body)
  if (read && 'error' in read) return errorResponse(read.error, 400)
  const name = read?.name
  // The placeholder an account made ahead by Admin's "Add past members" carries is the mark of a profile still to be
  // finished (decision 103), so it is never taken as a person's own name: "Finish your profile" cannot be passed
  // with it. Refused whatever MEMBER_IMPORT_ON says, so the mark stays true while the switch is off too.
  if (name && name.fullName === PAST_MEMBER_NAME) return errorResponse('Enter your name.', 400)

  // null clears the ID deliberately. Anything else has to be a real one —
  // a malformed value here silently breaks the ratings lookup later, where
  // it is much harder to trace back to the profile form.
  if (body.uscfId !== undefined && body.uscfId !== null && body.uscfId !== '') {
    if (!isValidUscfId(body.uscfId)) {
      return errorResponse('A US Chess ID is 8 digits', 400)
    }
  }

  // Make sure the row exists before updating it — someone who registered but
  // has never loaded their dashboard has a Supabase user and no members row.
  // The earlier US Chess ID tells us below whether it just changed.
  const before = await getMemberById(context.env.DB, authResult.id)
  // The row as it stood before this save: read again once made, so a row made here with the placeholder from the
  // sign-in's own record still has the sign-in record renamed below.
  let made: MemberRow | null = null
  if (!before) {
    try {
      made = await upsertMemberFromAuth(context.env.DB, authResult, context.env)
    } catch (err) {
      if (err instanceof SignupsPausedError) return signupsPausedResponse(context.env.DB)
      throw err
    }
  }

  // An ID another account holds is refused, in plain words, before anything is written. Saving the ID already on
  // the account again is left alone.
  const uscfId = body.uscfId === '' ? null : body.uscfId?.trim() ?? body.uscfId
  if (uscfId && uscfId !== ((before ?? made)?.uscf_id ?? null)) {
    const busy = await tooManyIdSaves(context.env, context.request, authResult.id)
    if (busy) return busy
    if (await uscfIdTaken(context.env.DB, uscfId, authResult.id)) {
      return errorResponse('That US Chess ID already belongs to another LCA account. Contact us if it should be moved to yours.', 409)
    }
  }

  const updated = await updateMemberProfile(context.env.DB, authResult.id, {
    name,
    // An empty string means "remove it", same as null — the form sends one
    // or the other depending on whether the field was cleared or never set.
    uscfId,
  })

  if (!updated) {
    return errorResponse('Member not found', 404)
  }

  // An account made ahead by Admin's "Add past members" carries the placeholder in its sign-in's own record too, where
  // the Support page and the sign-in service's emails could read it: the first real name replaces it there as well.
  if ((before ?? made)?.full_name === PAST_MEMBER_NAME && updated.full_name !== PAST_MEMBER_NAME) {
    await syncSupabaseUserFullName(context.env, authResult.id, updated.full_name)
  }

  // A new or changed US Chess ID: fetch its rating and expiry now.
  if (updated.uscf_id && updated.uscf_id !== (before?.uscf_id ?? null)) {
    await refreshUscfBriefly(context, updated.id, updated.uscf_id)
    return jsonResponse({ member: (await getMemberById(context.env.DB, updated.id)) ?? updated })
  }

  return jsonResponse({ member: updated })
}
