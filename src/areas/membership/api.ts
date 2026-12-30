// src/areas/membership/api.ts
//
// The membership area's calls to the site's API: the signed-in member,
// what they may create and their request for a payout account, joining and
// renewing, donations, the US Chess rating lookup, and the admin member
// list and export.
//
// Moved whole from src/lib/api.ts by scripts/split-api.ts, following
// scripts/moves/api-split.json. src/lib/api.ts re-exports everything here,
// so pages and components may keep importing from '@/lib/api'. A type
// another area owns is imported from that area's api.ts, never from
// '@/lib/api', which re-exports this file. The calls added since the split,
// getTournamentCreation and requestPayoutAccount, the four a link in
// optional email opens its page with, and adminDeleteMemberStep, are listed
// with their types in test/unit/fixtures/api-added-since-split.json.

// Types only: a runtime import of the contracts would bring zod into the site
// bundle, which npm run check:bundle refuses.
import type { EmailChoicesResponse, PayoutRequestResponse, TournamentCreationResponse, UnsubscribeLinkResponse, UnsubscribeResponse } from '@domain/contracts'
import { authHeaders, handleResponse } from '@/lib/http'
import type { ApiRegistration } from '@/areas/registration/api'
import type { ApiChild } from '@/areas/households/api'

export interface ApiMember {
  id: string
  email: string
  full_name: string
  uscf_id: string | null
  uscf_rating: number | null
  uscf_rating_updated_at: string | null
  membership_status: 'active' | 'expired' | 'none'
  membership_expiry: string | null
  /** 'family' for a family membership; null if never bought. */
  membership_type?: string | null
  /** The guardian's member id when this row is a guardian's child, such as a child covered by a family membership; null or absent otherwise. */
  guardian_id?: string | null
  /** US Chess membership expiry, from the nightly sync. */
  uscf_expiration?: string | null
  /** The name in two parts; null until it is split. */
  first_name?: string | null
  last_name?: string | null
  /** 'auto', 'check' or 'confirmed'; null until the name is split. */
  name_check?: 'auto' | 'check' | 'confirmed' | null
  role: string
  club_id: string | null
  created_at: string
}

export async function syncMember(): Promise<ApiMember> {
  const response = await fetch('/api/me', {
    method: 'POST',
    headers: await authHeaders(),
  })
  const data = await handleResponse<{ member: ApiMember }>(response)
  return data.member
}

export async function getMe(): Promise<{
  member: ApiMember
  registrations: ApiRegistration[]
  directedTournaments: ApiDirectedTournament[]
  children?: ApiChild[]
  /** The person's own open requests to be a club's rep, sent only while there is one. */
  repRequests?: Array<{ clubName: string; askedOn: string }>
}> {
  const response = await fetch('/api/me', {
    headers: await authHeaders(),
  })
  return handleResponse(response)
}

export interface ApiDirectedTournament {
  id: string
  name: string
  date: string
  status: string
}

/**
 * What GET /api/me/tournament-creation answers the signed-in member
 * (tournamentCreationResponseSchema in domain/contracts/me.ts): their grant;
 * canCreate, whether they may create an LCA-run event, one with no club;
 * canChargeFees, whether they may set an entry fee above $0; and clubId,
 * the club they run as its club rep, null for everyone else.
 */
export type ApiTournamentCreation = TournamentCreationResponse

/** What the signed-in member may create, as the server reads their grant at this request. */
export async function getTournamentCreation(): Promise<ApiTournamentCreation> {
  const response = await fetch('/api/me/tournament-creation', {
    headers: await authHeaders(),
  })
  return handleResponse(response)
}

/**
 * What POST /api/me/payout-request answers (payoutRequestResponseSchema in
 * domain/contracts/me.ts): the member's open payout request, by its id,
 * kind and status, never its number, and whether this request opened it.
 */
export type ApiPayoutRequest = PayoutRequestResponse

/**
 * Asks LCA for a payout account, naming the event the request is about when
 * there is one. A member has one request open at a time: asking again
 * answers the open one, with created false.
 */
export async function requestPayoutAccount(tournamentId?: string | null): Promise<ApiPayoutRequest> {
  const response = await fetch('/api/me/payout-request', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify({ tournamentId }),
  })
  return handleResponse(response)
}

/**
 * What GET /api/admin/members returns as a list or a page. Everything an admin
 * alone can see is optional here, and the members table reads those only under
 * isAdmin.
 */
export interface ApiAdminMember
  extends Pick<ApiMember, 'id' | 'email' | 'full_name' | 'uscf_id' | 'membership_status' | 'membership_expiry'> {
  role?: string
  club_id?: string | null
  club_name?: string | null
  /** Set on a child's profile: the member who manages it. */
  guardian_id?: string | null
  uscf_rating?: number | null
  uscf_rating_updated_at?: string | null
  created_at?: string
}

export async function updateMe(body: {
  fullName?: string
  /** The two parts, which win over fullName when sent. */
  firstName?: string
  lastName?: string
  uscfId?: string | null
}): Promise<ApiMember> {
  const response = await fetch('/api/me', {
    method: 'PATCH',
    headers: await authHeaders(),
    body: JSON.stringify(body),
  })
  const data = await handleResponse<{ member: ApiMember }>(response)
  return data.member
}

export async function lookupUscfRating(uscfId: string): Promise<{
  uscfId: string
  rating: number | null
  name?: string | null
  upstreamUnavailable?: boolean
}> {
  const response = await fetch(
    `/api/uscf/lookup?id=${encodeURIComponent(uscfId)}`,
  )
  // 503 = US Chess unreachable: degrade to "no prefill" rather than throwing,
  // matching how the manage page treats an unavailable lookup.
  if (response.status === 503) {
    return { uscfId, rating: null, name: null, upstreamUnavailable: true }
  }
  const data = await handleResponse<{
    upstreamUnavailable: boolean
    player: { rating: number | null; fullName: string | null } | null
  }>(response)
  return {
    uscfId,
    rating: data.player?.rating ?? null,
    name: data.player?.fullName ?? null,
    upstreamUnavailable: data.upstreamUnavailable,
  }
}

// --- Admin API ---

export async function adminGetMembers(): Promise<ApiAdminMember[]> {
  const response = await fetch('/api/admin/members', {
    headers: await authHeaders(),
  })
  const data = await handleResponse<{ members: ApiAdminMember[] }>(response)
  return data.members
}

/** One page of members as GET /api/admin/members answers it when asked for a page (the paging plan). */
export interface ApiAdminMembersPage {
  members: ApiAdminMember[]
  total: number
  all: number
  unclaimed: number
  nextOffset: number | null
}

/**
 * Members found by the server (GET /api/admin/members with a search or a lookup): those whose name or email holds `q`
 * (and their US Chess ID, unless `match` is 'name-email'), or whose email is one of `emails`, a page at a time. With
 * neither, the members `filter` names: 'active', 'unclaimed' (no name yet) or 'all', the default. Matched with the same
 * rules the pages used on the whole list.
 */
export async function adminFindMembers(find: {
  filter?: 'active' | 'all' | 'unclaimed'
  q?: string
  emails?: readonly string[]
  match?: 'all' | 'name-email'
  limit?: number
  offset?: number
}): Promise<ApiAdminMembersPage> {
  const params = new URLSearchParams()
  if (find.filter) params.set('filter', find.filter)
  if (find.q !== undefined) params.set('q', find.q)
  if (find.emails) params.set('emails', find.emails.join(','))
  if (find.match) params.set('match', find.match)
  params.set('limit', String(find.limit ?? 50))
  if (find.offset) params.set('offset', String(find.offset))
  const response = await fetch(`/api/admin/members?${params}`, {
    headers: await authHeaders(),
  })
  return handleResponse<ApiAdminMembersPage>(response)
}

/**
 * One person looked up by name (GET /api/admin/members?find=): the few who match, with their US Chess ID and
 * membership, and no address; `more` when more match than were answered. Children are never answered.
 */
export async function adminLookUpByName(name: string): Promise<{ members: ApiMemberFound[]; more: boolean }> {
  const response = await fetch(`/api/admin/members?${new URLSearchParams({ find: name })}`, {
    headers: await authHeaders(),
  })
  return handleResponse(response)
}

/** One person as the name lookup answers them: the server's shape, memberFoundSchema in domain/contracts/members.ts. */
export interface ApiMemberFound {
  id: string
  full_name: string
  uscf_id: string | null
  membership_status: string
  membership_expiry: string | null
}

/** Sets a member's name: one line, which the server splits, or the two parts, which it keeps as confirmed. */
export async function adminUpdateMemberName(
  memberId: string,
  name: string | { firstName: string; lastName: string },
): Promise<ApiMember> {
  const response = await fetch(`/api/admin/members/${memberId}/name`, {
    method: 'PATCH',
    headers: await authHeaders(),
    body: JSON.stringify(typeof name === 'string' ? { fullName: name } : name),
  })
  const data = await handleResponse<{ member: ApiMember }>(response)
  return data.member
}

export async function adminUpdateMemberRole(
  memberId: string,
  role: string,
): Promise<ApiMember> {
  const response = await fetch(`/api/admin/members/${memberId}/role`, {
    method: 'PATCH',
    headers: await authHeaders(),
    body: JSON.stringify({ role }),
  })
  const data = await handleResponse<{ member: ApiMember }>(response)
  return data.member
}

export async function adminUpdateMemberClub(
  memberId: string,
  clubId: string | null,
): Promise<ApiMember> {
  const response = await fetch(`/api/admin/members/${memberId}/club`, {
    method: 'PATCH',
    headers: await authHeaders(),
    body: JSON.stringify({ clubId }),
  })
  const data = await handleResponse<{ member: ApiMember }>(response)
  return data.member
}

export async function adminUpdateMemberMembership(
  memberId: string,
  body: { membershipStatus?: string; membershipExpiry?: string | null },
): Promise<ApiMember> {
  const response = await fetch(`/api/admin/members/${memberId}/membership`, {
    method: 'PATCH',
    headers: await authHeaders(),
    body: JSON.stringify(body),
  })
  const data = await handleResponse<{ member: ApiMember }>(response)
  return data.member
}

export async function createMembershipCheckout(tier: string, extra?: { childId?: string; confirmed?: boolean }): Promise<{
  paymentId: string
  tier: string
  amount: number
  paymentUrl: string
  successUrl: string
}> {
  const response = await fetch('/api/membership/checkout', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify({ tier, ...extra }),
  })
  return handleResponse(response)
}

/**
 * Checks one payment, or with no id the member's latest membership payment,
 * so the profile can answer "what is going on?" from any device. The answer's
 * shape, and the words for each state, live in paymentState.ts: the barrel
 * '@/lib/api' exports exactly what it did before the split (api-exports.test.ts).
 */
export async function confirmMembership(paymentId?: string | null): Promise<{
  member: ApiMember
  tier?: string | null
  paymentId?: string
  /** When the payment was started, as the database stores it (UTC, "YYYY-MM-DD HH:MM:SS"). */
  startedAt?: string
  /** 'paid' is the only state in which the membership is active; the rest say nothing was charged, or that the answer is not in yet. */
  paymentState: 'paid' | 'processing' | 'open' | 'expired' | 'unknown' | 'none'
  /** The Stripe page to finish paying on, only while the checkout is still open. */
  paymentUrl?: string
  /** Set when the payment is for a child of the signed-in parent. */
  child?: { id: string; fullName: string; membershipExpiry?: string | null }
  alreadyConfirmed?: boolean
  pending?: boolean
}> {
  const response = await fetch('/api/membership/confirm', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(paymentId ? { paymentId } : {}),
  })
  return handleResponse(response)
}

export async function createDonationCheckout(
  amount: number,
  options?: { returnTo?: 'give' },
): Promise<{ paymentId: string; paymentUrl: string }> {
  // Anyone may donate, but sending the session lets the server attribute the
  // payment to a signed-in member. The client no longer states who it is:
  // the server reads that from the token.
  const response = await fetch('/api/donations/checkout', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(options?.returnTo ? { amount, returnTo: options.returnTo } : { amount }),
  })
  return handleResponse(response)
}

/**
 * "Am I a member?": asks for the answer to be emailed to the address typed.
 * The server gives the same words for every address; only a member's own
 * mailbox is told the answer. Throws the server's words for a bad address or
 * a connection that has asked too often.
 */
export async function askMembershipByEmail(email: string): Promise<{ message: string }> {
  const response = await fetch('/api/membership/status-email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  })
  return handleResponse(response)
}

export async function adminDeleteMember(memberId: string): Promise<void> {
  const response = await fetch(`/api/admin/members/${memberId}`, {
    method: 'DELETE',
    headers: await authHeaders(),
  })
  return handleResponse(response)
}

/**
 * One step of Admin's member delete (decision 95): what DELETE
 * /api/admin/members/:id answered. 'done' is a delete or a turn off that went
 * through; 'refused' is a 409, with the list (Blockers) and its fingerprint
 * when there is something to choose, or the words alone. The shapes are
 * MemberDeleteDone and MemberDeleteRefusal in domain/membership/memberDelete.ts;
 * this module imports only the contracts from domain, so the page names the
 * list's type when it calls.
 */
export type ApiMemberDeleteStep<Blockers = unknown> =
  | { kind: 'done'; result: { success: true; authDeleted: boolean; turnedOff?: true } }
  | { kind: 'refused'; refusal: { error: string; blockers?: Blockers; fingerprint?: string }; status: number }

/**
 * Deletes a member, or answers what stands in the way. With no body it is
 * the first try; with { fingerprint, choices } or { fingerprint, turnOff }
 * (MemberDeleteRequest) it sends the admin's choices from the dialog. A 409
 * is answered, not thrown, since its body holds the list; any other failure
 * throws ApiError.
 */
export async function adminDeleteMemberStep<Blockers = unknown>(
  memberId: string,
  body?: { fingerprint: string; choices: object } | { fingerprint: string; turnOff: true },
): Promise<ApiMemberDeleteStep<Blockers>> {
  const response = await fetch(`/api/admin/members/${memberId}`, {
    method: 'DELETE',
    headers: await authHeaders(),
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  if (response.status === 409) {
    type Body = { error?: unknown; blockers?: Blockers; fingerprint?: unknown } | null
    let data: Body
    try {
      data = (await response.json()) as Body
    } catch {
      data = null
    }
    const error = typeof data?.error === 'string' && data.error ? data.error : `Request failed (${response.status})`
    const refusal = data?.blockers && typeof data.fingerprint === 'string'
      ? { error, blockers: data.blockers, fingerprint: data.fingerprint }
      : { error }
    return { kind: 'refused', refusal, status: response.status }
  }
  return { kind: 'done', result: await handleResponse<{ success: true; authDeleted: boolean; turnedOff?: true }>(response) }
}

// ── Member export (admins and observers) ───────────────────────────────────

export interface MemberExportOptions {
  type: 'emails' | 'full'
  who: 'all' | 'current' | 'lapsed'
  children?: boolean
}

function exportQuery(o: MemberExportOptions, extra = ''): string {
  return `type=${o.type}&who=${o.who}${o.children ? '&children=1' : ''}${extra}`
}

/** The CSV as a file to save, with how many rows it holds. */
export async function adminExportMembers(o: MemberExportOptions): Promise<{ blob: Blob; filename: string; count: number }> {
  const response = await fetch(`/api/admin/members/export?${exportQuery(o)}`, { headers: await authHeaders() })
  if (!response.ok) await handleResponse(response)
  const name = /filename="([^"]+)"/.exec(response.headers.get('Content-Disposition') ?? '')?.[1] ?? 'lca-members.csv'
  return { blob: await response.blob(), filename: name, count: Number(response.headers.get('X-Row-Count') ?? 0) }
}

/** Just the email addresses, one per line, for pasting into an email's BCC. */
export async function adminExportEmailList(o: MemberExportOptions): Promise<string[]> {
  const response = await fetch(`/api/admin/members/export?${exportQuery({ ...o, type: 'emails' }, '&format=list')}`, { headers: await authHeaders() })
  if (!response.ok) await handleResponse(response)
  return (await response.text()).split('\n').filter(Boolean)
}

// ── A member's email choices, from a link in optional email (WS16 step 5) ──
// The unsubscribe page and the email preferences page call these. Both
// endpoints are public and signed: the person and the list come from the
// token alone, so no call here sends a sign-in header, even for a person who
// is signed in, and the token goes to these two endpoints and nowhere else.
// A link that does not open answers 404 "This link isn't working.".

/** What GET /api/mail/unsubscribe/:token answers a request that asks for JSON: the list's name (unsubscribeLinkResponseSchema). */
export type ApiUnsubscribeLink = UnsubscribeLinkResponse

/** What POST /api/mail/unsubscribe/:token answers: done, the list's name and a preferences token to link on with (unsubscribeResponseSchema). */
export type ApiUnsubscribed = UnsubscribeResponse

/** What GET and PATCH /api/mail/preferences/:token answer: the masked address, each list on or off, and the stop-all (emailChoicesResponseSchema). */
export type ApiEmailChoices = EmailChoicesResponse

/** The list an unsubscribe link leaves, read with the GET that asks for JSON, which changes nothing. */
export async function unsubscribeLinkStatus(token: string): Promise<ApiUnsubscribeLink> {
  const response = await fetch(`/api/mail/unsubscribe/${encodeURIComponent(token)}`, {
    headers: { Accept: 'application/json' },
  })
  return handleResponse(response)
}

/** The unsubscribe page's one press: the one-click unsubscribe, sent with an empty JSON body. */
export async function unsubscribeByLink(token: string): Promise<ApiUnsubscribed> {
  const response = await fetch(`/api/mail/unsubscribe/${encodeURIComponent(token)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: '{}',
  })
  return handleResponse(response)
}

/** The person's email choices, as the preferences page shows them. */
export async function getEmailChoices(token: string): Promise<ApiEmailChoices> {
  const response = await fetch(`/api/mail/preferences/${encodeURIComponent(token)}`, {
    headers: { Accept: 'application/json' },
  })
  return handleResponse(response)
}

/** Saves a change to the person's choices: lists turned on or off by id, and the stop-all. Answers the choices as saved. */
export async function saveEmailChoices(token: string, change: { lists?: Record<string, boolean>; optionalOff?: boolean }): Promise<ApiEmailChoices> {
  const response = await fetch(`/api/mail/preferences/${encodeURIComponent(token)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(change),
  })
  return handleResponse(response)
}
