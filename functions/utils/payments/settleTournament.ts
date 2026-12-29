// functions/utils/payments/settleTournament.ts
//
// Settling a paid entry checkout (functions/api/stripe/webhook.ts), with the
// amount Stripe actually charged checked against what each payment row says
// is due now.
//
// They can differ. Closing a stale checkout (staleCheckouts.ts) is not
// instant and can fail, and a row can be repriced by a section change, or
// settled at nothing by a move to a free section, just before an old page
// is paid. A family checkout can also charge for an entry already paid on a
// checkout of its own, and a second checkout can be paid for an entry that
// is already paid. None of these is settled silently.
//
// An entry's own payment row only ever settles at its own fee, as it always
// has. A charge, or the part of one, that does not settle it is recorded as
// a row of its own (an extra charge): completed, at the amount charged, with
// that charge's payment intent and the entry's member, and the organizers
// are told what to refund or apply by hand:
//
// - The charge matches the fee: the row is settled as always.
// - It is more than the fee: the row is settled at its fee, and the part
//   over the fee is an extra charge, so the two add up to what was charged.
// - It is less than the fee: the row is left as it was (unpaid at the full
//   fee, which Pay now asks for), and the whole charge is an extra charge.
// - The row was already settled (at nothing, or by another payment), or the
//   entry was marked paid or refunded by hand: the whole charge is an extra
//   charge.
// - A family charge whose lines cannot be matched with its rows and that
//   finds nothing unpaid: the whole charge is one extra charge.
//
// An extra charge has type 'tournament', the only fitting value the payments
// type check allows (migrations/0019_widen_checks.sql), and reference_id
// "extra:<entry id>", so it names its entry while every reader that takes
// "the" payment of an entry by reference_id = <entry id> still finds the
// entry's own row alone. It carries no stripe_session_id, so it is never
// taken for a row of a family checkout. Its id is made from the charge's
// payment intent and the entry's row, and it is written with INSERT OR
// IGNORE. A delivery whose payment intent is already on any payment row was
// recorded, so a retry of it writes nothing and sends nothing.
//
// Every write is guarded by the row's status, amount and payment intent, and
// its entry's payment_status, as they were read. When a row moved between the read and the write, the whole
// batch fails, nothing is written or sent, and the caller answers Stripe with
// an error, so the delivery is tried again against the row as it is then.
//
// A row's share of a family checkout comes from the checkout's line items,
// which are in the order of its rows (functions/api/registrations/batch.ts
// writes them in that order and names them so their ids sort that way).

import type { Env } from '../../types'
import { escapeHtml } from '../email'
import { sendKept } from '../mail/kept'
import { withCancelTimes } from '../events/cancelColumn'
import { sendRegistrationConfirmations } from '../registration/registrationEmails'
import { holdsPlaceSql } from '../registration/seats'
import { listCheckoutLineItems } from '../stripe'

/** The one log line for a family checkout whose lines do not match its rows and that settled nothing. */
export const FAMILY_LINES_MISMATCH_LOG = 'family checkout lines do not match its entries'

/** What a settle came to: ok, or not recorded yet, which the webhook answers with an error so Stripe tries again. */
export type SettleOutcome = 'ok' | 'retry'

const cents = (dollars: number) => Math.round(dollars * 100)

/** An amount in cents in words: "$30", or "$12.50" when it has cents. */
export const money = (amountCents: number) =>
  amountCents % 100 === 0 ? `$${amountCents / 100}` : `$${(amountCents / 100).toFixed(2)}`

/** The reference_id of an extra charge for an entry. */
export const extraChargeReference = (registrationId: string) => `extra:${registrationId}`

/** The id of the extra charge a payment intent made against an entry's payment row. */
const extraChargeId = (paymentIntent: string, paymentId: string) => `pay-extra-${paymentIntent}-${paymentId}`

interface PaymentRow {
  id: string
  reference_id: string
  amount: number
  status: string
  stripe_payment_intent: string | null
  /** Null when the entry is no longer on the site. */
  registration_id: string | null
  /** The entry's own payment_status, which a director's cash or an admin's refund sets without the payment row. */
  entry_status: string | null
  withdrawn_at: string | null
  full_name: string | null
  event: string | null
}

const ROW_SELECT = `SELECT p.id, p.reference_id, p.amount, p.status, p.stripe_payment_intent,
       r.id AS registration_id, r.payment_status AS entry_status, r.withdrawn_at, m.full_name, t.name AS event
  FROM payments p
  LEFT JOIN registrations r ON r.id = p.reference_id
  LEFT JOIN members m ON m.id = p.member_id
  LEFT JOIN tournaments t ON t.id = r.tournament_id`

const labelOf = (row: Pick<PaymentRow, 'full_name' | 'event'>) => `${row.full_name ?? 'Player'} (${row.event ?? 'event'})`

/** What a delivery does to one row, given what it charged for that row (null when that cannot be known). */
type Plan =
  | { kind: 'settle'; excessCents: number }
  | { kind: 'extra'; why: 'under' | 'settled-free' | 'settled-paid' | 'marked' | 'unmatched'; chargedCents: number; dueCents: number }
  | { kind: 'none' }

/**
 * An entry marked paid or refunded on the site, by a director recording cash
 * or an admin recording a refund, is settled whatever its payment row says.
 */
const markedSettled = (row: PaymentRow) => row.entry_status === 'paid' || row.entry_status === 'refunded'

/** A row this delivery may settle: unpaid, and its entry not marked settled by hand. */
const unpaidRow = (row: PaymentRow) => row.status !== 'completed' && !markedSettled(row)

function planFor(row: PaymentRow, chargedCents: number | null, intent: string | null): Plan {
  const dueCents = cents(row.amount)
  if (row.status !== 'completed' && markedSettled(row)) {
    // The entry was settled by hand, so the whole charge is a charge of its
    // own; without the charge it is taken to be the fee the row is at.
    const charged = chargedCents ?? dueCents
    if (intent === null || charged <= 0) return { kind: 'none' }
    return { kind: 'extra', why: 'marked', chargedCents: charged, dueCents }
  }
  if (row.status !== 'completed') {
    // Without the charge, or the intent an extra charge is named by, the row is settled as it stands.
    if (chargedCents === null || intent === null || chargedCents === dueCents) return { kind: 'settle', excessCents: 0 }
    if (chargedCents > dueCents) return { kind: 'settle', excessCents: chargedCents - dueCents }
    return { kind: 'extra', why: 'under', chargedCents, dueCents }
  }
  if (chargedCents === null || chargedCents <= 0 || intent === null || row.stripe_payment_intent === intent) return { kind: 'none' }
  return { kind: 'extra', why: dueCents === 0 && !row.stripe_payment_intent ? 'settled-free' : 'settled-paid', chargedCents, dueCents }
}

interface Planned {
  row: PaymentRow
  plan: Plan
  /** The entry the row settles; the webhook's own for a single checkout. */
  registrationId: string
}

/** What the guard of a settle raises: json_extract with a malformed path, as the repo's other batch guards raise it. */
const SETTLE_GUARD_PATH = '$payment row changed'
const SETTLE_GUARD_ERROR = `bad JSON path: '${SETTLE_GUARD_PATH}`

/** True when a batch failed because a settle guard raised; the error's causes are read too. */
function isSettleGuard(err: unknown): boolean {
  for (let e: unknown = err, depth = 0; e != null && depth < 5; depth++) {
    const message = typeof e === 'object' && typeof (e as { message?: unknown }).message === 'string'
      ? (e as { message: string }).message
      : String(e)
    if (message.includes(SETTLE_GUARD_ERROR)) return true
    e = typeof e === 'object' ? (e as { cause?: unknown }).cause : undefined
  }
  return false
}

/**
 * Applies each row's plan in one batch, then sends the confirmations and
 * notes for the writes that took. Each row written is first checked, inside
 * the batch, to be as it was read; one that moved in between fails the whole
 * batch, so nothing is written or sent, and the answer is 'retry'. An extra
 * charge already written by an earlier delivery of the same charge is left
 * as it is and sends nothing.
 */
async function apply(env: Env, siteUrl: string, intent: string | null, planned: Planned[]): Promise<{ outcome: SettleOutcome; took: number }> {
  const db = env.DB
  // The row as it was read: every write below is made only while it still is.
  const asRead = 'id = ? AND status = ? AND amount = ? AND stripe_payment_intent IS ?'
  const readBinds = (row: PaymentRow) => [row.id, row.status, row.amount, row.stripe_payment_intent]
  // Raises unless the row, and its entry's payment_status, are still as read.
  const guard = (row: PaymentRow) => db.prepare(
    `SELECT json_extract('{}', '${SETTLE_GUARD_PATH} ' || ?1)
      WHERE NOT EXISTS (SELECT 1 FROM payments WHERE id = ?1 AND status = ?2 AND amount = ?3 AND stripe_payment_intent IS ?4)
         OR (SELECT payment_status FROM registrations WHERE id = ?5) IS NOT ?6`,
  ).bind(...readBinds(row), row.reference_id, row.entry_status)
  const extraInsert = (row: PaymentRow, amountCents: number) => db.prepare(
    `INSERT OR IGNORE INTO payments (id, member_id, amount, type, reference_id, status, stripe_payment_intent)
     SELECT ?, member_id, ?, 'tournament', ?, 'completed', ? FROM payments WHERE ${asRead}`,
  ).bind(extraChargeId(intent!, row.id), amountCents / 100, extraChargeReference(row.reference_id), intent, ...readBinds(row))

  // Each write's statements, and which of them shows the row settled and which the extra charge written.
  const writes: Array<{ index: number; statements: D1PreparedStatement[]; settleAt: number | null; extraAt: number | null }> = []
  planned.forEach(({ row, plan, registrationId }, index) => {
    if (plan.kind === 'settle') {
      // The extra charge before the settle, while the row is still as read.
      const extra = plan.excessCents > 0 ? [extraInsert(row, plan.excessCents)] : []
      writes.push({
        index,
        extraAt: extra.length ? 1 : null,
        settleAt: extra.length + 2,
        statements: [
          guard(row),
          ...extra,
          db.prepare(
            `UPDATE registrations SET payment_status = 'paid' WHERE id = ? AND EXISTS (SELECT 1 FROM payments WHERE ${asRead})`,
          ).bind(registrationId, ...readBinds(row)),
          db.prepare(
            `UPDATE payments SET status = 'completed', stripe_payment_intent = ? WHERE ${asRead}`,
          ).bind(intent, ...readBinds(row)),
        ],
      })
    } else if (plan.kind === 'extra') {
      writes.push({ index, extraAt: 1, settleAt: null, statements: [guard(row), extraInsert(row, plan.chargedCents)] })
    }
  })

  let results: D1Result[] = []
  if (writes.length) {
    try {
      results = await db.batch(writes.flatMap((w) => w.statements))
    } catch (err) {
      if (isSettleGuard(err)) return { outcome: 'retry', took: 0 }
      throw err
    }
  }
  const settled = new Set<number>()
  const extras = new Set<number>()
  let at = 0
  for (const w of writes) {
    const changed = (i: number | null) => i !== null && (results[at + i]?.meta.changes ?? 0) > 0
    if (changed(w.settleAt)) settled.add(w.index)
    if (changed(w.extraAt)) extras.add(w.index)
    at += w.statements.length
  }

  const settledRows = planned.filter((_, i) => settled.has(i))
  await sendRegistrationConfirmations(env, siteUrl, settledRows.map((p) => p.registrationId))
  await noteLatePayments(env, settledRows.map((p) => p.row.id))
  await noteOverLimit(env, settledRows.map((p) => p.registrationId))
  for (const [i, p] of planned.entries()) {
    if (extras.has(i)) await noteExtraCharge(env, p.row, p.plan)
  }
  return { outcome: 'ok', took: settled.size + extras.size }
}

/**
 * Tells the organizers when entries just paid for leave an event with more places taken than its limit: two people can
 * each have a payment page open for the last place. The entries stay paid and nothing is refunded by the site.
 */
export async function noteOverLimit(env: Env, registrationIds: readonly string[]): Promise<void> {
  if (registrationIds.length === 0 || !env.CONTACT_EMAIL) return
  const { results } = await env.DB.prepare(
    `SELECT t.name AS event, t.max_players AS places, m.full_name,
            (SELECT COUNT(*) FROM registrations r WHERE r.tournament_id = t.id AND ${holdsPlaceSql('r')}) AS taken
       FROM registrations x
       JOIN tournaments t ON t.id = x.tournament_id
       LEFT JOIN members m ON m.id = x.member_id
      WHERE x.id IN (SELECT value FROM json_each(?)) AND x.withdrawn_at IS NULL AND t.max_players IS NOT NULL
      ORDER BY t.id, x.id`,
  ).bind(JSON.stringify(registrationIds)).all<{ event: string; places: number; full_name: string | null; taken: number }>()
  const over = new Map<string, { places: number; taken: number; names: string[] }>()
  for (const row of results ?? []) {
    if (row.taken <= row.places) continue
    const found = over.get(row.event) ?? { places: row.places, taken: row.taken, names: [] }
    found.names.push(row.full_name ?? 'Player')
    over.set(row.event, found)
  }
  for (const [event, { places, taken, names }] of over) {
    const lines = [
      `A card payment came in for ${names.join(', ')} in ${event}, and the event now has ${taken} places taken against a limit of ${places}.`,
      'The entry is paid and on the list, and the player has been sent the usual confirmation.',
      "Either make room, or withdraw the entry on the event's Registration tab and refund it in the Stripe dashboard.",
    ]
    await sendKept(env, 'refund_note', {
      to: env.CONTACT_EMAIL,
      subject: `Over the player limit: ${event}, ${taken} of ${places}`,
      html: lines.map((l) => `<p>${escapeHtml(l)}</p>`).join(''),
      text: lines.join(' '),
    })
  }
}

/** The organizers' note for an extra charge: what was charged, the fee now due, and what to do with the money. */
async function noteExtraCharge(env: Env, row: PaymentRow, plan: Plan): Promise<void> {
  if (!env.CONTACT_EMAIL) return
  const label = labelOf(row)
  const due = money(cents(row.amount))
  let subject: string
  let lines: string[]
  if (plan.kind === 'settle') {
    const charged = money(cents(row.amount) + plan.excessCents)
    const over = money(plan.excessCents)
    subject = `Charged more than the fee: ${label}, ${over} to refund`
    lines = [
      `${label} was charged ${charged} by card, and the entry's fee is now ${due}. The entry is paid at ${due}.`,
      `The other ${over} is recorded as a charge of its own. Refund the ${over} in the Stripe dashboard.`,
    ]
  } else if (plan.kind === 'extra' && plan.why === 'under') {
    const charged = money(plan.chargedCents)
    subject = `Charged less than the fee: ${label}, ${charged} to refund or apply`
    lines = [
      `${label} was charged ${charged} by card, but the entry's fee is now ${due}, so the entry is still unpaid and Pay now asks for the full ${due}.`,
      `The ${charged} is recorded as a charge of its own. Refund it in the Stripe dashboard, or apply it to the fee by hand.`,
    ]
  } else if (plan.kind === 'extra' && plan.why === 'marked') {
    const charged = money(plan.chargedCents)
    const marked = row.entry_status === 'refunded' ? 'refunded' : 'paid'
    subject = `Charged for an entry already marked ${marked}: ${label}, ${charged} to refund`
    lines = [
      `${label} was charged ${charged} by card, but the entry had already been marked ${marked} on the site.`,
      `The ${charged} is recorded as a charge of its own. Refund it in the Stripe dashboard, or apply it by hand.`,
    ]
  } else if (plan.kind === 'extra' && plan.why === 'unmatched') {
    // A family charge with nothing left to settle: its totals note is sent by settleFamilyCheckout.
    return
  } else if (plan.kind === 'extra') {
    const charged = money(plan.chargedCents)
    subject = plan.why === 'settled-free'
      ? `Charged for an entry with nothing due: ${label}, ${charged} to refund`
      : `Charged again for a paid entry: ${label}, ${charged} to refund`
    lines = [
      plan.why === 'settled-free'
        ? `${label} was charged ${charged} by card, but the entry had already been settled with nothing due.`
        : `${label} was charged ${charged} by card, but the entry's fee of ${due} had already been paid.`,
      `The ${charged} is recorded as a charge of its own. Refund it in the Stripe dashboard.`,
    ]
  } else {
    return
  }
  await sendKept(env, 'refund_note', {
    to: env.CONTACT_EMAIL,
    subject,
    html: lines.map((l) => `<p>${escapeHtml(l)}</p>`).join(''),
    text: lines.join(' '),
  })
}

/**
 * A single entry's checkout, or Pay now's, was paid. chargedCents is the
 * checkout's amount_total, or null when the event did not carry one, which
 * settles the row as it stands.
 */
/**
 * Whether a payment row already carries this charge: the row it settled, or
 * a charge of its own. A delivery's writes are all or nothing, so this means
 * the delivery was recorded, and a retry of it changes and sends nothing,
 * whatever has happened to the rows since.
 */
async function chargeRecorded(env: Env, paymentIntent: string | null): Promise<boolean> {
  if (!paymentIntent) return false
  return (await env.DB.prepare('SELECT 1 FROM payments WHERE stripe_payment_intent = ? LIMIT 1').bind(paymentIntent).first()) !== null
}

export async function settleSingleCheckout(
  env: Env,
  siteUrl: string,
  paid: { paymentId: string; registrationId: string; paymentIntent: string | null; chargedCents: number | null },
): Promise<SettleOutcome> {
  if (await chargeRecorded(env, paid.paymentIntent)) return 'ok'
  const row = await env.DB.prepare(`${ROW_SELECT} WHERE p.id = ?`).bind(paid.paymentId).first<PaymentRow>()
  if (!row) return 'ok'
  const plan = planFor(row, paid.chargedCents, paid.paymentIntent)
  return (await apply(env, siteUrl, paid.paymentIntent, [{ row, plan, registrationId: paid.registrationId }])).outcome
}

/**
 * A family checkout was paid. Its rows are every payment row that carries its
 * session id. When every row is unpaid and the charge is what they are due,
 * each is settled as it stands; otherwise each row is matched with its line
 * on the checkout. Lines that cannot be read answer 'retry' before anything
 * is written. Lines that do not match the rows one to one settle the unpaid
 * rows as they stand, and the organizers are told the totals.
 */
export async function settleFamilyCheckout(
  env: Env,
  siteUrl: string,
  paid: { sessionId: string; paymentIntent: string | null; chargedCents: number | null },
): Promise<SettleOutcome> {
  if (await chargeRecorded(env, paid.paymentIntent)) return 'ok'
  const { results } = await env.DB.prepare(
    `${ROW_SELECT} WHERE p.stripe_session_id = ? AND p.type = 'tournament' ORDER BY p.id`,
  ).bind(paid.sessionId).all<PaymentRow>()
  const rows = results ?? []
  const unpaid = rows.filter(unpaidRow)
  const asTheyStand = (list: PaymentRow[]) =>
    list.map((row) => ({ row, plan: planFor(row, null, paid.paymentIntent), registrationId: row.reference_id }))

  const dueCents = unpaid.reduce((sum, r) => sum + cents(r.amount), 0)
  if (paid.chargedCents === null || paid.paymentIntent === null
    || (unpaid.length === rows.length && paid.chargedCents === dueCents)) {
    return (await apply(env, siteUrl, paid.paymentIntent, asTheyStand(unpaid))).outcome
  }

  const shares = await listCheckoutLineItems(env.STRIPE_SECRET_KEY, paid.sessionId)
  if (shares === null) return 'retry'
  if (shares.length === rows.length) {
    return (await apply(env, siteUrl, paid.paymentIntent, rows.map((row, i) => ({
      row, plan: planFor(row, shares[i], paid.paymentIntent), registrationId: row.reference_id,
    })))).outcome
  }

  // With nothing unpaid, the whole charge is one charge of its own, on the first row.
  const planned: Planned[] = unpaid.length > 0
    ? asTheyStand(unpaid)
    : rows.slice(0, 1).map((row) => ({
      row,
      plan: { kind: 'extra', why: 'unmatched', chargedCents: paid.chargedCents as number, dueCents: 0 },
      registrationId: row.reference_id,
    }))
  const { outcome, took } = await apply(env, siteUrl, paid.paymentIntent, planned)
  if (outcome === 'retry') return outcome
  if (took === 0 || !env.CONTACT_EMAIL) {
    console.warn(FAMILY_LINES_MISMATCH_LOG, { sessionId: paid.sessionId })
    return 'ok'
  }
  const event = rows.find((r) => r.event)?.event ?? 'an event'
  const lines = unpaid.length > 0
    ? [
      `A family checkout for ${event} was charged ${money(paid.chargedCents)} by card, and the unpaid entries on it were due ${money(dueCents)}. Those entries are marked paid.`,
      'Its lines could not be matched with its entries. Check it in the Stripe dashboard and settle the difference by hand.',
    ]
    : [
      `A family checkout for ${event} was charged ${money(paid.chargedCents)} by card, but every entry on it had already been settled.`,
      `The ${money(paid.chargedCents)} is recorded as a charge of its own. Its lines could not be matched with its entries. Check it in the Stripe dashboard and refund what was not owed.`,
    ]
  await sendKept(env, 'refund_note', {
    to: env.CONTACT_EMAIL,
    subject: `Family checkout charged ${money(paid.chargedCents)}, entries due ${money(dueCents)}`,
    html: lines.map((l) => `<p>${escapeHtml(l)}</p>`).join(''),
    text: lines.join(' '),
  })
  return 'ok'
}

/**
 * Tells the organizers of each payment just recorded whose entry was
 * withdrawn, or is no longer on the site, or whose event was cancelled, by the
 * time the money came in.
 *
 * The payment is still recorded, completed with its payment intent, so it can
 * be refunded from the Stripe dashboard; the withdrawn entry gets no
 * confirmation (sendRegistrationConfirmations leaves withdrawn entries out).
 * This happens when a family checkout is paid after one child withdrew: that
 * checkout is shared by the other children's entries, so it is left open on
 * a withdrawal (functions/utils/payments/staleCheckouts.ts). It also covers a
 * checkout Stripe did not close in time. It is called only for rows this
 * delivery settled, so a retried delivery sends nothing again.
 */
export async function noteLatePayments(env: Env, paymentIds: readonly string[]): Promise<void> {
  if (paymentIds.length === 0 || !env.CONTACT_EMAIL) return
  const { results } = await env.DB.prepare(
    `SELECT p.id, p.amount, r.id AS registration_id, r.tournament_id, r.withdrawn_at, m.full_name, t.name AS event
       FROM payments p
       LEFT JOIN registrations r ON r.id = p.reference_id
       LEFT JOIN members m ON m.id = p.member_id
       LEFT JOIN tournaments t ON t.id = r.tournament_id
      WHERE p.id IN (SELECT value FROM json_each(?)) AND p.amount > 0
      ORDER BY p.id`,
  ).bind(JSON.stringify(paymentIds)).all<{
    id: string
    amount: number
    registration_id: string | null
    tournament_id: string
    withdrawn_at: string | null
    full_name: string | null
    event: string | null
  }>()
  for (const row of await withCancelTimes(env.DB, results ?? [])) {
    const amount = money(cents(row.amount))
    if (row.registration_id && !row.withdrawn_at) {
      if (!row.cancelled_at) continue
      const label = labelOf(row)
      await sendKept(env, 'refund_note', {
        to: env.CONTACT_EMAIL,
        subject: `Paid for a cancelled event: ${label}, ${amount}`,
        html: `<p>A card payment of ${amount} came in for ${escapeHtml(label)} after the event was cancelled.</p><p>Refund it in the Stripe dashboard. An admin can mark it refunded on the event's Registration tab.</p>`,
        text: `A card payment of ${amount} came in for ${label} after the event was cancelled. Refund it in the Stripe dashboard; an admin can mark it refunded on the event's Registration tab.`,
      })
    } else if (row.registration_id) {
      const label = labelOf(row)
      await sendKept(env, 'refund_note', {
        to: env.CONTACT_EMAIL,
        subject: `Paid after withdrawal: ${label}, ${amount}`,
        html: `<p>${escapeHtml(label)} was withdrawn before a card payment of ${amount} for the entry came in.</p><p>Decide on a refund in the Stripe dashboard. An admin can mark it refunded on the event's Registration tab.</p>`,
        text: `${label} was withdrawn before a card payment of ${amount} for the entry came in. Decide on a refund in Stripe; an admin can mark it refunded on the event's Registration tab.`,
      })
    } else {
      await sendKept(env, 'refund_note', {
        to: env.CONTACT_EMAIL,
        subject: `Paid for a removed entry: ${amount}`,
        html: `<p>A card payment of ${amount} came in for an entry that is no longer on the site (payment ${escapeHtml(row.id)}).</p><p>Decide on a refund in the Stripe dashboard. The payment stays on the site as a record.</p>`,
        text: `A card payment of ${amount} came in for an entry that is no longer on the site (payment ${row.id}). Decide on a refund in Stripe; the payment stays on the site as a record.`,
      })
    }
  }
}
