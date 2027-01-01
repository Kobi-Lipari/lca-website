// src/areas/registration/api.ts
//
// The registration area's calls to the site's API: entries (one player, a
// family or a walk-in), byes, paying, the waitlist, reminders and the
// registration settings.
//
// Moved whole from src/lib/api.ts by scripts/split-api.ts, following
// scripts/moves/api-split.json. src/lib/api.ts re-exports everything here,
// so pages and components may keep importing from '@/lib/api'. A type
// another area owns is imported from that area's api.ts, never from
// '@/lib/api', which re-exports this file.

import { authHeaders, handleResponse } from '@/lib/http'

export interface ApiRegistration {
  id: string
  tournament_id: string
  member_id: string
  section: string
  payment_status: 'paid' | 'pending' | 'refunded'
  registered_at: string
  tournament_name?: string
  tournament_date?: string
  tournament_location?: string
  /** Present only when the entry's event was cancelled, with when. */
  cancelled_at?: string
  /** Who the entry is for — set when it may be one of the member's children. */
  player_name?: string
  is_child_entry?: number
  withdrawn_at?: string | null
  waitlisted_at?: string | null
  /** The amount of the entry's payment in dollars, null when it has none (decision 126; GET /api/me only). */
  payment_amount?: number | null
  /** When entry closes: the event's own, else its registration deadline. */
  registration_closes_at?: string | null
  /** The event's last day, null for a one-day event. */
  tournament_end_date?: string | null
  /** Whether the event is rated, 1 or 0 as stored; null when unknown. */
  tournament_is_rated?: number | null
  /** Round 1 of the entry's schedule as the setup wrote it, "2026-10-24 10:00" or the date alone. */
  first_round_at?: string | null
  /** When the player checked in; null before. */
  checked_in_at?: string | null
  /** On a day of the event: the latest posted round, with board and color (both null for a bye). GET /api/me only. */
  current_pairing?: { round: number; board: number | null; color: 'white' | 'black' | null } | null
  /** The player's points once the event is over, null when the site holds no games. GET /api/me only. */
  my_score?: number | null
}

export interface ApiMyRegistration {
  id: string
  tournament_id: string
  member_id: string
  section: string
  payment_status: string
  bye_rounds: number[]
  registered_at: string
  withdrawn_at?: string | null
  checked_in_at?: string | null
  waitlisted_at?: string | null
  /** Grade range the player confirmed, "min-max" (K = 0). */
  grade?: string | null
  /** In dollars, from the entry's payment row; given while the entry is unpaid. */
  payment_amount?: number
}

export async function createRegistration(
  tournamentId: string,
  section: string,
  byeRounds: number[] = [],
  extra: { gradeRange?: string | null; waitlist?: boolean } = {},
): Promise<{
  registration: ApiRegistration & { waitlisted?: boolean }
  payment?: { id: string; amount: number; status: string }
  paymentUrl: string | null
  message: string
  warnings?: string[]
}> {
  const response = await fetch('/api/registrations', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify({ tournamentId, section, byeRounds, gradeRange: extra.gradeRange ?? undefined, waitlist: extra.waitlist || undefined }),
  })
  return handleResponse(response)
}

/** Director: move a waitlisted player into the event. */
export async function offerWaitlistSpot(
  tournamentId: string,
  registrationId: string,
): Promise<{ success: boolean; amount: number }> {
  const response = await fetch(`/api/admin/tournaments/${tournamentId}/waitlist`, {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify({ registrationId }),
  })
  return handleResponse(response)
}

/** Register several players (you and/or your children) in one checkout. */
export async function createBatchRegistration(
  tournamentId: string,
  entries: Array<{ memberId?: string; section: string; byeRounds?: number[]; gradeRange?: string | null }>,
): Promise<{
  registrations: Array<{ id: string; memberId: string; section: string; amount: number; paymentStatus: string }>
  total: number
  paymentUrl: string | null
  message: string
}> {
  const response = await fetch('/api/registrations/batch', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify({ tournamentId, entries }),
  })
  return handleResponse(response)
}

export interface UpdateRegistrationResult {
  registration: ApiMyRegistration
  feeNote: string | null
}

export async function updateRegistration(
  registrationId: string,
  body: {
    byeRounds?: number[]
    section?: string
    /** With a section change by the player or their parent (changeSection): the grade range ticked for the new section. */
    gradeRange?: string | null
    paymentStatus?: 'paid' | 'pending' | 'refunded'
    withdrawn?: boolean
    checkedIn?: boolean
  },
): Promise<UpdateRegistrationResult> {
  const response = await fetch(`/api/registrations/${registrationId}`, {
    method: 'PATCH',
    headers: await authHeaders(),
    body: JSON.stringify(body),
  })
  return handleResponse<UpdateRegistrationResult>(response)
}

export async function updateRegistrationByes(
  registrationId: string,
  byeRounds: number[],
): Promise<void> {
  await updateRegistration(registrationId, { byeRounds })
}

export async function payRegistration(
  registrationId: string,
): Promise<{ paymentUrl: string }> {
  const response = await fetch(`/api/registrations/${registrationId}/pay`, {
    method: 'POST',
    headers: await authHeaders(),
  })
  return handleResponse(response)
}

export async function adminAddWalkIn(
  tournamentId: string,
  body: {
    fullName: string
    uscfId?: string | null
    uscfRating?: number | null
    section: string
    markPaid?: boolean
    /** Check the player in as the entry is made (the walkInCheckIn switch); left out, the entry is not checked in. */
    checkIn?: boolean
  },
): Promise<{ registration: ApiRegistration; guestId: string }> {
  const response = await fetch(`/api/admin/tournaments/${tournamentId}/walk-ins`, {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(body),
  })
  return handleResponse(response)
}

// ── Tournament reminders ─────────────────────────────────────────

export async function getTournamentReminderStatus(
  tournamentId: string,
): Promise<{ opted_in: boolean }> {
  const response = await fetch(`/api/tournaments/${tournamentId}/remind`, {
    headers: await authHeaders(),
  })
  return handleResponse(response)
}

export async function optInTournamentReminder(
  tournamentId: string,
): Promise<void> {
  const response = await fetch(`/api/tournaments/${tournamentId}/remind`, {
    method: 'POST',
    headers: await authHeaders(),
  })
  return handleResponse(response)
}

export async function optOutTournamentReminder(
  tournamentId: string,
): Promise<void> {
  const response = await fetch(`/api/tournaments/${tournamentId}/remind`, {
    method: 'DELETE',
    headers: await authHeaders(),
  })
  return handleResponse(response)
}

export async function updateTournamentRegistration(
  tournamentId: string,
  data: {
    registration_status?: 'draft' | 'open' | 'closed'
    registration_opens_at?: string | null
    reminder_1_days_before?: number
    reminder_1_enabled?: boolean
    reminder_2_days_before?: number
    reminder_2_enabled?: boolean
  },
): Promise<void> {
  const response = await fetch(
    `/api/admin/tournaments/${tournamentId}/registration`,
    {
      method: 'PATCH',
      headers: await authHeaders(),
      body: JSON.stringify(data),
    },
  )
  return handleResponse(response)
}

// ── The household checkout (WS06, householdCheckout) ────────────────────────

/** One player of a household order. The server reads no price from it. */
export interface HouseholdPlayerRequest {
  /** Left out for the signed-in member. */
  memberId?: string
  section: string
  byeRounds?: number[]
  gradeRange?: string | null
  /** The payer is 65 or older, as the membership page asks it. */
  senior?: boolean
  /** The payer is a student under 18 (joinAndEnter). */
  student?: boolean
}

/** What POST /api/registrations/household answers (householdCheckoutResponseSchema). */
export interface ApiHouseholdOrderAnswer {
  orderId: string
  /** Integer cents. */
  totalCents: number
  status: 'pending' | 'paid' | 'review' | 'expired' | 'cancelled' | 'released'
  paymentUrl: string | null
  /** What to tell the payer while the order is held in review. */
  message: string | null
}

export interface ApiHouseholdOrder extends ApiHouseholdOrderAnswer {
  lines: Array<{ kind: 'entry' | 'membership' | 'family_covered'; memberId: string | null; label: string; amountCents: number }>
}

/** Starts one checkout for a household. The same idempotency key from the same payer answers the same order. */
export async function startHouseholdCheckout(body: {
  tournamentId: string
  idempotencyKey: string
  players: HouseholdPlayerRequest[]
  prefer?: 'family' | 'separate'
  childrenConfirmed?: boolean
}): Promise<ApiHouseholdOrderAnswer> {
  const response = await fetch('/api/registrations/household', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(body),
  })
  return handleResponse(response)
}

/** Where a household order stands. A pending order is checked with Stripe first, so it settles even if the webhook was late. */
export async function getHouseholdOrder(orderId: string): Promise<ApiHouseholdOrder> {
  const response = await fetch(`/api/registrations/household/${encodeURIComponent(orderId)}`, { headers: await authHeaders() })
  return handleResponse(response)
}

/** Cancels an order still waiting for payment; its seats are free again. */
export async function cancelHouseholdOrder(orderId: string): Promise<{ orderId: string; status: ApiHouseholdOrderAnswer['status'] }> {
  const response = await fetch(`/api/registrations/household/${encodeURIComponent(orderId)}`, {
    method: 'DELETE',
    headers: await authHeaders(),
  })
  return handleResponse(response)
}

/** What the checkout page needs before it prices anything (GET /api/registrations/household). */
export async function getHouseholdCheckoutInfo(tournamentId: string): Promise<{ membershipRequiredForAll: boolean; openOrderId: string | null }> {
  const response = await fetch(`/api/registrations/household?tournamentId=${encodeURIComponent(tournamentId)}`, { headers: await authHeaders() })
  return handleResponse(response)
}

// ── The admin's review of held orders (WS06) ────────────────────────────────

export interface ApiHeldHouseholdOrder {
  orderId: string
  reason: string
  totalCents: number
  createdAt: string
  payerName: string | null
  stripeSessionId: string | null
  stripePaymentIntent: string | null
  entries: Array<{ kind: 'entry' | 'membership'; label: string; amountCents: number }>
  refundsNeeded: Array<{ label: string; amountCents: number }>
  canSettle: boolean
  /** False while an entry or a membership of the order is paid. */
  canRelease: boolean
}

/** The household orders held in review. */
export async function adminGetHeldHouseholdOrders(): Promise<ApiHeldHouseholdOrder[]> {
  const response = await fetch('/api/admin/household-orders', { headers: await authHeaders() })
  const data = await handleResponse<{ orders: ApiHeldHouseholdOrder[] }>(response)
  return data.orders
}

/** An admin who found the payment paid in Stripe settles the held order. */
export async function adminSettleHouseholdOrder(orderId: string): Promise<{ orderId: string; status: string }> {
  const response = await fetch(`/api/admin/household-orders/${encodeURIComponent(orderId)}/settle`, { method: 'POST', headers: await authHeaders() })
  return handleResponse(response)
}

/** An admin releases the held order: its seats are free and the whole payment is to be refunded by hand in Stripe. */
export async function adminReleaseHouseholdOrder(orderId: string): Promise<{ orderId: string; status: string }> {
  const response = await fetch(`/api/admin/household-orders/${encodeURIComponent(orderId)}/release`, { method: 'POST', headers: await authHeaders() })
  return handleResponse(response)
}

/**
 * Back from Stripe (?payment=success): asks the site to check the signed-in person's unpaid entries in this event,
 * and their children's, with Stripe, so a paid entry shows as paid even when Stripe's notice to the site is late.
 */
export async function checkTournamentPayment(tournamentId: string): Promise<{ checked: number; settled: number }> {
  const response = await fetch(`/api/tournaments/${encodeURIComponent(tournamentId)}/payment-check`, {
    method: 'POST',
    headers: await authHeaders(),
  })
  return handleResponse(response)
}

/** One card payment on an entry that an LCA admin may need to look at (GET /api/admin/payments-attention). */
export interface ApiPaymentAttentionRow {
  paymentId: string
  registrationId: string | null
  playerName: string | null
  eventName: string | null
  amountCents: number
  since: string
  stripeSessionId: string | null
  stripePaymentIntent: string | null
}

export interface ApiPaymentsAttention {
  unconfirmed: ApiPaymentAttentionRow[]
  extraCharges: ApiPaymentAttentionRow[]
  paidAfterWithdrawal: ApiPaymentAttentionRow[]
}

/** The card payments on entries that need a look. */
export async function adminGetPaymentsAttention(): Promise<ApiPaymentsAttention> {
  const response = await fetch('/api/admin/payments-attention', { headers: await authHeaders() })
  return handleResponse(response)
}

/** "Check with Stripe now": records any unconfirmed checkout Stripe says is paid. */
export async function adminCheckPaymentsWithStripe(): Promise<{ checked: number; settled: number; unpaid: number; failed: number }> {
  const response = await fetch('/api/admin/payments-attention/check', { method: 'POST', headers: await authHeaders() })
  return handleResponse(response)
}
