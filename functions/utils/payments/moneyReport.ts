// functions/utils/payments/moneyReport.ts
//
// The Money page's read (functions/api/admin/money.ts): every payment record above $0, as it is stored, and the totals
// made from them. It only reads: it moves no money, changes no row and asks nothing of Stripe.
//
// What counts as received is what a member's own Payments list shows (./memberPayments.ts): a payment recorded as
// completed, and an entry the organizers marked paid or refunded by hand (cash at the event), at the fee its row holds.
//
// Refunds come from two records: the "refunded" mark on an entry (set by an admin, or by a refund of the whole charge
// in Stripe: ./moneyReturned.ts), at the entry's whole fee; and each refund Stripe has reported (./stripeRefunds.ts),
// for any payment, in full or in part, matched by payment intent. One card payment can cover several records; its
// refunds go to the marked entries first, then to the others in the order of their record ids, and each says so.
// A refund counts in the month of the payment it returns. Disputes are not refunds and are not in those rows.
//
// The date is when the checkout last began (checkout_at), or when the row was written; the site keeps no time of the
// charge itself. Days and months are Louisiana's.

import type { MoneyKind, MoneyPayment, MoneyStatus, MoneySum, MoneyTotals } from '../../../domain/contracts/money'
import { scanDayOfStored } from '../../../domain/scanner/scanDay'
import { isMissingTableOrColumn } from '../clubs/migrationLag'
import { MEMBERSHIP_WORDS } from './memberPayments'
import { money } from './settleTournament'

interface Row {
  id: string
  type: string
  reference_id: string
  amount: number
  status: string
  at: string
  has_card: number
  intent: string | null
  member_id: string | null
  full_name: string | null
  payer_name: string | null
  entry_status: string | null
  entry_section: string | null
  withdrawn_at: string | null
  registration_id: string | null
  event_name: string | null
}

const SQL = `
  SELECT p.id, p.type, p.reference_id, p.amount, p.status,
         COALESCE(p.checkout_at, p.created_at) AS at,
         (p.stripe_session_id IS NOT NULL OR p.stripe_payment_intent IS NOT NULL) AS has_card,
         p.stripe_payment_intent AS intent, p.member_id, m.full_name, p.payer_name,
         r.id AS registration_id, r.payment_status AS entry_status, r.section AS entry_section, r.withdrawn_at,
         t.name AS event_name
    FROM payments p
    LEFT JOIN members m ON m.id = p.member_id
    LEFT JOIN registrations r ON p.type = 'tournament'
         AND r.id = CASE WHEN p.reference_id LIKE 'extra:%' THEN substr(p.reference_id, 7) ELSE p.reference_id END
    LEFT JOIN tournaments t ON t.id = r.tournament_id
   WHERE p.amount > 0
   ORDER BY at DESC, p.rowid DESC`

const KINDS: readonly MoneyKind[] = ['entry', 'membership', 'donation', 'extra', 'other']

export const isReceived = (status: MoneyStatus) => status === 'paid' || status === 'refunded'

function shape(row: Row): MoneyPayment {
  const extra = row.type === 'tournament' && row.reference_id.startsWith('extra:')
  const kind: MoneyKind = extra ? 'extra' : row.type === 'tournament' ? 'entry' : row.type === 'membership' ? 'membership' : row.type === 'donation' ? 'donation' : 'other'
  // Only an entry's own payment follows the entry's mark; an extra charge is a charge of its own.
  const marked = kind === 'entry' && (row.entry_status === 'paid' || row.entry_status === 'refunded')
  const received = row.status === 'completed' || (row.status === 'pending' && marked)
  const status: MoneyStatus = received
    ? kind === 'entry' && row.entry_status === 'refunded' ? 'refunded' : 'paid'
    : row.status === 'failed' ? 'failed' : 'unpaid'
  const event = row.event_name?.trim() || 'event no longer on the site'
  const what = kind === 'entry'
    ? `Entry: ${event}${row.entry_section ? `, ${row.entry_section}` : ''}`
    : kind === 'membership'
      ? MEMBERSHIP_WORDS[row.reference_id] ?? 'LCA membership'
      : kind === 'donation' ? 'Donation' : kind === 'extra' ? `Extra charge: ${event}` : 'Payment'
  const note = kind !== 'entry' || !received
    ? null
    : !row.registration_id ? 'The entry is no longer on the site.'
      : row.withdrawn_at ? 'The entry was withdrawn.'
        : row.entry_status === 'pending' ? 'The entry now reads unpaid.' : null
  return {
    id: row.id,
    day: scanDayOfStored(row.at) ?? row.at.slice(0, 10),
    kind,
    what,
    who: row.full_name?.trim() || row.payer_name?.trim() || (kind === 'donation' && !row.member_id ? 'Not signed in' : 'Removed member'),
    amountCents: Math.round(row.amount * 100),
    refundedCents: status === 'refunded' ? Math.round(row.amount * 100) : 0,
    status,
    // A row marked paid by hand can still carry a checkout that was begun and left, so its mark is not a card payment.
    card: row.status === 'completed' && !!row.has_card,
    note,
  }
}

interface OrderLine {
  /** The note for a record that does not read as received, or null. */
  note: string | null
  intent: string | null
}

/**
 * What a household order says of its records: the card payment that paid for them, and, for those that do not read as
 * received, that the card was charged and the order is held, or that it was released and the money is to go back.
 * Without the order tables, nothing.
 */
async function orderLines(db: D1Database): Promise<Map<string, OrderLine>> {
  try {
    const { results } = await db.prepare(
      `SELECT l.payment_id AS id, o.status, o.stripe_payment_intent AS intent
         FROM registration_order_lines l JOIN registration_orders o ON o.id = l.order_id
        WHERE l.payment_id IS NOT NULL`,
    ).all<{ id: string; status: string; intent: string | null }>()
    return new Map((results ?? []).map((r) => [r.id, {
      intent: r.intent,
      note: r.status === 'review'
        ? 'The card was charged. The order is held for review.'
        : r.status === 'released' ? 'The order was released. Its card payment is to be refunded in Stripe.' : null,
    }]))
  } catch (err) {
    if (isMissingTableOrColumn(err)) return new Map()
    throw err
  }
}

/** Cents refunded by card payment. A refund that failed or was canceled sent nothing back. */
async function refundsByIntent(db: D1Database): Promise<Map<string, number>> {
  try {
    const { results } = await db.prepare(
      `SELECT payment_intent AS intent, SUM(amount_cents) AS cents FROM stripe_refunds
        WHERE payment_intent IS NOT NULL AND status NOT IN ('failed', 'canceled')
        GROUP BY payment_intent`,
    ).all<{ intent: string; cents: number }>()
    return new Map((results ?? []).map((r) => [r.intent, r.cents]))
  } catch (err) {
    if (isMissingTableOrColumn(err)) return new Map()
    throw err
  }
}

const addNote = (p: MoneyPayment, note: string) => { p.note = p.note ? `${p.note} ${note}` : note }

/**
 * Puts one card payment's refunds on its records. Only a record the card completed takes an amount, so the totals never
 * give back money they do not count; where none did (a held or released order), each record says what went back.
 */
function applyRefund(records: readonly { payment: MoneyPayment; completed: boolean }[], cents: number) {
  const paid = records.filter((r) => r.completed).map((r) => r.payment)
    .sort((a, b) => Number(b.status === 'refunded') - Number(a.status === 'refunded') || a.id.localeCompare(b.id))
  if (paid.length === 0) {
    for (const { payment } of records) addNote(payment, `Refunded in Stripe on this card payment: ${money(cents)}.`)
    return
  }
  let left = cents
  for (const p of paid) {
    const part = Math.min(left, p.amountCents)
    left -= part
    // A marked entry already counts its whole fee.
    if (p.status !== 'refunded') {
      p.refundedCents = part
      if (part === p.amountCents) p.status = 'refunded'
      else if (part > 0) addNote(p, `Refunded in Stripe: ${money(part)}.`)
    }
    if (paid.length > 1 && cents < paid.reduce((sum, r) => sum + r.amountCents, 0)) {
      addNote(p, `Its card payment covered ${paid.length} records and ${money(cents)} was refunded. Stripe does not say which record that was for.`)
    }
  }
}

/** Every payment record above $0, newest first. */
export async function listMoneyPayments(db: D1Database): Promise<MoneyPayment[]> {
  const { results } = await db.prepare(SQL).all<Row>()
  const orders = await orderLines(db)
  const refunds = await refundsByIntent(db)
  const byIntent = new Map<string, { payment: MoneyPayment; completed: boolean }[]>()
  const payments = (results ?? []).map((row) => {
    const payment = shape(row)
    const order = orders.get(payment.id)
    if (!isReceived(payment.status)) payment.note = order?.note ?? null
    const intent = row.intent ?? order?.intent
    if (intent && refunds.has(intent)) {
      byIntent.set(intent, [...(byIntent.get(intent) ?? []), { payment, completed: row.status === 'completed' }])
    }
    return payment
  })
  for (const [intent, records] of byIntent) applyRefund(records, refunds.get(intent)!)
  return payments
}

const emptySum = (): MoneySum => ({ count: 0, receivedCents: 0, refundedCents: 0, netCents: 0 })

function add(sum: MoneySum, p: MoneyPayment) {
  sum.count += 1
  sum.receivedCents += p.amountCents
  sum.refundedCents += p.refundedCents
  sum.netCents = sum.receivedCents - sum.refundedCents
}

/** The totals of the received payments among these, in all and by kind. */
export function moneyTotals(payments: readonly MoneyPayment[]): MoneyTotals {
  const all = emptySum()
  const kinds = new Map<MoneyKind, MoneySum>()
  for (const p of payments) {
    if (!isReceived(p.status)) continue
    add(all, p)
    const kind = kinds.get(p.kind) ?? emptySum()
    add(kind, p)
    kinds.set(p.kind, kind)
  }
  return { ...all, byKind: KINDS.filter((k) => kinds.has(k)).map((k) => ({ kind: k, ...kinds.get(k)! })) }
}

export const monthOf = (p: Pick<MoneyPayment, 'day'>) => p.day.slice(0, 7)
