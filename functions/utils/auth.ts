// functions/utils/auth.ts
import { createClient } from '@supabase/supabase-js'
import type { User } from '@supabase/supabase-js'

import { LIST_MAILERS_ONLY, MEDIA_MANAGER_NEEDS_SECOND_FACTOR, PRESIDENT_NEEDS_SECOND_FACTOR } from '../../domain/mail/senders'
import { hasActiveMembershipOn } from '../../domain/membership/requirement'
import { scanDay } from '../../domain/scanner/scanDay'
import { MEMBERSHIP_REQUIRED_CODE, WORDS } from '../../domain/scanner/words'
import type { Env, MemberRow } from '../types'
import { holdsMediaManagerSeat } from './admin/mediaManager'
import { getMemberById, SignupsPausedError, upsertMemberFromAuth } from './admin/members'
import { signupsPausedResponse } from './pauses'
import { OBSERVER_ROLES } from './admin/observerRoles'
import { holdsMailArchiveSeat } from './admin/mailArchiveSeats'
import { holdsSitePhotoSeat } from './admin/sitePhotoSeats'
import { holdsPresidentSeat } from './admin/presidentSeat'
import { holdsDocumentsSeat, holdsSecretaryTreasurerSeat } from './admin/seatRights'
import { switchOn } from '../../domain/settings/siteSettings'
import { readSiteSettings } from './siteSettingsRead'
import { listMailerStanding } from './mail/listMailers'
import { MAIL_LISTS_ON, MAIL_TOOLS_ON } from './mail/switches'
import { errorResponse, jsonResponse } from './response'
import { isMemberRole, type MemberRole } from './admin/permissions'

/**
 * Authenticator Assurance Level carried by the access token.
 *
 * 'aal1' is password-only; 'aal2' means a second factor was also verified
 * for this session. Read from the token's own claims — Supabase does not
 * surface it on the user object — and only ever after getUser() has
 * validated the token, so the claims are trustworthy at that point.
 */
export function readTokenAal(token: string): string | null {
  try {
    const payload = token.split('.')[1]
    if (!payload) return null
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'))
    const claims = JSON.parse(json) as { aal?: string }
    return claims.aal ?? null
  } catch {
    return null
  }
}

/** The longest token the server will send on to the sign-in service. A real session's token is a few kilobytes at most. */
export const MAX_TOKEN_LENGTH = 8192

/**
 * What a bearer token can be made of (RFC 6750's b64token): letters, digits, - . _ ~ + /, then any number of =.
 * Anything else, a space or a quote say, is not a token, so it is refused here without asking the sign-in service.
 */
const TOKEN_SHAPE = /^[A-Za-z0-9\-._~+/]+=*$/

/**
 * The token in a request's Authorization header, or null when there is none to check: no header, another scheme
 * (Basic, say), an empty token, one too long, or one with characters no token has. A null is a plain 401 and the
 * sign-in service is never asked, so a request that could never pass costs no call and cannot be answered 503
 * while the service is down.
 */
function bearerToken(request: Request): string | null {
  const authHeader = request.headers.get('Authorization')
  if (!authHeader?.startsWith('Bearer ')) return null
  const token = authHeader.slice(7)
  if (token.length === 0 || token.length > MAX_TOKEN_LENGTH || !TOKEN_SHAPE.test(token)) return null
  return token
}

/** How long the sign-in service gets to answer before it counts as unreachable. */
export const AUTH_SERVICE_TIMEOUT_MS = 8000

/** Seconds a caller is told to wait before asking again when the sign-in service could not be reached. */
export const AUTH_RETRY_AFTER_SECONDS = 5

/**
 * The sign-in service could not be asked (a network error, a timeout, a 5xx or a 429), so who the caller is
 * stays unknown. That is neither "signed in" nor "signed out": a guard turns it into a 503, never a 401.
 */
export class AuthUnavailableError extends Error {
  constructor(message = 'The sign-in service could not be reached') {
    super(message)
    this.name = 'AuthUnavailableError'
  }
}

/** The 503 sent while the sign-in service cannot answer, with Retry-After. */
export function authUnavailableResponse(): Response {
  return jsonResponse(
    { error: 'We could not reach the sign-in service just now. Please try again in a moment.', retryable: true },
    503,
    { 'Retry-After': String(AUTH_RETRY_AFTER_SECONDS) },
  )
}

/**
 * Whether an error from the sign-in service means it could not answer, as opposed to it answering no.
 * A status of 0 (the library's own mark for a failed fetch), 408, 429 or any 5xx, and the library's
 * retryable-fetch error, are unreachable; a 401, a 403 and any other answer are a real rejection.
 */
function authServiceUnreachable(error: { name?: string; status?: number }): boolean {
  if (error.name === 'AuthRetryableFetchError') return true
  const status = error.status
  if (typeof status !== 'number') return false
  return status === 0 || status === 408 || status === 429 || status >= 500
}

/**
 * The signed-in user the request's token names, or null when there is no token or the sign-in service
 * rejected it (401, 403 or another plain no). Throws AuthUnavailableError when the service could not be
 * reached, so a caller never reads "unknown" as "signed out"; requireUser and optionalAuthedMember turn
 * it into the 503.
 */
export async function verifySupabaseUser(
  request: Request,
  env: Env,
): Promise<User | null> {
  const token = bearerToken(request)
  if (!token) {
    return null
  }

  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    // A service that never answers is cut off by the request itself (an abort signal, not a timer of ours), and
    // the library reports the aborted fetch as a retryable error, which reads as unreachable below.
    global: {
      fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(AUTH_SERVICE_TIMEOUT_MS) }),
    },
  })

  let result: Awaited<ReturnType<typeof supabase.auth.getUser>>
  try {
    result = await supabase.auth.getUser(token)
  } catch {
    throw new AuthUnavailableError()
  }

  const { data, error } = result
  if (error) {
    if (authServiceUnreachable(error)) throw new AuthUnavailableError(error.message)
    return null
  }
  return data?.user ?? null
}

export async function requireUser(
  request: Request,
  env: Env,
): Promise<User | Response> {
  let user: User | null
  try {
    user = await verifySupabaseUser(request, env)
  } catch (err) {
    if (err instanceof AuthUnavailableError) return authUnavailableResponse()
    throw err
  }
  if (!user) {
    return errorResponse('Unauthorized', 401)
  }
  return user
}

export interface AuthedMember {
  user: User
  member: MemberRow
}

export async function requireAuthedMember(
  request: Request,
  env: Env,
): Promise<AuthedMember | Response> {
  const userResult = await requireUser(request, env)
  if (userResult instanceof Response) return userResult

  let member = await getMemberById(env.DB, userResult.id)
  if (!member) {
    try {
      member = await upsertMemberFromAuth(env.DB, userResult, env)
    } catch (err) {
      // New sign-ups paused on Admin (sitePauses): a first sign-in gets no record, and is told so.
      if (err instanceof SignupsPausedError) return signupsPausedResponse(env.DB)
      throw err
    }
  }

  return { user: userResult, member }
}

/**
 * A signed-in account whose own profile holds a membership active on today's Louisiana date (WS15, decision 28):
 * requireAuthedMember, then hasActiveMembershipOn, the test the checkout uses. A profile covered by a Family
 * membership counts: syncFamilyCoverage (./family.ts) writes the family membership onto each covered child's own row,
 * so a covered teen with her own login passes on her own profile. A pending, expired or missing membership gets 403
 * with { error, code: 'membership_required' }, in plain words. `today` is the Louisiana date unless a test gives one.
 */
export async function requireActiveMember(
  request: Request,
  env: Env,
  today: string = scanDay(),
): Promise<AuthedMember | Response> {
  const authed = await requireAuthedMember(request, env)
  if (isResponse(authed)) return authed
  if (!hasActiveMembershipOn(authed.member, today)) {
    return jsonResponse({ error: WORDS.membershipRequired, code: MEMBERSHIP_REQUIRED_CODE }, 403)
  }
  return authed
}

/**
 * Resolves an optional session without failing the request. Endpoints that
 * accept both guests and members (contact form, ticket creation) use this so a
 * logged-in submitter gets their member_id attached to the ticket. A token the sign-in service could not
 * check gets the 503 as a Response, which the caller returns as is.
 */
export async function optionalAuthedMember(
  request: Request,
  env: Env,
): Promise<AuthedMember | Response | null> {
  let user: User | null
  try {
    user = await verifySupabaseUser(request, env)
  } catch (err) {
    // A token was sent but could not be checked: unknown, not a guest. Asking the caller to try again keeps a
    // member's message or gift from being filed as a guest's.
    if (err instanceof AuthUnavailableError) return authUnavailableResponse()
    throw err
  }
  if (!user) return null

  let member = await getMemberById(env.DB, user.id)
  if (!member) {
    try {
      member = await upsertMemberFromAuth(env.DB, user, env)
    } catch (err) {
      // New sign-ups paused on Admin (sitePauses): where signing in is optional, a first sign-in counts as a guest.
      if (err instanceof SignupsPausedError) return null
      throw err
    }
  }

  return { user, member }
}

export async function requireRole(
  request: Request,
  env: Env,
  roles: MemberRole | MemberRole[],
): Promise<AuthedMember | Response> {
  const authed = await requireAuthedMember(request, env)
  if (authed instanceof Response) return authed

  const allowed = Array.isArray(roles) ? roles : [roles]
  if (!allowed.includes(authed.member.role as MemberRole)) {
    return errorResponse('Forbidden', 403)
  }

  return authed
}

/**
 * lca_admin, with a second factor verified for this session.
 *
 * The MFA check lives here rather than only in the UI on purpose: a
 * password-only session can call these endpoints directly with curl, so
 * enforcing it in the client would be decoration. An admin who has not
 * enrolled yet gets 403 with mfaRequired, which the frontend turns into a
 * prompt to enrol — enrolment itself works at aal1, so this cannot lock
 * anyone out of the step that fixes it.
 */
export async function requireAdmin(
  request: Request,
  env: Env,
): Promise<AuthedMember | Response> {
  const authed = await requireRole(request, env, 'lca_admin')
  if (isResponse(authed)) return authed

  return secondFactorMissing(request) ?? authed
}

/**
 * The 403 an LCA admin gets when the session carries no second factor, or
 * null when it does. Read only after the session has been verified.
 */
function secondFactorMissing(request: Request): Response | null {
  if (!hasSecondFactor(request)) {
    return jsonResponse(
      {
        error:
          'Two-factor authentication is required for admin access. Set it up in your account security settings.',
        mfaRequired: true,
      },
      403,
    )
  }
  return null
}

/**
 * The second-step rule for every other door an LCA admin's role opens: a club, an event, a seat's tickets. The role
 * counts only on a session with a second factor, as on the admin routes. Null for everyone else, and for an admin who
 * has it. Read only after the session has been verified.
 */
export function adminStepMissing(request: Request, member: { role: string }): Response | null {
  return member.role === 'lca_admin' ? secondFactorMissing(request) : null
}

/**
 * The member as the reads that ask the role directly may count them: an LCA admin on a session without the second
 * step is counted as a plain member, so the role opens nothing there either (a hidden event, the event-day card).
 * Everyone else, and an admin who has the second step, is returned as they are. Read only after the session has
 * been verified.
 */
export function steppedMember<T extends { role: string }>(request: Request, member: T): T {
  return member.role === 'lca_admin' && !hasSecondFactor(request) ? { ...member, role: 'member' } : member
}

/**
 * Whether the session carries a second factor: the token's aal claim is
 * exactly 'aal2', as requireAdmin reads it. A missing claim, any other value
 * and a token that is not one all read as no. Read only after the session
 * has been verified, so the claim is the sign-in service's own.
 */
export function hasSecondFactor(request: Request): boolean {
  const token = bearerToken(request)
  return token !== null && readTokenAal(token) === 'aal2'
}

/** The 403, with mfaRequired, for someone the authenticator switch asks while their session carries no second factor. */
export const SEAT_SECOND_FACTOR = 'This needs a code from an authenticator app. Open Account security to set it up on your phone or enter your code.'

/**
 * The one check of the authenticator switch (Admin, Site settings, seatSecondStep; off unless an LCA admin turns it
 * on): SEAT_SECOND_FACTOR's 403 while the switch is on and the session has no second factor, else null. A guard asks it
 * only of someone it has admitted by a board seat that opens private information (President, Secretary-Treasurer, and the
 * Media manager for sponsors and site photos) or by the LCA Observer or Officer role; never of an LCA admin, who is always
 * asked, nor for sending email. No guard asks anyone but an LCA admin for the step without coming here. Read
 * only after the session has been verified.
 */
export async function seatStepRefusal(request: Request, env: Env): Promise<Response | null> {
  if (hasSecondFactor(request)) return null
  if (!switchOn('seatSecondStep', true, (await readSiteSettings(env.DB)).stored.seatSecondStep)) return null
  return jsonResponse({ error: SEAT_SECOND_FACTOR, mfaRequired: true }, 403)
}

/** The member as this request may count them: an Observer or Officer the switch still asks counts as a plain member. */
export async function seatSteppedMember<T extends { role: string }>(request: Request, env: Env, member: T): Promise<T> {
  return isObserver(member) && (await seatStepRefusal(request, env)) ? { ...member, role: 'member' } : member
}

// ── LCA Observer and LCA Officer ─────────────────────────────────
//
// lca_observer sees what an admin sees and changes nothing: no replies, no
// downloads, no email to entrants and no governance documents. Read endpoints
// use the *View guards below; every write keeps requireAdmin /
// requireClubRep / requireTournamentManager, which an observer's role never
// passes. A board seat or an event's director row gives a person their own
// rights whatever their role.
//
// lca_officer is the same, and is no longer offered to anyone new. Everywhere
// below, "observer" means either role.
//
// Group email and the newsletter are not an observer's (decision
// 79): requireListMailer, which guards Group email's campaign methods and the
// newsletter's alike since decision 110, admits an LCA admin, the holder of
// the President seat whatever their role, and the holder of the Media
// manager seat (held to members picked by name and their own sends by
// ./admin/chosenPeople). requireMailer, which guarded the campaign methods
// before, admits the first two. Only an LCA admin is asked for
// a second factor there (decision 82); the president and the
// media manager are asked only while PRESIDENT_NEEDS_SECOND_FACTOR or
// MEDIA_MANAGER_NEEDS_SECOND_FACTOR (domain/mail/senders.ts) is set, and both
// ship unset. An observer is asked for a second factor only while the
// authenticator switch is on (seatStepRefusal below).

/** Roles with the admin panel in view-only mode, written once in ./admin/observerRoles. */
export { OBSERVER_ROLES }

export function isObserver(member: { role: string }): boolean {
  return OBSERVER_ROLES.includes(member.role as MemberRole)
}

/**
 * Group email's campaign endpoints' guard until decision 110, which moved them
 * to requireListMailer; no endpoint calls it now. An LCA admin with a second factor,
 * by requireAdmin as before (the session verified twice, no seat read), and
 * the holder of the President seat, whatever their role, read at each
 * request, with a second factor while PRESIDENT_NEEDS_SECOND_FACTOR is set,
 * which ships unset (decision 82). An observer or officer
 * without the seat gets LIST_MAILERS_ONLY; anyone else 'Forbidden'. The
 * Media manager seat never counts here.
 */
export async function requireMailer(
  request: Request,
  env: Env,
): Promise<AuthedMember | Response> {
  const authed = await requireAuthedMember(request, env)
  if (isResponse(authed)) return authed
  if (authed.member.role === 'lca_admin') return requireAdmin(request, env)
  if (await holdsPresidentSeat(env.DB, authed.member.id)) return presidentAdmitted(request, authed)
  if (isObserver(authed.member)) return errorResponse(LIST_MAILERS_ONLY, 403)
  return errorResponse('Forbidden', 403)
}

/**
 * The people who may send the LCA newsletter (WS16's endpoints under
 * /api/admin/mail), with the session verified once, where requireMailer
 * verifies an admin's twice: an LCA admin with a second factor, the holder
 * of the President seat whatever their role (read at each request, with a
 * second factor while PRESIDENT_NEEDS_SECOND_FACTOR is set), and, while
 * MAIL_LISTS_ON is set, the media manager (WS16 step 6, sendsAsMediaManager
 * below), whatever their role, with a second factor while
 * MEDIA_MANAGER_NEEDS_SECOND_FACTOR is set. Both constants ship unset (the
 * decision 82), so only an LCA admin is asked for one.
 *
 * With MAIL_LISTS_ON unset every answer is requireMailer's own and the
 * Media manager seat is not read: 401 signed out, the admin's and the
 * president's answers as there, LIST_MAILERS_ONLY for an observer or
 * officer without the President seat, and 'Forbidden' for anyone else. With
 * it set, the media manager is admitted, except that while
 * MEDIA_MANAGER_NEEDS_SECOND_FACTOR is set and the session has no second
 * factor they get the 403 with mfaRequired that requireAdmin gives, in words
 * of its own; anyone else gets LIST_MAILERS_ONLY. Both constants are read
 * here, at each call. An admin reads no seat; anyone else reads the
 * President seat first, in one statement. requireMailer never counts the
 * Media manager seat. Since decision 110 this guard, not requireMailer,
 * guards Group email's campaign methods too, so the media manager picks
 * members by name for a letter to chosen people, never typed-in addresses,
 * and sees only the list sends and their own letters
 * (functions/utils/admin/chosenPeople.ts); their tests go to their own
 * account's address alone.
 *
 * Who may send is one function, listMailerStanding in ./mail/listMailers,
 * which the scheduled-jobs worker asks too (ws16-sending-next.md, rule 20);
 * this guard adds the session and the second factor.
 */
export async function requireListMailer(
  request: Request,
  env: Env,
): Promise<AuthedMember | Response> {
  const authed = await requireAuthedMember(request, env)
  if (isResponse(authed)) return authed
  // The rule itself is listMailerStanding's (./mail/listMailers), which the scheduled-jobs worker asks too; the second
  // factor is the guard's own, since only a session carries one.
  switch (await listMailerStanding(env.DB, authed.member, MAIL_LISTS_ON)) {
    case 'lca_admin':
      return secondFactorMissing(request) ?? authed
    case 'president':
      return presidentAdmitted(request, authed)
    case 'media_manager':
      if (!MEDIA_MANAGER_NEEDS_SECOND_FACTOR || hasSecondFactor(request)) return authed
      return jsonResponse({ error: MEDIA_MANAGER_SECOND_FACTOR, mfaRequired: true }, 403)
    case 'list_mailers_only':
      return errorResponse(LIST_MAILERS_ONLY, 403)
    case 'forbidden':
      return errorResponse('Forbidden', 403)
  }
}

/** The 403 a reader of the mail archive gets, with mfaRequired, when the session carries no second factor and one is asked. */
export const MAIL_ARCHIVE_SECOND_FACTOR = 'Two-factor sign-in is required to read the mail archive. Set it up in your account security settings.'

/**
 * The people who may read the mail archive (the routes under /api/admin/mail-archive): an LCA admin, the holder of the
 * President seat and the holder of the Secretary-Treasurer seat, whatever their roles, the seats read at each request. The
 * admin is asked for a second factor; the seat holders only while the authenticator switch is on (seatStepRefusal). Anyone else, an observer or officer
 * without the seat included, gets 'Forbidden'; an admin reads no seat. Read only: no route behind this guard changes
 * anything but the Admin activity log.
 */
export async function requireMailArchiveReader(
  request: Request,
  env: Env,
): Promise<AuthedMember | Response> {
  const authed = await requireAuthedMember(request, env)
  if (isResponse(authed)) return authed
  const admin = authed.member.role === 'lca_admin'
  if (!admin && !(await holdsMailArchiveSeat(env.DB, authed.member.id))) return errorResponse('Forbidden', 403)
  if (admin) return secondFactorMissing(request) ?? authed
  return (await seatStepRefusal(request, env)) ? jsonResponse({ error: MAIL_ARCHIVE_SECOND_FACTOR, mfaRequired: true }, 403) : authed
}

/** The 403 a sponsors manager gets, with mfaRequired, when the session carries no second factor. */
export const SPONSORS_SECOND_FACTOR = 'Two-factor sign-in is required to manage sponsors. Set it up in your account security settings.'

/**
 * The people who may manage the sponsors (the routes under /api/admin/site-settings/sponsors, the logo upload among them): an
 * LCA admin, the holder of the President seat and the holder of the Media manager seat, whatever their roles, the seats read
 * at each request (holdsPresidentSeat, holdsMediaManagerSeat). The admin is asked for a second factor; the seat holders only
 * while the authenticator switch is on. Anyone else, an observer or officer without a seat included, gets 'Forbidden'; an
 * admin reads no seat.
 */
export async function requireSponsorManager(
  request: Request,
  env: Env,
): Promise<AuthedMember | Response> {
  const authed = await requireAuthedMember(request, env)
  if (isResponse(authed)) return authed
  const admin = authed.member.role === 'lca_admin'
  if (!admin && !(await holdsPresidentSeat(env.DB, authed.member.id)) && !(await holdsMediaManagerSeat(env.DB, authed.member.id))) {
    return errorResponse('Forbidden', 403)
  }
  if (admin) return secondFactorMissing(request) ?? authed
  return (await seatStepRefusal(request, env)) ? jsonResponse({ error: SPONSORS_SECOND_FACTOR, mfaRequired: true }, 403) : authed
}

/** The 403 a manager of the site's photos gets, with mfaRequired, when the session carries no second factor. */
export const SITE_PHOTOS_SECOND_FACTOR = 'Two-factor sign-in is required to manage the site photos. Set it up in your account security settings.'

/**
 * The people who may manage the site's photos (the routes under /api/admin/site-photos): an LCA admin, the holder of the
 * President seat and the holder of the Media manager seat, whatever their roles, the seats read at each request. The admin
 * is asked for a second factor; the seat holders only while the authenticator switch is on. Anyone else, an observer or
 * officer without a seat included, gets 'Forbidden'.
 */
export async function requireSitePhotosManager(
  request: Request,
  env: Env,
): Promise<AuthedMember | Response> {
  const authed = await requireAuthedMember(request, env)
  if (isResponse(authed)) return authed
  const admin = authed.member.role === 'lca_admin'
  if (!admin && !(await holdsSitePhotoSeat(env.DB, authed.member.id))) return errorResponse('Forbidden', 403)
  if (admin) return secondFactorMissing(request) ?? authed
  return (await seatStepRefusal(request, env)) ? jsonResponse({ error: SITE_PHOTOS_SECOND_FACTOR, mfaRequired: true }, 403) : authed
}

/** The 403 the Secretary-Treasurer seat's holder gets from a route that changes the mail archive's forwarding addresses, which they may only read. */
export const MAIL_ARCHIVE_EDIT_ONLY = 'Only an LCA admin or the President can change the forwarding addresses.'

/**
 * The people who may change the mail archive's forwarding addresses (PUT and DELETE /api/admin/mail-archive/routes): an LCA
 * admin or the holder of the President seat, whatever their role, each under the reader's rule for the second step. Everything requireMailArchiveReader
 * says still holds first (the Secretary-Treasurer seat's holder, who may read, gets MAIL_ARCHIVE_EDIT_ONLY; anyone else 'Forbidden').
 */
export async function requireMailArchiveEditor(
  request: Request,
  env: Env,
): Promise<AuthedMember | Response> {
  const authed = await requireMailArchiveReader(request, env)
  if (isResponse(authed)) return authed
  if (authed.member.role === 'lca_admin' || (await holdsPresidentSeat(env.DB, authed.member.id))) return authed
  return errorResponse(MAIL_ARCHIVE_EDIT_ONLY, 403)
}

/** The 403 the President seat's holder and the Secretary-Treasurer seat's holder get from the route that removes a message, which only an LCA admin may use. */
export const MAIL_ARCHIVE_REMOVE_ONLY = 'Only an LCA admin can remove a message from the mail archive.'

/**
 * The only people who may remove a message from the mail archive (DELETE /api/admin/mail-archive/:id): an LCA admin, by role,
 * with the second sign-in step. Neither the President seat nor the Secretary-Treasurer seat is enough. Everything
 * requireMailArchiveReader says still holds first (no sign-in is 401, a missing second step is its 403 with mfaRequired), so a
 * seat's holder who reads gets MAIL_ARCHIVE_REMOVE_ONLY here, and anyone else 'Forbidden'.
 */
export async function requireMailArchiveRemover(
  request: Request,
  env: Env,
): Promise<AuthedMember | Response> {
  const authed = await requireMailArchiveReader(request, env)
  if (isResponse(authed)) return authed
  if (authed.member.role !== 'lca_admin') return errorResponse(MAIL_ARCHIVE_REMOVE_ONLY, 403)
  return authed
}

/** The 403 for anyone the two mail guards refuse but the second factor's, set in domain/mail/senders.ts. */
export { LIST_MAILERS_ONLY }

/** The 403 the media manager or the president gets, with mfaRequired, when their constant is set and the session carries no second factor; with both unset, as they ship, nobody gets it. */
export const MEDIA_MANAGER_SECOND_FACTOR = 'Two-factor sign-in is required to send group email. Set it up in your account security settings.'

/**
 * The president admitted by either mail guard: the session as it was
 * verified, or, while PRESIDENT_NEEDS_SECOND_FACTOR is set and the session
 * carries no second factor, the 403 with mfaRequired the media manager gets,
 * in the same words. The constant is read here, at each call.
 */
function presidentAdmitted(request: Request, authed: AuthedMember): AuthedMember | Response {
  if (PRESIDENT_NEEDS_SECOND_FACTOR && !hasSecondFactor(request)) {
    return jsonResponse({ error: MEDIA_MANAGER_SECOND_FACTOR, mfaRequired: true }, 403)
  }
  return authed
}

/**
 * Whether the member sends as the media manager: they hold the Media manager
 * seat now (holdsMediaManagerSeat, read at each request), whatever their
 * role, each keeping their own role's rights. The seat is what counts (per
 * decision 52, of Thursday, November 12, 2026, which settled decision 49):
 * an LCA officer or an LCA Observer, whom Admin lets in to read only, sends
 * as the media manager while they hold it. An LCA admin sends as themselves,
 * so the rule answers no for them before the seat is read; requireListMailer
 * answers the president before it asks. The second factor is not read here:
 * the guard asks for it while MEDIA_MANAGER_NEEDS_SECOND_FACTOR is set, and
 * GET /api/me/media-manager answers it apart.
 */
export async function sendsAsMediaManager(db: D1Database, member: { id: string; role: string }): Promise<boolean> {
  if (member.role === 'lca_admin') return false
  return holdsMediaManagerSeat(db, member.id)
}

/**
 * The five News post and site banner handler files (functions/api/admin/posts.ts, posts/[id].ts,
 * posts/[id]/image.ts, announcement.ts and announcement/[id].ts), each change: while MAIL_TOOLS_ON is unset,
 * requireAdmin exactly as before. While it is set (decision 107, decision 17's scope), an LCA admin as requireAdmin
 * admits one, with a second factor and the session verified once, and the holder of the Media manager seat
 * (sendsAsMediaManager, read at each request) whatever their role, with a second factor only while
 * MEDIA_MANAGER_NEEDS_SECOND_FACTOR is set, which ships unset (decision 82). Everyone else gets requireAdmin's own
 * 'Forbidden'. The constants are read here, at each call.
 */
export async function requirePostWriter(
  request: Request,
  env: Env,
): Promise<AuthedMember | Response> {
  if (!MAIL_TOOLS_ON) return requireAdmin(request, env)
  const authed = await requireAuthedMember(request, env)
  if (isResponse(authed)) return authed
  if (authed.member.role === 'lca_admin') return secondFactorMissing(request) ?? authed
  if (await sendsAsMediaManager(env.DB, authed.member)) return mediaManagerAdmitted(request, authed)
  return errorResponse('Forbidden', 403)
}

/**
 * The same five files' reads: while MAIL_TOOLS_ON is unset, requireAdminView exactly as before. While it is set, an
 * LCA admin with a second factor and an LCA Observer or officer as requireAdminView admits them, the observer with no
 * seat read, and the holder of the Media manager seat whatever their role, as requirePostWriter admits them; everyone
 * else gets requireAdmin's own 'Forbidden'.
 */
export async function requirePostReader(
  request: Request,
  env: Env,
): Promise<AuthedMember | Response> {
  if (!MAIL_TOOLS_ON) return requireAdminView(request, env)
  const authed = await requireAuthedMember(request, env)
  if (isResponse(authed)) return authed
  if (authed.member.role === 'lca_admin') return secondFactorMissing(request) ?? authed
  if (isObserver(authed.member)) {
    // The media manager's own reads ask for no code.
    const refusal = await seatStepRefusal(request, env)
    if (!refusal || (await sendsAsMediaManager(env.DB, authed.member))) return authed
    return refusal
  }
  if (await sendsAsMediaManager(env.DB, authed.member)) return mediaManagerAdmitted(request, authed)
  return errorResponse('Forbidden', 403)
}

/**
 * The annual meeting's join details, read and written (functions/api/admin/meeting.ts): an LCA admin with a second
 * factor, the holder of the President seat and, while MAIL_TOOLS_ON is set (as it ships), the holder of the Media manager
 * seat, whatever their role, each read at each request. The admin is held to a second factor as requireAdmin holds them; the two seat holders as the mail
 * guards hold them (PRESIDENT_NEEDS_SECOND_FACTOR and MEDIA_MANAGER_NEEDS_SECOND_FACTOR, both unset as they ship).
 * Everyone else, an observer included, gets 'Forbidden'.
 */
export async function requireMeetingEditor(
  request: Request,
  env: Env,
): Promise<AuthedMember | Response> {
  const authed = await requireAuthedMember(request, env)
  if (isResponse(authed)) return authed
  if (authed.member.role === 'lca_admin') return secondFactorMissing(request) ?? authed
  if (await holdsPresidentSeat(env.DB, authed.member.id)) return presidentAdmitted(request, authed)
  if (MAIL_TOOLS_ON && await holdsMediaManagerSeat(env.DB, authed.member.id)) return mediaManagerAdmitted(request, authed)
  return errorResponse('Forbidden', 403)
}

/** The 403 the seat holder gets from the post guards, with mfaRequired, while MEDIA_MANAGER_NEEDS_SECOND_FACTOR is set and the session has no second factor; unset, as it ships, nobody gets it. */
export const POSTS_SECOND_FACTOR = 'Two-factor sign-in is required to change News posts and site banners. Set it up in your account security settings.'

/** The seat holder admitted by the post guards: the session as verified, or POSTS_SECOND_FACTOR's 403 while MEDIA_MANAGER_NEEDS_SECOND_FACTOR is set and the session has no second factor. */
function mediaManagerAdmitted(request: Request, authed: AuthedMember): AuthedMember | Response {
  if (!MEDIA_MANAGER_NEEDS_SECOND_FACTOR || hasSecondFactor(request)) return authed
  return jsonResponse({ error: POSTS_SECOND_FACTOR, mfaRequired: true }, 403)
}

/**
 * Adding, editing and removing governance documents (bylaws, rules,
 * amendments, minutes, treasurer's reports): an LCA admin, and the holders of
 * the President and Secretary-Treasurer seats whatever their role. The admin
 * is asked for a second factor, and the seats while the authenticator switch
 * is on. An LCA Observer or officer reads them
 * like anyone else.
 */
export async function requireGovernanceEditor(
  request: Request,
  env: Env,
): Promise<AuthedMember | Response> {
  const authed = await requireAuthedMember(request, env)
  if (authed instanceof Response) return authed
  if (authed.member.role === 'lca_admin') return secondFactorMissing(request) ?? authed
  if (!(await holdsDocumentsSeat(env.DB, authed.member.id))) return errorResponse('Forbidden', 403)
  return (await seatStepRefusal(request, env)) ?? authed
}

/** Admin read access: admins (with 2FA) or observers. */
export async function requireAdminView(
  request: Request,
  env: Env,
): Promise<AuthedMember | Response> {
  const authed = await requireAuthedMember(request, env)
  if (authed instanceof Response) return authed
  if (isObserver(authed.member)) return (await seatStepRefusal(request, env)) ?? authed
  return requireAdmin(request, env)
}

/**
 * An Observer or Officer's read of one club or event: as that role, or, while the authenticator switch still asks them,
 * as whatever else they are (the club's rep, its region's representative, the event's director).
 */
async function observerView(request: Request, env: Env, authed: AuthedMember, own: () => Promise<AuthedMember | Response>): Promise<AuthedMember | Response> {
  const refusal = await seatStepRefusal(request, env)
  if (!refusal) return authed
  const mine = await own()
  return mine instanceof Response ? refusal : { ...mine, member: { ...mine.member, role: 'member' } }
}

/** Read access to one club's management view. */
export async function requireClubView(
  request: Request,
  env: Env,
  clubId: string,
): Promise<AuthedMember | Response> {
  const authed = await requireAuthedMember(request, env)
  if (authed instanceof Response) return authed
  if (isObserver(authed.member)) return observerView(request, env, authed, () => requireClubRep(request, env, clubId))
  return requireClubRep(request, env, clubId)
}

/** Read access to one tournament's management view. */
export async function requireTournamentView(
  request: Request,
  env: Env,
  tournamentId: string,
): Promise<AuthedMember | Response> {
  const authed = await requireAuthedMember(request, env)
  if (authed instanceof Response) return authed
  if (isObserver(authed.member)) return observerView(request, env, authed, () => requireTournamentManager(request, env, tournamentId))
  return requireTournamentManager(request, env, tournamentId)
}

/** Roles that may read the member directory, besides lca_admin. */
const DIRECTORY_ROLES: MemberRole[] = ['lca_officer', 'lca_observer']

/**
 * Roles that look one person up by name (GET /api/admin/members?find=) and no longer read the list. To put a role
 * back on the full list, move it up to DIRECTORY_ROLES.
 */
export const NAME_SEARCH_ROLES: MemberRole[] = ['lca_auditor', 'club_rep', 'tournament_director']

/**
 * Read access to the member directory: the whole list, a page at a time, and the lookup by email.
 *
 * LCA admins and the two view-only roles alone. The auditor, a club's rep and the tournament_director role look a
 * person up by name instead (requireNameSearch below).
 *
 * lca_admin keeps the full requireAdmin treatment, MFA included.
 *
 * MFA is deliberately NOT required of the other roles. It guards the admin
 * endpoints because those change roles, delete accounts and send mail to
 * every member; this one is read only. Every write to a member still goes
 * through requireAdmin.
 */
export async function requireMemberDirectory(
  request: Request,
  env: Env,
): Promise<AuthedMember | Response> {
  const authed = await requireAuthedMember(request, env)
  if (authed instanceof Response) return authed

  // Admins go the long way round so the MFA requirement still applies to them.
  if (authed.member.role === 'lca_admin') return requireAdmin(request, env)
  if (isObserver(authed.member)) return (await seatStepRefusal(request, env)) ?? authed
  if (DIRECTORY_ROLES.includes(authed.member.role as MemberRole)) return authed

  return errorResponse('Forbidden', 403)
}

/**
 * The member list: requireMemberDirectory, and the Secretary-Treasurer seat's holder whatever their role. `seat` says
 * the seat is what let them in. Only an LCA admin is asked for a second factor, by requireMemberDirectory, and the
 * seat's holder while the authenticator switch is on.
 */
export async function requireMemberList(
  request: Request,
  env: Env,
): Promise<(AuthedMember & { seat: boolean }) | Response> {
  const authed = await requireAuthedMember(request, env)
  if (authed instanceof Response) return authed
  if (authed.member.role !== 'lca_admin' && (await holdsSecretaryTreasurerSeat(env.DB, authed.member.id))) {
    return (await seatStepRefusal(request, env)) ?? { ...authed, seat: true }
  }
  const listed = await requireMemberDirectory(request, env)
  return listed instanceof Response ? listed : { ...listed, seat: false }
}

/**
 * Who may look one person up by name: the roles in NAME_SEARCH_ROLES, and everyone who may read the member list, who
 * could read the same from it.
 */
export async function requireNameSearch(
  request: Request,
  env: Env,
): Promise<AuthedMember | Response> {
  const authed = await requireAuthedMember(request, env)
  if (authed instanceof Response) return authed
  if (NAME_SEARCH_ROLES.includes(authed.member.role as MemberRole)) return authed
  return requireMemberList(request, env)
}

export async function requireClubRep(
  request: Request,
  env: Env,
  clubId: string,
): Promise<AuthedMember | Response> {
  const authed = await requireAuthedMember(request, env)
  if (authed instanceof Response) return authed

  // Admins, the club's own rep, and the regional representative whose seat
  // covers the club's region.
  const { canManageClub } = await import('./admin/permissions')
  if (await canManageClub(env.DB, authed.member, clubId)) return adminStepMissing(request, authed.member) ?? authed

  return errorResponse('Forbidden', 403)
}

/** Downloading the member list: an LCA admin, with a second factor, and the Secretary-Treasurer seat's holder. */
export async function requireMemberExport(
  request: Request,
  env: Env,
): Promise<AuthedMember | Response> {
  const authed = await requireAuthedMember(request, env)
  if (authed instanceof Response) return authed
  if (authed.member.role === 'lca_admin') return secondFactorMissing(request) ?? authed
  if (!(await holdsSecretaryTreasurerSeat(env.DB, authed.member.id))) return errorResponse('Forbidden', 403)
  return (await seatStepRefusal(request, env)) ?? authed
}

export async function requireTournamentManager(
  request: Request,
  env: Env,
  tournamentId: string,
): Promise<AuthedMember | Response> {
  const authed = await requireAuthedMember(request, env)
  if (authed instanceof Response) return authed

  const { canManageTournament } = await import('./admin/permissions')
  const allowed = await canManageTournament(
    env.DB,
    authed.member,
    tournamentId,
  )
  if (!allowed) {
    return errorResponse('Forbidden', 403)
  }

  return adminStepMissing(request, authed.member) ?? authed
}

// ── Board seats ──────────────────────────────────────────────────
//
// Board access is a GRANT on top of an account, never an account type. It
// lives in board_seat_assignments, so members.role — and everything attached
// to the member's identity — is untouched when a term starts or ends.

/** Seat ids the member currently holds. Empty for almost everyone. A retired seat is nobody's, whatever its terms say. */
export async function getActiveSeatIds(
  db: D1Database,
  memberId: string,
): Promise<string[]> {
  const { results } = await db
    .prepare(
      `SELECT a.seat_id FROM board_seat_assignments a
         JOIN board_members s ON s.id = a.seat_id
        WHERE a.member_id = ?1 AND a.ended_at IS NULL AND s.is_active = 1`,
    )
    .bind(memberId)
    .all<{ seat_id: string }>()

  return (results ?? []).map((r) => r.seat_id)
}

export interface SeatAccess extends AuthedMember {
  isAdmin: boolean
  /** Reads every seat without holding it. */
  isObserver: boolean
  /** Seat ids this caller may read. Admins get every active seat, as does the President. */
  seatIds: string[]
  /** Seat ids this caller may reply and add notes on: their own, and every seat for an admin and the President. */
  replySeatIds: string[]
  /** Seat ids this caller may delete from: their own, and every seat for an admin. */
  deleteSeatIds: string[]
  /** Whether the general inbox (messages sent to no seat) is theirs to read and answer. */
  general: boolean
  /** Whether they may answer it: everyone who reads it but a role that only reads. */
  replyGeneral: boolean
  /** The authenticator switch is holding back part of what they would read, for want of their code. */
  needsSecondStep: boolean
}

/**
 * Passes if the caller is an lca_admin (who sees every seat's messages and the
 * general inbox), or currently holds a seat. Access ends the moment the term
 * does: `ended_at IS NULL` is the whole revocation mechanism.
 *
 * A holder reads, answers and deletes their own seat's messages. The President
 * also reads and answers every seat's, and the President and the
 * Secretary-Treasurer the general inbox (while the authenticator switch is on,
 * those ask for the code, and without it the holder keeps their own inbox);
 * neither deletes anything that is not
 * their own seat's.
 *
 * Called with a seatRef it gates one seat. Called without, it returns the
 * caller's readable seats for an inbox listing.
 */
export async function requireSeatAccess(
  request: Request,
  env: Env,
  seatRef?: string,
): Promise<SeatAccess | Response> {
  const authed = await requireAuthedMember(request, env)
  if (authed instanceof Response) return authed

  const step = adminStepMissing(request, authed.member)
  if (step) return step
  const everySeat = async () =>
    ((await env.DB.prepare(`SELECT id FROM board_members WHERE is_active = 1`).all<{ id: string }>()).results ?? []).map((r) => r.id)

  if (authed.member.role === 'lca_admin') {
    const all = await everySeat()
    return { ...authed, isAdmin: true, isObserver: false, seatIds: all, replySeatIds: all, replyGeneral: true, deleteSeatIds: all, general: true, needsSecondStep: false }
  }

  const own = await getActiveSeatIds(env.DB, authed.member.id)
  const president = own.length > 0 && (await holdsPresidentSeat(env.DB, authed.member.id))
  const treasurer = own.length > 0 && (await holdsSecretaryTreasurerSeat(env.DB, authed.member.id))
  const observer = isObserver(authed.member)
  // While the authenticator switch asks them, their own seat's inbox stays open and the rest waits for the code.
  const refusal = president || treasurer || observer ? await seatStepRefusal(request, env) : null

  const seatIds = !refusal && (president || observer) ? await everySeat() : own
  const general = !refusal && (president || treasurer || observer)

  if (seatIds.length === 0 && !general) return refusal ?? errorResponse('Forbidden', 403)

  if (seatRef) {
    const seat = await env.DB.prepare(
      `SELECT id FROM board_members
        WHERE is_active = 1 AND (slug = ?1 OR id = ?1)`,
    )
      .bind(seatRef)
      .first<{ id: string }>()

    if (!seat || !seatIds.includes(seat.id)) {
      return errorResponse('Forbidden', 403)
    }
  }

  return {
    ...authed,
    isAdmin: false,
    isObserver: observer,
    seatIds,
    replySeatIds: !refusal && president ? seatIds : own,
    replyGeneral: !refusal && (president || treasurer),
    deleteSeatIds: own,
    general,
    needsSecondStep: !!refusal,
  }
}

export function isResponse(value: unknown): value is Response {
  return value instanceof Response
}

export function parseRole(value: string): MemberRole | null {
  return isMemberRole(value) ? value : null
}