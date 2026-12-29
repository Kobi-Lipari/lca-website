// functions/api/admin/payments-attention.ts
//
// GET /api/admin/payments-attention: card payments on tournament entries that
// need a person's eye, for the admin's Card payments to check page.
//
// - unconfirmed: a checkout begun more than half an hour ago, within the last
//   week, whose entry's payment row still reads unpaid. Most are players who
//   left Stripe's page; a missed webhook shows here too, and "Check with
//   Stripe now" (payments-attention/check.ts) records any that were paid.
// - extraCharges: money taken that did not settle an entry's fee, recorded as
//   a charge of its own (functions/utils/payments/settleTournament.ts): paid
//   twice, more or less than the fee, or for an entry already settled. The
//   organizers were emailed about each; this is where it stays visible.
// - paidAfterWithdrawal: a card payment on an entry that was withdrawn, or is
//   no longer on the site, and is not marked refunded.
//
// Read like the admin screens: an LCA admin with a second factor, and the
// view-only roles. Read only, bounded, never cached. No address is sent.
import type { Env } from '../../types'
import type { PaymentsAttentionResponse } from '../../../domain/contracts/registration'
import { isResponse, requireAdminView } from '../../utils/auth'
import { handleOptions, jsonResponse } from '../../utils/response'
import { RECONCILE_WINDOW_DAYS } from '../../utils/payments/reconcileTournament'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

/** How long a checkout is left alone before it is listed as unconfirmed: the payer may still be on Stripe's page. */
export const UNCONFIRMED_AFTER_MINUTES = 30

/** How far back the other two lists look. */
export const ATTENTION_DAYS = 180

/** The most rows each list carries. */
const LIST_LIMIT = 200

interface Row {
  id: string
  registration_id: string | null
  full_name: string | null
  event: string | null
  amount: number
  since: string
  stripe_session_id: string | null
  stripe_payment_intent: string | null
}

const SELECT = `SELECT p.id, r.id AS registration_id, m.full_name, t.name AS event, p.amount,
       %SINCE% AS since, p.stripe_session_id, p.stripe_payment_intent
  FROM payments p
  LEFT JOIN registrations r ON r.id = %ENTRY%
  LEFT JOIN members m ON m.id = p.member_id
  LEFT JOIN tournaments t ON t.id = r.tournament_id`

const select = (since: string, entry: string) => SELECT.replace('%SINCE%', since).replace('%ENTRY%', entry)

const toRow = (r: Row): PaymentsAttentionResponse['unconfirmed'][number] => ({
  paymentId: r.id,
  registrationId: r.registration_id,
  playerName: r.full_name,
  eventName: r.event,
  amountCents: Math.max(0, Math.round(r.amount * 100)),
  since: r.since,
  stripeSessionId: r.stripe_session_id,
  stripePaymentIntent: r.stripe_payment_intent,
})

/** The three lists, for this page's answer and the Money page's (./money.ts). */
export async function loadPaymentsAttention(db: D1Database): Promise<PaymentsAttentionResponse> {
  const started = 'COALESCE(p.checkout_at, p.created_at)'
  const unconfirmed = await db.prepare(
    `${select(started, 'p.reference_id')}
      WHERE p.type = 'tournament' AND p.status = 'pending' AND p.stripe_session_id IS NOT NULL AND p.amount > 0
        AND ${started} <= datetime('now', '-${UNCONFIRMED_AFTER_MINUTES} minutes')
        AND ${started} > datetime('now', '-${RECONCILE_WINDOW_DAYS} days')
        AND (r.id IS NULL OR r.payment_status = 'pending')
      ORDER BY since DESC, p.id LIMIT ${LIST_LIMIT}`,
  ).all<Row>()

  // An extra charge names its entry in reference_id as "extra:<entry id>".
  const extraCharges = await db.prepare(
    `${select('p.created_at', "substr(p.reference_id, 7)")}
      WHERE p.type = 'tournament' AND p.status = 'completed' AND p.reference_id LIKE 'extra:%'
        AND p.created_at > datetime('now', '-${ATTENTION_DAYS} days')
      ORDER BY since DESC, p.id LIMIT ${LIST_LIMIT}`,
  ).all<Row>()

  const paidAfterWithdrawal = await db.prepare(
    `${select('p.created_at', 'p.reference_id')}
      WHERE p.type = 'tournament' AND p.status = 'completed' AND p.stripe_payment_intent IS NOT NULL AND p.amount > 0
        AND p.reference_id NOT LIKE 'extra:%'
        AND (r.id IS NULL OR (r.withdrawn_at IS NOT NULL AND r.payment_status <> 'refunded'))
        AND p.created_at > datetime('now', '-${ATTENTION_DAYS} days')
      ORDER BY since DESC, p.id LIMIT ${LIST_LIMIT}`,
  ).all<Row>()

  return {
    unconfirmed: (unconfirmed.results ?? []).map(toRow),
    extraCharges: (extraCharges.results ?? []).map(toRow),
    paidAfterWithdrawal: (paidAfterWithdrawal.results ?? []).map(toRow),
  }
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authed = await requireAdminView(context.request, context.env)
  if (isResponse(authed)) return authed
  return jsonResponse(await loadPaymentsAttention(context.env.DB), 200, { 'Cache-Control': 'private, no-store' })
}
