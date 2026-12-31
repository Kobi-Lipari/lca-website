// functions/utils/membership/membershipTerms.ts
//
// What each membership payment added, and taking it back when the money goes back.
//
// Every time a payment gives a member time (membershipActivation.ts), and every time a Family membership is passed on to
// a child (../family.ts), one row of membership_terms (migration 0116) keeps the membership as it was before, and as it
// was after. A payment refunded in full can then be taken out of the member's record exactly: the membership goes back
// to what it was before that payment, and everything bought since is added on again, a year at a time, by the same rule
// that added it the first time.
//
// Nothing is guessed. A member is changed only when the rows from that payment on, one after another, lead exactly to
// the membership the member has now. A payment from before the table was there has no row, and a date an admin or a
// script changed afterwards breaks the line; such a member is left alone, and the answer says why.

import type { MembershipState } from './renewal'
import { renewedFrom } from './renewal'
import { auditId } from '../admin/auditId'
import { isMissingTableOrColumn } from '../clubs/migrationLag'
import { SITE_ACTOR } from '../mail/kept'

/** One row of membership_terms. */
interface TermRow {
  id: number
  member_id: string
  /** The payment that gave the time; for a covered child, the guardian's, or null when it is not known which. */
  payment_id: string | null
  kind: 'bought' | 'covered'
  tier: string | null
  /** Louisiana's day it was given on. */
  day: string
  before_status: string
  before_expiry: string | null
  before_type: string | null
  /** For a covered child: the guardian's expiry that was passed on. */
  given_expiry: string | null
  after_expiry: string | null
  after_type: string | null
  taken_back_at: string | null
}

interface MemberNow extends MembershipState {
  id: string
  full_name: string
}

/** What came of one member on a refunded payment. */
export interface TakeBackLine {
  memberId: string | null
  name: string
  /**
   * taken: the membership was changed. same: the payment gave this member nothing they do not have from another one.
   * already: this payment was taken back before. unpaid: it never turned a membership on. older: there is no record of
   * what it added. changed: the membership was changed by something else since.
   */
  result: 'taken' | 'same' | 'already' | 'unpaid' | 'older' | 'changed'
  /** The membership now, for a line that changed one. */
  now?: MembershipState
  /** True for an older Family payment, whose children are not known either. */
  family?: boolean
}

export interface TakeBackPlan {
  lines: TakeBackLine[]
  /** The writes, to run in one batch. The first ones stop the whole batch when a member was changed since the plan was made. */
  statements: D1PreparedStatement[]
}

/** Whether a stored membership is the one a row left behind. The nightly run may have ended it since; nothing else may. */
function isStill(state: MembershipState, row: TermRow, day: string): boolean {
  if ((state.expiry ?? null) !== (row.after_expiry ?? null) || (state.type ?? null) !== (row.after_type ?? null)) return false
  return state.status === 'active' || (state.status === 'expired' && !!state.expiry && state.expiry < day)
}

const beforeOf = (row: TermRow): MembershipState => ({ status: row.before_status, expiry: row.before_expiry, type: row.before_type })
const later = (a: string | null, b: string | null) => (!a ? b : !b ? a : a > b ? a : b)

/** One member's rows from the first one the refund touches: whether they lead to the membership held now, and what is left without it. */
function replay(rows: TermRow[], refunded: ReadonlySet<string>, given: Map<string, MembershipState>, now: MembershipState, today: string) {
  const touched = (r: TermRow) => r.taken_back_at === null && r.payment_id !== null &&
    (r.kind === 'bought' ? refunded.has(r.payment_id) : given.has(r.payment_id))
  const start = rows.findIndex(touched)
  if (start < 0) return null
  const from = rows.slice(start)
  const live = from.filter((r) => r.taken_back_at === null)
  const whole = live.every((r, i) => i === 0 || isStill(beforeOf(r), live[i - 1], r.day)) && isStill(now, live[live.length - 1], today)
  if (!whole) return { whole: false as const }

  let state = beforeOf(live[0])
  const kept: TermRow[] = []
  const gone: TermRow[] = []
  /** The member's own state at each payment of theirs, which is what their children were given then. */
  const own = new Map<string, MembershipState>()
  for (const row of from) {
    if (row.taken_back_at === null) {
      const before = state
      if (row.kind === 'bought') {
        if (row.payment_id && refunded.has(row.payment_id)) gone.push(row)
        else state = { status: 'active', expiry: renewedFrom(before.expiry, row.day), type: row.tier ?? before.type }
      } else {
        const source = row.payment_id ? given.get(row.payment_id) : undefined
        const gives = !source || (source.type === 'family' && source.status === 'active' && (!source.expiry || source.expiry >= row.day))
        if (!gives) gone.push(row)
        else {
          const givenExpiry = source ? source.expiry : row.given_expiry
          state = { status: 'active', expiry: later(before.expiry, givenExpiry), type: 'family' }
          row.given_expiry = givenExpiry
        }
      }
      if (!gone.includes(row)) {
        kept.push({
          ...row, before_status: before.status, before_expiry: before.expiry, before_type: before.type,
          after_expiry: state.expiry, after_type: state.type,
        })
      }
    }
    if (row.kind === 'bought' && row.payment_id) own.set(row.payment_id, state)
  }
  // A membership whose last day has passed reads "expired", as the nightly run would write it.
  const left: MembershipState = state.status === 'active' && state.expiry && state.expiry < today ? { ...state, status: 'expired' } : state
  return { whole: true as const, left, kept, gone, own }
}

/**
 * Works out what the refund of these membership payments takes back, and the writes for it. Reads only; the caller runs
 * the writes with its own, in one batch.
 */
export async function planTakeBack(
  db: D1Database,
  payments: readonly { id: string; status: string; tier: string | null; name: string }[],
  today: string,
  why: string,
): Promise<TakeBackPlan> {
  const lines: TakeBackLine[] = []
  const paid = payments.filter((p) => p.status === 'completed')
  for (const p of payments) if (p.status !== 'completed') lines.push({ memberId: null, name: p.name, result: 'unpaid' })
  if (paid.length === 0) return { lines, statements: [] }

  const older = (p: (typeof paid)[number]): TakeBackLine => ({ memberId: null, name: p.name, result: 'older', family: p.tier === 'family' })
  let bought: TermRow[]
  try {
    bought = (await db.prepare("SELECT * FROM membership_terms WHERE kind = 'bought' AND payment_id IN (SELECT value FROM json_each(?))")
      .bind(JSON.stringify(paid.map((p) => p.id))).all<TermRow>()).results ?? []
  } catch (err) {
    if (!isMissingTableOrColumn(err)) throw err
    return { lines: [...lines, ...paid.map(older)], statements: [] }
  }
  for (const p of paid) {
    const row = bought.find((b) => b.payment_id === p.id)
    if (!row) lines.push(older(p))
    else if (row.taken_back_at !== null) lines.push({ memberId: row.member_id, name: p.name, result: 'already' })
  }
  const targets = bought.filter((b) => b.taken_back_at === null)
  if (targets.length === 0) return { lines, statements: [] }

  // The payers, and every child a payment of theirs has covered: taking one payment out moves the dates of the later ones.
  const owners = new Set(targets.map((t) => t.member_id))
  const { results: all = [] } = await db.prepare(
    `SELECT * FROM membership_terms
      WHERE member_id IN (SELECT value FROM json_each(?1))
         OR member_id IN (SELECT c.member_id FROM membership_terms c JOIN membership_terms b ON b.payment_id = c.payment_id AND b.kind = 'bought'
                           WHERE c.kind = 'covered' AND b.member_id IN (SELECT value FROM json_each(?1)))
      ORDER BY id`,
  ).bind(JSON.stringify([...owners])).all<TermRow>()
  const byMember = new Map<string, TermRow[]>()
  for (const row of all) byMember.set(row.member_id, [...(byMember.get(row.member_id) ?? []), row])
  const { results: held = [] } = await db.prepare(
    `SELECT id, full_name, membership_status AS status, membership_expiry AS expiry, membership_type AS type
       FROM members WHERE id IN (SELECT value FROM json_each(?))`,
  ).bind(JSON.stringify([...byMember.keys()])).all<MemberNow>()

  // Guardians first: what is left of theirs decides what their children keep. A child who had a payment of their own comes after.
  const rank = (m: MemberNow) => (!owners.has(m.id) ? 2 : byMember.get(m.id)!.some((r) => r.kind === 'covered') ? 1 : 0)
  const refunded = new Set(targets.map((t) => t.payment_id as string))
  const given = new Map<string, MembershipState>()
  const checks: D1PreparedStatement[] = []
  const writes: D1PreparedStatement[] = []
  for (const member of [...held].sort((a, b) => rank(a) - rank(b))) {
    const rows = byMember.get(member.id)!
    const outcome = replay(rows, refunded, given, member, today)
    if (!outcome || !outcome.whole) {
      // A child covered by a payment that could not be taken back from its payer is left as they are too.
      if (outcome || rows.some((r) => r.taken_back_at === null && r.payment_id !== null && refunded.has(r.payment_id))) {
        lines.push({ memberId: member.id, name: member.full_name, result: 'changed' })
      }
      continue
    }
    for (const [payment, state] of outcome.own) given.set(payment, state)
    const { left } = outcome
    const same = left.status === member.status && left.expiry === member.expiry && left.type === member.type
    lines.push({ memberId: member.id, name: member.full_name, result: same ? 'same' : 'taken', now: left })

    // Stops the whole batch (a row may not be without a member) if this member was changed after they were read.
    checks.push(db.prepare(
      `INSERT INTO membership_terms (member_id, kind, day, before_status)
       SELECT NULL, 'bought', '', ''
        WHERE NOT EXISTS (SELECT 1 FROM members WHERE id = ?1 AND membership_status = ?2 AND membership_expiry IS ?3 AND membership_type IS ?4)
           OR EXISTS (SELECT 1 FROM membership_terms WHERE member_id = ?1 AND id > ?5)`,
    ).bind(member.id, member.status, member.expiry, member.type, rows[rows.length - 1].id))
    for (const row of outcome.gone) {
      writes.push(db.prepare("UPDATE membership_terms SET taken_back_at = datetime('now') WHERE id = ?").bind(row.id))
    }
    for (const row of outcome.kept) {
      writes.push(db.prepare(
        `UPDATE membership_terms SET before_status = ?, before_expiry = ?, before_type = ?, given_expiry = ?, after_expiry = ?, after_type = ? WHERE id = ?`,
      ).bind(row.before_status, row.before_expiry, row.before_type, row.given_expiry, row.after_expiry, row.after_type, row.id))
    }
    if (same) continue
    writes.push(
      db.prepare('UPDATE members SET membership_status = ?, membership_expiry = ?, membership_type = ? WHERE id = ?')
        .bind(left.status, left.expiry, left.type, member.id),
      db.prepare(
        `INSERT INTO admin_audit_log (id, actor_id, actor_email, actor_label, action, target_member_id, target_label, detail)
         VALUES (?, NULL, NULL, ?, 'membership_refunded', ?, ?, ?)`,
      ).bind(auditId(), SITE_ACTOR, member.id, member.full_name, JSON.stringify({
        from: { status: member.status, expiry: member.expiry }, to: { status: left.status, expiry: left.expiry }, why,
      })),
    )
  }
  return { lines, statements: [...checks, ...writes] }
}

/**
 * The row for a payment about to give its member a year, to run in the same batch just before the member is changed. It
 * is written only while the payment is still unclaimed, as the member is changed.
 */
export function boughtRow(db: D1Database, p: { memberId: string; paymentId: string; tier: string | null; day: string; renewedSql: string }): D1PreparedStatement {
  return db.prepare(
    `INSERT INTO membership_terms (member_id, payment_id, kind, tier, day, before_status, before_expiry, before_type, after_expiry, after_type)
     SELECT id, ?4, 'bought', ?2, ?1, membership_status, membership_expiry, membership_type, ${p.renewedSql}, COALESCE(?2, membership_type)
       FROM members
      WHERE id = ?3 AND EXISTS (SELECT 1 FROM payments WHERE id = ?4 AND status != 'completed')`,
  ).bind(p.day, p.tier, p.memberId, p.paymentId)
}

/**
 * The row for a child about to be given their guardian's Family membership, to run just before the child is changed. One
 * is kept for each payment that covers the child, and another when the child's membership is changed again under it.
 */
export function coveredRow(
  db: D1Database,
  c: { childId: string; guardianId: string; paymentId: string | null; day: string; given: string | null; expiry: string | null },
): D1PreparedStatement {
  return db.prepare(
    `INSERT INTO membership_terms (member_id, payment_id, kind, day, before_status, before_expiry, before_type, given_expiry, after_expiry, after_type)
     SELECT id, ?3, 'covered', ?4, membership_status, membership_expiry, membership_type, ?5, ?6, 'family'
       FROM members
      WHERE id = ?1 AND guardian_id = ?2
        AND (membership_status <> 'active' OR membership_expiry IS NOT ?6 OR membership_type IS NOT 'family'
             OR NOT EXISTS (SELECT 1 FROM membership_terms t WHERE t.member_id = ?1 AND t.kind = 'covered' AND t.payment_id IS ?3 AND t.taken_back_at IS NULL))`,
  ).bind(c.childId, c.guardianId, c.paymentId, c.day, c.given, c.expiry)
}

/** The payment a guardian's Family membership rests on now: their last one, while the membership is still as it left it. */
export async function coveringPayment(db: D1Database, guardianId: string, guardian: MembershipState, day: string): Promise<string | null> {
  const last = await db.prepare("SELECT * FROM membership_terms WHERE member_id = ? AND taken_back_at IS NULL ORDER BY id DESC LIMIT 1")
    .bind(guardianId).first<TermRow>()
  return last && last.kind === 'bought' && isStill(guardian, last, day) ? last.payment_id : null
}
