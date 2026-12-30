// functions/utils/payments/memberPayments.ts
//
// What a member has paid, for My LCA's Payments list and its receipts
// (memberPayments): the payments on the member's own account and on their
// children's (a child is a member row whose guardian is the member, as
// utils/family.ts reads it). It only reads. It moves no money, changes no
// row and asks nothing of Stripe.
//
// What is listed, newest first:
// - a payment the site recorded as completed, above $0: an entry, a
//   membership, a donation made while signed in, and a charge that did not
//   settle an entry (settleTournament.ts writes it as an extra charge);
// - an entry the organizers marked paid or refunded by hand (cash at the
//   event), at the fee its payment row holds.
//
// What is never listed: a payment still waiting or failed, a free entry, and
// any payment on an account that is not the member's or a child's. One
// payment by its id answers nothing for anyone else: the same 404 as for an
// id that does not exist, so the answer does not say which ids are real.
//
// The date is when the checkout for the payment last began (checkout_at),
// which is within the day of the payment, or when the row was written for a
// payment with no checkout. The site keeps no time of the charge itself.

/**
 * Set: My LCA's Payments list and its receipts, GET /api/me/payments and GET /api/me/payments/:id, answer. Unset,
 * each answers 404 before it reads anything. Follows the site's switch memberPayments in src/lib/features.ts, turned
 * on in the same change; test/unit/member-payments-switch.test.ts holds the two equal.
 */
export const MEMBER_PAYMENTS_ON = true

/** The most payments one answer lists. */
export const MEMBER_PAYMENTS_LIMIT = 200

/** What a payment was for. */
export type MemberPaymentKind = 'entry' | 'membership' | 'donation' | 'extra'

/** How the site knows of the payment: a card checkout, or the organizers' own mark on the entry. */
export type MemberPaymentMethod = 'card' | 'recorded'

/** One payment as the list and the receipt read it (domain/contracts/memberPayments.ts). */
export interface MemberPayment {
  id: string
  kind: MemberPaymentKind
  /** What was paid for, in words: the event and section, the membership, "Donation". */
  what: string
  /** Who it was for, by name. */
  forName: string
  /** True when it was for the member reading the list, false for one of their children. */
  forSelf: boolean
  amountCents: number
  /** The payment's date as stored, UTC: "2026-11-02 15:04:05". */
  paidAt: string
  method: MemberPaymentMethod
  /** The organizers marked the entry refunded. The site moves no money back, so this is their mark, nothing more. */
  refunded: boolean
  /** The event the entry is in, for a link to it; null for anything else or an event no longer on the site. */
  eventId: string | null
}

export const MEMBERSHIP_WORDS: Readonly<Record<string, string>> = {
  adult: 'Adult membership',
  scholastic: 'Scholastic membership',
  family: 'Family membership',
  senior: 'Senior membership',
}

interface Row {
  id: string
  type: string
  reference_id: string
  amount: number
  status: string
  paid_at: string
  stripe_session_id: string | null
  stripe_payment_intent: string | null
  member_id: string
  for_name: string | null
  entry_status: string | null
  entry_section: string | null
  event_id: string | null
  event_name: string | null
}

/** The entry a tournament payment names: its own reference, or the part after "extra:" for an extra charge. */
const ENTRY_ID = `CASE WHEN p.reference_id LIKE 'extra:%' THEN substr(p.reference_id, 7) ELSE p.reference_id END`

/**
 * The read both endpoints share. ?1 is the member; ?2 is one payment's id, or null for the whole list; ?3 the most
 * rows. The member's own rows and their children's, and no one else's.
 */
const SQL = `
  SELECT p.id, p.type, p.reference_id, p.amount, p.status,
         COALESCE(p.checkout_at, p.created_at) AS paid_at,
         p.stripe_session_id, p.stripe_payment_intent, p.member_id,
         m.full_name AS for_name,
         r.payment_status AS entry_status, r.section AS entry_section,
         t.id AS event_id, t.name AS event_name
    FROM payments p
    JOIN members m ON m.id = p.member_id
    LEFT JOIN registrations r ON p.type = 'tournament' AND r.id = ${ENTRY_ID}
    LEFT JOIN tournaments t ON t.id = r.tournament_id
   WHERE p.member_id IN (SELECT ?1 UNION ALL SELECT id FROM members WHERE guardian_id = ?1)
     AND p.amount > 0
     AND (p.status = 'completed'
          OR (p.type = 'tournament' AND p.status = 'pending' AND p.reference_id NOT LIKE 'extra:%'
              AND r.payment_status IN ('paid', 'refunded')))
     AND (?2 IS NULL OR p.id = ?2)
   ORDER BY paid_at DESC, p.rowid DESC
   LIMIT ?3`

function shape(row: Row, memberId: string): MemberPayment {
  const extra = row.type === 'tournament' && row.reference_id.startsWith('extra:')
  const kind: MemberPaymentKind = extra ? 'extra' : row.type === 'tournament' ? 'entry' : row.type === 'membership' ? 'membership' : row.type === 'donation' ? 'donation' : 'extra'
  const event = row.event_name?.trim() || 'Tournament'
  const what = kind === 'entry'
    ? `Entry: ${event}${row.entry_section ? `, ${row.entry_section}` : ''}`
    : kind === 'membership'
      ? MEMBERSHIP_WORDS[row.reference_id] ?? 'LCA membership'
      : kind === 'donation'
        ? 'Donation'
        : row.type === 'tournament' ? `Extra charge: ${event}` : 'Payment'
  return {
    id: row.id,
    kind,
    what,
    forName: row.for_name?.trim() || 'Member',
    forSelf: row.member_id === memberId,
    amountCents: Math.round(row.amount * 100),
    paidAt: row.paid_at,
    method: row.status === 'completed' ? 'card' : 'recorded',
    // Only an entry's own payment follows the entry's mark; an extra charge is a charge of its own.
    refunded: kind === 'entry' && row.entry_status === 'refunded',
    eventId: row.type === 'tournament' ? row.event_id : null,
  }
}

/** The member's payments and their children's, newest first, at most MEMBER_PAYMENTS_LIMIT. One query. */
export async function listMemberPayments(db: D1Database, memberId: string): Promise<MemberPayment[]> {
  const { results } = await db.prepare(SQL).bind(memberId, null, MEMBER_PAYMENTS_LIMIT).all<Row>()
  return (results ?? []).map((row) => shape(row, memberId))
}

/** One payment by its id, or null when it is not the member's or a child's to read, or is not a listed payment. One query. */
export async function findMemberPayment(db: D1Database, memberId: string, paymentId: string): Promise<MemberPayment | null> {
  const row = await db.prepare(SQL).bind(memberId, paymentId, 1).first<Row>()
  return row ? shape(row, memberId) : null
}
