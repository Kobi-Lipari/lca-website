// functions/utils/payments/moneyReturned.ts
//
// What the site does when Stripe says money went back, or may: a refund made in the Stripe dashboard
// (charge.refunded) and a cardholder's dispute, a chargeback (charge.dispute.created, charge.dispute.closed).
//
// Before this the site saw neither. A refunded or charged-back entry stayed "paid", a refunded membership stayed
// active with nothing on record, and the only trace was in Stripe (docs/refunds.md, option 1).
//
// Nothing here moves money, and nothing is undone by guesswork:
// - The payment rows of the charge are found by its payment intent: an entry's own row, the rows of a family
//   checkout, an extra charge, a membership, a gift, or the rows of a household order.
// - A charge refunded in full, or a dispute the cardholder won over the whole of it, marks each of its entries that
//   reads "paid" as "refunded", the same flag an LCA admin sets by hand. The entry is not withdrawn: the organizers decide that.
// - A membership is never changed here. Whether a refunded membership ends, and when, is the board's decision, so the
//   organizers are told who it is and change it on the member's admin page.
// - A part refund, a dispute lost over part of a charge, and a dispute that has only been opened, change nothing and
//   are told to the organizers.
// - Every case is emailed to the contact address, once: the Stripe event's id is recorded (stripe_events), so a
//   delivery Stripe repeats neither sends again nor writes again. A database without that table yet still acts, and
//   may then send a repeat.
// - A charge the site has no row for (made in the Stripe dashboard, or another product) is acknowledged and left.

import type { Env } from '../../types'
import { escapeHtml } from '../email'
import { sendKept } from '../mail/kept'
import { isMissingTableOrColumn } from '../clubs/migrationLag'
import { money } from './settleTournament'

/** The part of a Stripe charge or dispute these events carry that is read here. */
export interface ReturnedObject {
  /** The charge (ch_…) for a refund, the dispute (dp_…) for a dispute. */
  id?: string
  payment_intent?: string | { id?: string } | null
  /** What was charged (a charge) or is disputed (a dispute), in cents. */
  amount?: number | null
  /** A charge: how much of it has been refunded so far, in cents. */
  amount_refunded?: number | null
  /** A charge: true once all of it has been refunded. */
  refunded?: boolean
  /** A dispute: why the cardholder says they dispute it. */
  reason?: string | null
  /** A dispute: where it stands ('needs_response', 'under_review', 'won', 'lost', ...). */
  status?: string | null
}

export const RETURN_EVENTS = ['charge.refunded', 'charge.dispute.created', 'charge.dispute.closed'] as const
export type ReturnEvent = (typeof RETURN_EVENTS)[number]

export const isReturnEvent = (type: string | undefined): type is ReturnEvent =>
  (RETURN_EVENTS as readonly string[]).includes(type ?? '')

interface Row {
  id: string
  type: string
  reference_id: string | null
  amount: number
  full_name: string | null
  registration_id: string | null
  entry_status: string | null
  event: string | null
}

/** One line for the organizers about a payment row of the charge. */
function describe(row: Row): string {
  const who = row.full_name ?? 'Someone no longer on the site'
  const amount = money(Math.round(row.amount * 100))
  if (row.type === 'membership') return `${who}: LCA ${row.reference_id ?? ''} membership, ${amount}`.replace('  ', ' ')
  if (row.type === 'donation') return `${who === 'Someone no longer on the site' ? 'A donor' : who}: gift, ${amount}`
  const extra = (row.reference_id ?? '').startsWith('extra:')
  return `${who}: ${extra ? 'extra charge on the entry' : 'entry'} in ${row.event ?? 'an event no longer on the site'}, ${amount}`
}

/**
 * Marks these entries refunded, where they still read "paid", and records the event's id, in one batch: a delivery that
 * could not be written leaves neither, so Stripe's next one does it. `first` is false for an event already recorded,
 * which changes nothing. A database without the events table yet still marks, and answers as a first delivery.
 */
async function recordReturn(
  db: D1Database,
  eventId: string | null,
  type: string,
  entryIds: readonly string[],
): Promise<{ first: boolean; marked: number }> {
  const mark = (unlessRecorded: string | null) => db.prepare(
    `UPDATE registrations SET payment_status = 'refunded'
      WHERE id IN (SELECT value FROM json_each(?1)) AND payment_status = 'paid'
        ${unlessRecorded === null ? '' : 'AND NOT EXISTS (SELECT 1 FROM stripe_events WHERE id = ?2)'}`,
  ).bind(JSON.stringify(entryIds), ...(unlessRecorded === null ? [] : [unlessRecorded]))
  const markAlone = async () => (entryIds.length > 0 ? (await mark(null).run()).meta.changes ?? 0 : 0)
  if (!eventId) return { first: true, marked: await markAlone() }
  try {
    const results = await db.batch([
      ...(entryIds.length > 0 ? [mark(eventId)] : []),
      db.prepare('INSERT OR IGNORE INTO stripe_events (id, type) VALUES (?, ?)').bind(eventId, type),
    ])
    return {
      first: (results[results.length - 1].meta.changes ?? 0) > 0,
      marked: entryIds.length > 0 ? results[0].meta.changes ?? 0 : 0,
    }
  } catch (err) {
    if (isMissingTableOrColumn(err)) return { first: true, marked: await markAlone() }
    throw err
  }
}

/**
 * Acts on one refund or dispute event. Answers how many payment rows the charge has on the site, for the tests and the
 * log; the webhook acknowledges the delivery whatever this finds.
 */
export async function noteMoneyReturned(
  env: Env,
  type: ReturnEvent,
  eventId: string | null,
  object: ReturnedObject,
): Promise<{ rows: number; entriesMarked: number }> {
  const intent = typeof object.payment_intent === 'string' ? object.payment_intent : object.payment_intent?.id ?? null
  if (!intent) return { rows: 0, entriesMarked: 0 }
  const db = env.DB

  // The rows that carry the charge, and the rows of a household order paid by it (its membership rows carry the
  // intent too once activated, so the union keeps each row once).
  const SELECT = `SELECT p.id, p.type, p.reference_id, p.amount, m.full_name,
         r.id AS registration_id, r.payment_status AS entry_status, t.name AS event
    FROM payments p
    LEFT JOIN members m ON m.id = p.member_id
    LEFT JOIN registrations r ON r.id = (CASE WHEN p.reference_id LIKE 'extra:%' THEN substr(p.reference_id, 7) ELSE p.reference_id END)
    LEFT JOIN tournaments t ON t.id = r.tournament_id`
  const byIntent = await db.prepare(`${SELECT} WHERE p.stripe_payment_intent = ? ORDER BY p.id`).bind(intent).all<Row>()
  const rows = new Map((byIntent.results ?? []).map((r) => [r.id, r]))
  try {
    const byOrder = await db.prepare(
      `${SELECT} WHERE p.id IN (SELECT l.payment_id FROM registration_order_lines l JOIN registration_orders o ON o.id = l.order_id
                                 WHERE o.stripe_payment_intent = ? AND l.payment_id IS NOT NULL) ORDER BY p.id`,
    ).bind(intent).all<Row>()
    for (const r of byOrder.results ?? []) rows.set(r.id, r)
  } catch (err) {
    if (!isMissingTableOrColumn(err)) throw err
  }
  if (rows.size === 0) return { rows: 0, entriesMarked: 0 }

  const list = [...rows.values()]
  const charged = typeof object.amount === 'number' ? object.amount : null
  const back = typeof object.amount_refunded === 'number' ? object.amount_refunded : null
  const fullRefund = type === 'charge.refunded' && (object.refunded === true || (charged !== null && back !== null && back >= charged))
  const lost = type === 'charge.dispute.closed' && object.status === 'lost'
  // A bank may dispute part of a charge. A dispute's amount is what is disputed, so it is compared with what the
  // charge's rows add up to: under that, which entry the money was for is not known.
  const paidCents = list.reduce((sum, r) => sum + Math.round(r.amount * 100), 0)
  const partLost = lost && charged !== null && charged < paidCents
  const moneyGone = fullRefund || (lost && !partLost)

  // The entries the charge paid for that still read "paid": the flag an admin would set by hand.
  const entryIds = moneyGone
    ? [...new Set(list
        .filter((r) => r.type === 'tournament' && r.registration_id && !(r.reference_id ?? '').startsWith('extra:') && r.entry_status === 'paid')
        .map((r) => r.registration_id as string))]
    : []
  const { first, marked: entriesMarked } = await recordReturn(db, eventId, type, entryIds)
  if (!first) return { rows: rows.size, entriesMarked: 0 }

  if (!env.CONTACT_EMAIL) return { rows: rows.size, entriesMarked }
  const memberships = list.filter((r) => r.type === 'membership')
  const amountWords = charged !== null ? money(type === 'charge.refunded' && back !== null ? back : charged) : 'an amount Stripe did not state'
  let subject: string
  const lines: string[] = []
  if (type === 'charge.refunded') {
    subject = fullRefund ? `Refunded in Stripe: ${amountWords}` : `Part refund in Stripe: ${amountWords}`
    lines.push(fullRefund
      ? `A card payment was refunded in full in Stripe (${amountWords}).`
      : `A card payment was refunded in part in Stripe (${amountWords} of ${charged !== null ? money(charged) : 'the charge'}). Nothing was changed on the site.`)
  } else if (type === 'charge.dispute.created') {
    subject = `Card payment disputed (chargeback): ${amountWords}`
    lines.push(`A cardholder disputed a card payment of ${amountWords} with their bank${object.reason ? ` (reason given: ${object.reason})` : ''}. Stripe holds the money, and a fee, until the dispute is decided.`)
    lines.push('Answer the dispute in the Stripe dashboard before its deadline. Nothing was changed on the site.')
  } else {
    subject = lost ? `Dispute lost: ${amountWords} went back to the cardholder` : `Dispute closed (${object.status ?? 'no result given'}): ${amountWords}`
    lines.push(lost
      ? `A dispute over a card payment of ${amountWords} was decided for the cardholder. The money went back to them.`
      : `A dispute over a card payment of ${amountWords} was closed with the result "${object.status ?? 'not given'}". Nothing was changed on the site.`)
    if (partLost) lines.push(`That is part of the ${money(paidCents)} this payment was for, so nothing was marked refunded on the site.`)
  }
  lines.push(`What the payment was for: ${list.map(describe).join('; ')}.`)
  if (entriesMarked > 0) {
    lines.push(`${entriesMarked === 1 ? 'The entry is' : `${entriesMarked} entries are`} now marked refunded on the site. No entry was withdrawn: withdraw the player on the event's Registration tab if they are not playing.`)
  }
  if (moneyGone && memberships.length > 0) {
    lines.push('A membership on this payment is still active on the site. If it should end, change it on the member\'s admin page.')
  }
  lines.push(`Stripe payment: ${intent}.`)
  await sendKept(env, 'refund_note', {
    to: env.CONTACT_EMAIL,
    subject,
    html: lines.map((l) => `<p>${escapeHtml(l)}</p>`).join(''),
    text: lines.join(' '),
  })
  return { rows: rows.size, entriesMarked }
}
