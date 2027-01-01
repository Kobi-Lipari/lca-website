// functions/api/registrations/[id].ts
//
// Changes one entry: byes, section, withdrawal, check-in and payment status
// (updateRegistration). Sections come from the tournament_sections table; a
// section change moves the entry by name and section_id together, so the
// 0053 trigger that re-resolves section_id from the name stays out of it.
// The entry update and any repriced payment are written in one batch.
import { and, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm'
import type { BatchItem } from 'drizzle-orm/batch'
import type { Env } from '../../types'
import {
  isResponse,
  requireAuthedMember,
  requireTournamentManager,
} from '../../utils/auth'
import { canActFor } from '../../utils/family'
import { eligibilityProblem, formatGradeRange, parseGradeRange } from '../../utils/sectionRules'
import { SECTION_CHANGE_ON } from '../../utils/registration/sectionChange'
import { closeCheckoutsNow } from '../../utils/payments/closeCheckouts'
import { sectionWithRules } from '../../utils/events/sectionsRepo'
import { formatDate, formatTime } from '../../../domain/format'
import {
  errorResponse,
  handleOptions,
  jsonResponse,
  parseBody,
} from '../../utils/response'
import { recordAdminAction, type AuditEntry } from '../../utils/admin/audit'
import { escapeHtml } from '../../utils/email'
import { sendKept } from '../../utils/mail/kept'
import { getDb } from '../../db/client'
import { payments, registrations, tournaments } from '../../db/schema'
import { loadSections } from '../../utils/events/sectionsRepo'
import { priceEntry } from '../../utils/pricing'
import { sendRegistrationConfirmations } from '../../utils/registration/registrationEmails'
import { resolveSiteUrl } from '../../utils/site'
import { hasPassed } from '../../utils/time'
import { updateRegistrationRequestSchema } from '../../../domain/contracts/registration'
import { checkByeRequest } from '../../utils/registration/byes'
import { eventIsCancelled } from '../../utils/events/cancelColumn'
import { CANCELLED_REFUSALS } from '../../../domain/events/cancelled'
import { noPlaceFor } from '../../utils/registration/seats'
import {
  expireUnneededCheckoutsLater, madeByFamilyCheckout, pendingCheckoutSessions,
} from '../../utils/payments/staleCheckouts'

/** The refusal a player gets for a move that would change the fee of an entry in a household order that is not settled. */
export const ORDER_HOLDS_FEE = 'This entry is part of a household order that is waiting for payment, so its fee cannot change yet. Pay for the order or cancel it first, then change the section.'

/**
 * The instant a stored registered_at stands for. SQLite's datetime('now')
 * writes UTC with no zone ("2026-10-24 19:00:00"); a value that carries its
 * own zone is read as it says. Now, when the value cannot be read.
 */
function storedUtcToMs(stored: string | null | undefined): number {
  const v = (stored ?? '').trim()
  const ms = /[zZ]$|[+-]\d{2}:?\d{2}$/.test(v) ? Date.parse(v) : Date.parse(`${v.replace(' ', 'T')}Z`)
  return Number.isFinite(ms) ? ms : Date.now()
}

function parseStoredByes(raw: string | null): number[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPatch: PagesFunction<Env> = async (context) => {
  const registrationId = context.params.id as string

  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed

  const registration = await context.env.DB.prepare(
    'SELECT * FROM registrations WHERE id = ?',
  ).bind(registrationId).first<{
    id: string
    tournament_id: string
    member_id: string
    section: string
    section_id: string | null
    /** The grade range confirmed at entry, "min-max" (K = 0), or null. */
    grade: string | null
    payment_status: string
    bye_rounds: string | null
    withdrawn_at: string | null
    checked_in_at: string | null
    registered_at: string
  }>()

  if (!registration) return errorResponse('Registration not found', 404)

  // Owner may edit their own registration; otherwise require tournament-scoped
  // manager rights (admin / director of THIS tournament), not a global role check.
  // The manager check runs even for owners so an owner-who-is-also-TD can set
  // payment status on their own row.
  // A parent acts for their children's entries as if they were their own.
  const isOwner = await canActFor(context.env.DB, authed.member.id, registration.member_id)
  const managerResult = await requireTournamentManager(
    context.request,
    context.env,
    registration.tournament_id,
  )
  const isManager = !isResponse(managerResult)

  if (!isOwner && !isManager) {
    return errorResponse('Forbidden', 403)
  }

  const body = await parseBody(context.request, updateRegistrationRequestSchema)
  if (isResponse(body)) return body

  if (
    body.byeRounds === undefined &&
    body.section === undefined &&
    body.paymentStatus === undefined &&
    body.withdrawn === undefined &&
    body.checkedIn === undefined
  ) {
    return errorResponse('No editable fields provided', 400)
  }

  const db = getDb(context.env.DB)
  const [tournament] = await db.select({
    name: tournaments.name,
    rounds: tournaments.rounds,
    entryFee: tournaments.entryFee,
    earlyDeadline: tournaments.earlyDeadline,
    earlyDiscount: tournaments.earlyDiscount,
    lateAfter: tournaments.lateAfter,
    lateFee: tournaments.lateFee,
    registrationStatus: tournaments.registrationStatus,
    registrationClosesAt: tournaments.registrationClosesAt,
  }).from(tournaments).where(eq(tournaments.id, registration.tournament_id))

  if (!tournament) return errorResponse('Tournament not found', 404)

  // A cancelled event takes nobody back in and moves nobody: a reinstatement is a new place, and a section move
  // reprices a fee nobody is to pay. Withdrawing, byes, check-in and recording money stay as they were.
  if ((body.withdrawn === false || (body.section !== undefined && body.section !== registration.section))
    && (await eventIsCancelled(context.env.DB, registration.tournament_id))) {
    return errorResponse(isManager ? CANCELLED_REFUSALS.manage : CANCELLED_REFUSALS.change, 409)
  }

  const changes: Partial<typeof registrations.$inferInsert> = {}
  // A repriced payment, written in the same batch as the entry.
  const paymentQueries: BatchItem<'sqlite'>[] = []
  let feeNote: string | undefined
  // A section move that left nothing due settled the entry, which sends its confirmation.
  let settledFree = false
  // A settled entry a manager moved to a section with another fee: the organizers are told what to collect or refund.
  let paidSectionMove: { fromSection: string; toSection: string; oldAmount: number; newAmount: number } | null = null
  let selfWithdrawal = false
  // The payment pages a player's own move closed before its fee changed (changeSection): every unpaid row still
  // pointing at one is taken off it in the same batch as the move.
  let closedCheckouts: string[] = []
  // What a player's own move did to the fee, said back to them (changeSection).
  let ownFeeNote: string | undefined
  // Written to the activity log only after the update succeeds.
  const auditEntries: AuditEntry[] = []
  const actor = isResponse(managerResult) ? authed.member : managerResult.member
  const isAdmin = actor.role === 'lca_admin'
  const player = await context.env.DB.prepare('SELECT full_name, role FROM members WHERE id = ?')
    .bind(registration.member_id).first<{ full_name: string; role: string | null }>()
  const playerLabel = `${player?.full_name ?? 'Player'} (${tournament.name})`

  // ── Withdrawal / reinstatement (manager only) ─────────────────────────────
  if (body.withdrawn !== undefined) {
    if (!isManager) {
      // Players may withdraw themselves (never reinstate) until round 1 of
      // their section is paired; after that the director handles it.
      if (!body.withdrawn) {
        return errorResponse('Ask the tournament director to reinstate you', 403)
      }
      const paired = await context.env.DB.prepare(
        `SELECT 1 FROM tournament_games WHERE tournament_id = ? AND section = ? LIMIT 1`,
      ).bind(registration.tournament_id, registration.section).first()
      if (paired) {
        return errorResponse('Pairings are already out. Please tell the tournament director you are withdrawing.', 403)
      }
      selfWithdrawal = true
    }
    if (body.withdrawn && registration.withdrawn_at) {
      return errorResponse('This player is already withdrawn', 400)
    }
    if (!body.withdrawn && !registration.withdrawn_at) {
      return errorResponse('This player is not withdrawn', 400)
    }
    changes.withdrawnAt = body.withdrawn ? new Date().toISOString() : null
    auditEntries.push({
      action: body.withdrawn ? 'registration_withdraw' : 'registration_reinstate',
      targetMemberId: registration.member_id,
      targetLabel: playerLabel,
      detail: { registration_id: registrationId, tournament_id: registration.tournament_id },
    })
  }

  // ── Check-in (manager only) ───────────────────────────────────────────────
  if (body.checkedIn !== undefined) {
    if (!isManager) {
      return errorResponse('Only a tournament manager can check players in', 403)
    }
    if (body.checkedIn && registration.withdrawn_at) {
      return errorResponse('Reinstate this player before checking them in', 400)
    }
    changes.checkedInAt = body.checkedIn ? new Date().toISOString() : null
  }

  // ── Payment status (manager only) ─────────────────────────────────────────
  if (body.paymentStatus !== undefined) {
    if (!isManager) {
      return errorResponse('Only a tournament manager can change payment status', 403)
    }
    // Directors and club reps record cash at the door. Refunds, and anything
    // touching a card payment, stay with admins: marking a card payment
    // "refunded" here moves no money in Stripe, and marking it "pending"
    // would hide that it was paid.
    if (!isAdmin) {
      if (body.paymentStatus === 'refunded' || registration.payment_status === 'refunded') {
        return errorResponse('Only an LCA admin can record refunds', 403)
      }
      const card = await context.env.DB.prepare(
        `SELECT 1 FROM payments
          WHERE reference_id = ? AND type = 'tournament'
            AND (stripe_payment_intent IS NOT NULL OR (stripe_session_id IS NOT NULL AND status = 'completed'))
          LIMIT 1`,
      ).bind(registrationId).first()
      if (card) {
        return errorResponse('This entry was paid by card. Ask an LCA admin to change it.', 403)
      }
    }
    if (body.paymentStatus !== registration.payment_status) {
      changes.paymentStatus = body.paymentStatus
      auditEntries.push({
        action: 'payment_change',
        targetMemberId: registration.member_id,
        targetLabel: playerLabel,
        detail: {
          registration_id: registrationId,
          tournament_id: registration.tournament_id,
          from: registration.payment_status,
          to: body.paymentStatus,
        },
      })
    }
  }

  // ── Section change ─────────────────────────────────────────────────────────
  const sectionChanging =
    body.section !== undefined && body.section !== registration.section
  // What a move's repricing may change, kept so a held fee can put it back.
  const paymentStatusBeforeMove = changes.paymentStatus

  if (body.section !== undefined && sectionChanging) {
    if (registration.withdrawn_at) {
      return errorResponse('Reinstate this player before changing their section', 400)
    }

    // Only a live section takes entries; the entry's current one may since
    // have been archived, so it is looked up among all of them.
    const sections = await loadSections(db, registration.tournament_id, { includeArchived: true })
    const target = sections.find((s) => s.archivedAt === null && s.name === body.section)
    if (!target) {
      return errorResponse('Invalid section', 400)
    }
    const current = sections.find((s) => s.id === registration.section_id)
      ?? sections.find((s) => s.name === registration.section)

    // A player (or their parent) moving their own entry meets the section's
    // rules, as a new entry does (functions/api/registrations.ts): the
    // rating on file now, and the grade range confirmed at entry. Directors
    // and LCA admins can still place a player in any section by hand
    // (domain/events/sectionRules.ts). The event's player limit is checked
    // only where a move would confirm an entry that holds no place yet
    // (FULL_TO_MOVE, below); any other move adds no one.
    if (!isManager) {
      // Once registration has closed, a new entry is refused
      // (functions/api/registrations.ts and batch.ts), and so is a move:
      // the same two tests, the status the director set and the auto-close
      // time. The director can still move the player.
      if (tournament.registrationStatus !== 'open' || hasPassed(tournament.registrationClosesAt)) {
        return errorResponse('Registration is closed for this tournament, so the section cannot be changed online now. Ask the tournament director to move the player.', 400)
      }
      const rated = await context.env.DB.prepare('SELECT uscf_rating FROM members WHERE id = ?')
        .bind(registration.member_id).first<{ uscf_rating: number | null }>()
      // The grade range the player or parent ticked for the new section (changeSection), as an entry sends it; else
      // the one confirmed at entry. A range that does not fit the new section is refused below, as at entry.
      const ticked = SECTION_CHANGE_ON ? parseGradeRange(body.gradeRange ?? null) : null
      const problem = eligibilityProblem(sectionWithRules(target), {
        rating: rated?.uscf_rating ?? null,
        gradeRange: ticked ?? parseGradeRange(registration.grade),
      })
      if (!problem && ticked) changes.grade = formatGradeRange(ticked)
      // A move with no box ticked sends the player to the director instead.
      if (problem) {
        return errorResponse(problem.replace(/ Tick the box to confirm the player is\.$/, ' Ask the tournament director to move the player.'), 400)
      }
    }

    // Can't move a player who has already been paired — it would corrupt
    // standings and prior-game history in the old section.
    const existingGame = await context.env.DB.prepare(
      `SELECT id FROM tournament_games
       WHERE tournament_id = ? AND (white_member_id = ? OR black_member_id = ?)
       LIMIT 1`,
    )
      .bind(registration.tournament_id, registration.member_id, registration.member_id)
      .first()

    if (existingGame) {
      return errorResponse(
        'This player has already been paired and cannot change sections',
        400,
      )
    }

    changes.section = target.name
    changes.sectionId = target.id

    // Reconcile the payment: the payment row was priced for the old section.
    const oldFee = current?.feeRegular ?? tournament.entryFee
    const newFee = target.feeRegular ?? tournament.entryFee

    const payment = await context.env.DB.prepare(
      `SELECT id, status, created_at FROM payments WHERE reference_id = ? AND type = 'tournament'`,
    ).bind(registrationId).first<{ id: string; status: string; created_at: string }>()

    // The entry owes what entering the new section would have cost at the
    // moment its payment was priced: when the entry was made, or, for a spot
    // offered from the waitlist, when the offer was made (waitlist.ts prices
    // it then). An entry priced in the early window keeps the early price, a
    // late one keeps the late fee, and a section's own early or late price
    // counts. With no payment row, the entry's own time is used. priceEntry
    // never goes below 0 and adds nothing to a free section.
    //
    // A walk-in is the exception. Its entrant is a guest member that the
    // walk-in desk made (functions/api/admin/tournaments/[id]/walk-ins.ts),
    // and it was charged the section's bare fee at the door, with no early
    // or late line, so it owes the new section's bare fee.
    const walkIn = player?.role === 'guest'
    const pricing = {
      entry_fee: tournament.entryFee,
      early_deadline: tournament.earlyDeadline,
      early_discount: tournament.earlyDiscount,
      late_after: tournament.lateAfter,
      late_fee: tournament.lateFee,
    }
    const pricedMs = storedUtcToMs(payment?.created_at ?? registration.registered_at)
    const oldAmount = walkIn ? oldFee : priceEntry(current ?? {}, pricing, pricedMs).amount
    const newAmount = walkIn ? newFee : priceEntry(target, pricing, pricedMs).amount

    // An entry already settled (paid by card, or marked paid or refunded on
    // the site) is not repriced. A player may not move it to a section with
    // another fee: a dearer one would leave it marked paid and short, and a
    // cheaper one would leave money to give back, and neither has a page that
    // takes or returns the difference. The director or an LCA admin moves it,
    // which is the approval: the organizers are told what to collect or
    // refund, and the move is written in the activity log.
    const settled = payment?.status === 'completed'
      || registration.payment_status === 'paid' || registration.payment_status === 'refunded'
    if (settled && oldAmount !== newAmount) {
      if (!isManager) {
        return errorResponse(paidMoveRefusal(oldAmount, newAmount), 409)
      }
      paidSectionMove = { fromSection: registration.section, toSection: target.name, oldAmount, newAmount }
    }

    if (payment?.status === 'pending' && registration.payment_status === 'pending' && (oldFee !== newFee || oldAmount !== newAmount)) {
      // An unpaid online entry holds no place (utils/registration/seats.ts). Moved to a section with nothing due it
      // would be confirmed, which takes one, so a player's own move is refused once the event has filled, as Pay now
      // is. The director can still place the player by hand.
      if (newAmount <= 0 && !isManager && await noPlaceFor(context.env.DB, registration.tournament_id, registrationId)) {
        return errorResponse(FULL_TO_MOVE, 409)
      }
      if (newAmount <= 0) {
        // Nothing is due now, so the entry is settled as a free entry is at
        // registration (functions/api/registrations.ts): the payment is
        // completed, the entry paid, and the confirmation sent.
        paymentQueries.push(db.update(payments).set({ amount: 0, status: 'completed' }).where(eq(payments.id, payment.id)))
        changes.paymentStatus = 'paid'
        settledFree = true
      } else {
        paymentQueries.push(db.update(payments).set({ amount: newAmount }).where(eq(payments.id, payment.id)))
      }
      if (SECTION_CHANGE_ON && !isManager && oldAmount !== newAmount) {
        ownFeeNote = newAmount <= 0 ? 'Nothing is due for this section, so the entry is confirmed.' : `The entry fee is now $${newAmount}.`
      }
    } else if (paidSectionMove) {
      feeNote = paidMoveNote(oldAmount, newAmount)
    }

    // Every move that changes what the entry owes is written in the activity
    // log, whoever makes it, with both sections and both amounts.
    if (oldAmount !== newAmount) {
      auditEntries.push({
        action: 'payment_change',
        targetMemberId: registration.member_id,
        targetLabel: playerLabel,
        detail: {
          registration_id: registrationId,
          tournament_id: registration.tournament_id,
          kind: 'section_fee',
          from: `${registration.section}, $${oldAmount}`,
          to: `${target.name}, $${newAmount}`,
          entry_payment: registration.payment_status,
        },
      })
    }
  }

  // ── Bye rounds ─────────────────────────────────────────────────────────────
  if (body.byeRounds !== undefined) {
    // The rules every way of entering shares (utils/registration/byes.ts),
    // answered in this route's own words.
    const byes = checkByeRequest(body.byeRounds, tournament.rounds)
    if (!byes.ok && byes.problem === 'malformed') {
      return errorResponse('byeRounds must be an array of whole numbers', 400)
    }
    if (!byes.ok && byes.problem === 'too-many') {
      return errorResponse(
        `You can request at most ${byes.maxByes} bye${byes.maxByes !== 1 ? 's' : ''} (one less than total rounds)`,
        400,
      )
    }
    // Every refusal returns here or just below, so this is read only for byes that passed.
    const newByes = byes.ok ? byes.byeRounds : []
    const invalidRound = !byes.ok && byes.problem === 'no-such-round' ? byes.round : undefined
    if (invalidRound !== undefined) {
      return errorResponse(`Round ${invalidRound} is not valid for this tournament`, 400)
    }

    // Lock byes for rounds already paired in this player's (effective) section.
    // Changing history after pairings are posted corrupts the record. Applies
    // to managers too — a TD adjusts a paired round through the results table.
    const effectiveSection = sectionChanging ? (body.section as string) : registration.section
    const pairedRow = await context.env.DB.prepare(
      `SELECT MAX(round) as max_round FROM tournament_games
       WHERE tournament_id = ? AND section = ?`,
    )
      .bind(registration.tournament_id, effectiveSection)
      .first<{ max_round: number | null }>()

    const lockedThrough = pairedRow?.max_round ?? 0
    if (lockedThrough > 0) {
      const oldByes = parseStoredByes(registration.bye_rounds)
      for (let r = 1; r <= lockedThrough; r++) {
        if (oldByes.includes(r) !== newByes.includes(r)) {
          return errorResponse(
            isManager
              ? `Round ${r} has already been paired, so its byes cannot be changed here. On the Rounds tab, under Pairings & results, you can give an unpaired player a half-point or zero-point bye, or change the result on their board.`
              : `Round ${r} has already been paired, so your byes for it cannot be changed. Please tell the tournament director.`,
            400,
          )
        }
      }
    }

    changes.byeRounds = newByes.length > 0 ? JSON.stringify(newByes) : null
  }

  // A family checkout settles every payment row that carries its session id,
  // at whatever each row now says (functions/api/stripe/webhook.ts), while
  // Stripe charges the price the checkout was made with. A repriced row left
  // on it would be marked paid at an amount nobody paid; a row taken off it
  // would leave its share of the checkout charged with no entry to show for
  // it. So the fee stays as it is while such a checkout can still be paid: a
  // checkout lasts at most a day and Stripe retries a late webhook for up to
  // three, the window the member delete uses (functions/api/admin/members/[id].ts).
  // The rows of one family checkout are all written when it starts
  // (functions/api/registrations/batch.ts), so created_at is its start.
  //
  // A row is on one when another row shares its session id, or when the
  // entry was written by a family checkout (madeByFamilyCheckout), which is
  // how a family checkout of one paid entry is known. The latter holds even
  // after Pay now: a row may keep the family checkout's session id then, and
  // that checkout can still settle it.
  //
  // A player is refused. A director or an LCA admin moves the entry and the
  // fee is left as it was, for them to settle by hand.
  // A household order charges the total it was made with, and settles every entry on it when that total is paid
  // (functions/utils/registration/householdOrders.ts). A row repriced while the order is waiting, or being checked,
  // would be marked paid at a fee nobody paid: an entry made in a free section and moved to a dear one would be paid
  // for nothing. So the fee stays as it is while the order is open. A player is refused; a director or an LCA admin
  // moves the entry and the fee is left as it was, for them to settle by hand. A database with no orders table yet
  // holds no order.
  if (paymentQueries.length > 0) {
    const inOrder = await context.env.DB.prepare(
      `SELECT o.id FROM registration_order_lines l JOIN registration_orders o ON o.id = l.order_id
        WHERE l.registration_id = ? AND l.kind = 'entry' AND o.status IN ('pending', 'review') LIMIT 1`,
    ).bind(registrationId).first<{ id: string }>().catch(() => null)
    if (inOrder && !isManager) return errorResponse(ORDER_HOLDS_FEE, 409)
    if (inOrder) {
      paymentQueries.length = 0
      settledFree = false
      if (paymentStatusBeforeMove === undefined) delete changes.paymentStatus
      else changes.paymentStatus = paymentStatusBeforeMove
      feeNote = 'Fee left as it was because this entry is part of a household order that is not settled yet. Settle any difference by hand.'
    }
  }

  if (paymentQueries.length > 0) {
    const familyEntry = madeByFamilyCheckout(registrationId, registration.tournament_id) ? 1 : 0
    const holdFrom = new Date(Date.now() - FAMILY_CHECKOUT_HOLD_MS).toISOString().slice(0, 19).replace('T', ' ')
    const onFamilyCheckout = await context.env.DB.prepare(
      `SELECT p.amount, p.created_at FROM payments p
        WHERE p.reference_id = ?1 AND p.type = 'tournament' AND p.status = 'pending'
          AND p.stripe_session_id IS NOT NULL AND p.created_at > ?3
          AND (EXISTS (SELECT 1 FROM payments o WHERE o.stripe_session_id = p.stripe_session_id AND o.id <> p.id)
            OR ?2 = 1)
        LIMIT 1`,
    ).bind(registrationId, familyEntry, holdFrom).first<{ amount: number; created_at: string }>()
    // With changeSection on, the player's or parent's move goes ahead once that payment page is closed and known to
    // be unpaid (utils/payments/closeCheckouts.ts): nobody can then pay it at the old price. Every unpaid entry on
    // the page is taken off it with the move, and each is paid from My LCA after that.
    if (onFamilyCheckout && !isManager && SECTION_CHANGE_ON) {
      const open = await pendingCheckoutSessions(context.env.DB, [registrationId])
      const closed = await closeCheckoutsNow(context.env.STRIPE_SECRET_KEY, open)
      if (closed === 'paid') return errorResponse(JUST_PAID, 409)
      if (closed === 'unknown') return errorResponse(PAGE_NOT_CLOSED, 409)
      closedCheckouts = open
      feeNote = FAMILY_PAGE_CLOSED
    }
    if (onFamilyCheckout && !isManager && !SECTION_CHANGE_ON) {
      const holdEnds = Date.parse(`${onFamilyCheckout.created_at.replace(' ', 'T')}Z`) + FAMILY_CHECKOUT_HOLD_MS
      return errorResponse(
        `This entry's $${onFamilyCheckout.amount} fee is part of a family checkout that can still be paid, so the fee cannot change yet. Pay that checkout first, or the section can change after ${formatDate(holdEnds)}, ${formatTime(holdEnds)}.`,
        409,
      )
    }
    if (onFamilyCheckout && isManager) {
      paymentQueries.length = 0
      // Nothing was settled, so no confirmation goes out for a move to a free section.
      settledFree = false
      if (paymentStatusBeforeMove === undefined) delete changes.paymentStatus
      else changes.paymentStatus = paymentStatusBeforeMove
      feeNote = `Fee left at $${onFamilyCheckout.amount} because a family checkout for this entry can still be paid. Settle any difference by hand.`
    }
  }

  // A withdrawal, a fee that changes here, or a payment a manager records
  // leaves the entry's checkout stale: a withdrawn entry owes nothing, a
  // repriced one is charged the old price there, and one recorded as paid
  // is paid. That checkout is closed once the write is done. A fee held for
  // a family checkout above was not changed, so that checkout stays open.
  // The sessions are read before the write, which completes a row moved to a
  // free section; which of them no other entry still needs is read after it,
  // so two children withdrawn at once still close their family's checkout.
  const recordedPaid = changes.paymentStatus === 'paid' && body.paymentStatus === 'paid'
  const checkoutsBefore = body.withdrawn === true || paymentQueries.length > 0 || recordedPaid
    ? await pendingCheckoutSessions(context.env.DB, [registrationId])
    : []

  if (Object.keys(changes).length > 0) {
    // A reprice is planned from the payment row and the entry as they were read above. A card payment can land in
    // between (the webhook, or the payer's return from Stripe): the row is then completed at what was charged, and
    // writing the new fee over it would record a payment nobody made, on an entry now in the dearer section. So the
    // batch first checks that both are still unpaid, and changes nothing when they are not.
    const repriceGuard = paymentQueries.length > 0
      ? [db.select({ guard: sql`json_extract('{}', ${sql.raw(`'${REPRICE_GUARD_PATH} '`)} || ${registrations.id})` })
          .from(registrations)
          .where(and(
            eq(registrations.id, registrationId),
            sql`(${registrations.paymentStatus} <> 'pending' OR NOT EXISTS (
              SELECT 1 FROM payments p WHERE p.reference_id = ${registrationId} AND p.type = 'tournament' AND p.status = 'pending'))`,
          ))]
      : []
    // A withdrawal or a reinstatement is written only while the entry is
    // still as it was read, by the same statement that tests it. Two presses
    // at once then make one change: the second is answered as a press after
    // the first is, and writes no activity row and sends no email.
    const stillAsRead = body.withdrawn === undefined
      ? eq(registrations.id, registrationId)
      : and(eq(registrations.id, registrationId), body.withdrawn ? isNull(registrations.withdrawnAt) : isNotNull(registrations.withdrawnAt))
    const entryUpdate = db.update(registrations).set(changes).where(stillAsRead)
    let results: unknown[]
    try {
      // The pages closed above take no payment now, so no unpaid row is left pointing at one.
      const pagesCleared = closedCheckouts.length > 0
        ? [db.update(payments).set({ stripeSessionId: null }).where(and(eq(payments.status, 'pending'), inArray(payments.stripeSessionId, closedCheckouts)))]
        : []
      results = (await db.batch([...repriceGuard, ...paymentQueries, ...pagesCleared, entryUpdate] as unknown as [typeof entryUpdate])) as unknown[]
    } catch (err) {
      if (isRepriceGuard(err)) return errorResponse(PAYMENT_MOVED, 409)
      throw err
    }
    const written = (results[results.length - 1] as { meta?: { changes?: number } } | undefined)?.meta?.changes ?? 0
    if (body.withdrawn !== undefined && written === 0) {
      return errorResponse(body.withdrawn ? 'This player is already withdrawn' : 'This player is not withdrawn', 400)
    }
    expireUnneededCheckoutsLater(context, context.env.DB, checkoutsBefore, [registrationId])
    for (const entry of auditEntries) await recordAdminAction(context.env.DB, actor, entry)
    if (settledFree) {
      await sendRegistrationConfirmations(
        context.env, resolveSiteUrl(context.env, context.request), [registrationId],
      )
    }
  }

  // A settled entry moved by a manager to a section with another fee: the
  // organizers are told the difference to collect or refund, so it is not
  // left to be noticed. Sent only when the move was written.
  if (paidSectionMove && Object.keys(changes).length > 0 && context.env.CONTACT_EMAIL) {
    const { fromSection, toSection, oldAmount, newAmount } = paidSectionMove
    const owed = newAmount > oldAmount
    const difference = Math.abs(newAmount - oldAmount)
    const lines = [
      `${playerLabel} was moved from ${fromSection} ($${oldAmount}) to ${toSection} ($${newAmount}) after the entry was settled.`,
      owed
        ? `The player owes $${difference} more. Collect it at the event, or ask them to pay it, and record it by hand.`
        : `The player paid $${difference} more than the new section costs. Refund it in the Stripe dashboard, or keep it by agreement.`,
    ]
    await sendKept(context.env, 'refund_note', {
      to: context.env.CONTACT_EMAIL,
      subject: owed
        ? `Section moved after payment: ${playerLabel}, $${difference} to collect`
        : `Section moved after payment: ${playerLabel}, $${difference} to refund`,
      html: lines.map((l) => `<p>${escapeHtml(l)}</p>`).join(''),
      text: lines.join(' '),
    })
  }

  // A player who paid by card and withdrew needs a refund decision from
  // the organizers; tell them rather than leaving it to be noticed.
  if (selfWithdrawal && registration.payment_status === 'paid') {
    const card = await context.env.DB.prepare(
      `SELECT amount FROM payments WHERE reference_id = ? AND type = 'tournament' AND stripe_payment_intent IS NOT NULL LIMIT 1`,
    ).bind(registrationId).first<{ amount: number }>()
    if (card && context.env.CONTACT_EMAIL) {
      await sendKept(context.env, 'refund_note', {
        to: context.env.CONTACT_EMAIL,
        subject: `Withdrawal: ${playerLabel}, paid $${card.amount}`,
        html: `<p>${escapeHtml(playerLabel)} withdrew online and had paid $${card.amount} by card.</p><p>Decide on a refund in the Stripe dashboard. An admin can mark it refunded on the event's Registration tab.</p>`,
        text: `${playerLabel} withdrew online and had paid $${card.amount} by card. Decide on a refund in Stripe; an admin can mark it refunded on the event's Registration tab.`,
      })
    }
  }

  const updated = await context.env.DB.prepare(
    'SELECT * FROM registrations WHERE id = ?',
  ).bind(registrationId).first<Record<string, unknown>>()

  // Return bye_rounds parsed, matching the GET handler's shape.
  const responseRegistration = updated
    ? { ...updated, bye_rounds: parseStoredByes(updated.bye_rounds as string | null) }
    : null

  const notes = [ownFeeNote, feeNote].filter((note): note is string => !!note)
  return jsonResponse({ registration: responseRegistration, feeNote: notes.length > 0 ? notes.join(' ') : null })
}

/** A player's move to a section with nothing due, for an entry that holds no place in an event that has since filled. */
export const FULL_TO_MOVE = 'This tournament is full now, so the entry could not be confirmed in that section and nothing was changed. Ask the tournament director about a spot.'

/** The answer when a payment for the entry landed while its section was being changed: nothing was changed. */
export const PAYMENT_MOVED = 'A payment for this entry came in while the section was being changed, so nothing was changed. Please look at the entry again.'

/** What the reprice guard raises: json_extract with a malformed path, as the repo's other batch guards raise it. */
const REPRICE_GUARD_PATH = '$entry payment changed'
const REPRICE_GUARD_ERROR = `bad JSON path: '${REPRICE_GUARD_PATH}`

/** True when a batch failed because the reprice guard raised; the error's causes are read too. */
function isRepriceGuard(err: unknown): boolean {
  for (let e: unknown = err, depth = 0; e != null && depth < 5; depth++) {
    const message = typeof e === 'object' && typeof (e as { message?: unknown }).message === 'string'
      ? (e as { message: string }).message
      : String(e)
    if (message.includes(REPRICE_GUARD_ERROR)) return true
    e = typeof e === 'object' ? (e as { cause?: unknown }).cause : undefined
  }
  return false
}

/** A player's move whose payment page turned out to be paid while it was being closed: nothing was changed. */
export const JUST_PAID = 'A payment for this entry has just gone through, so its section was not changed. Reload the page to see it.'

/** A player's move whose open payment page could not be shown closed: nothing was changed. */
export const PAGE_NOT_CLOSED = 'A payment page is still open for this entry and could not be closed just now, so its fee cannot change yet. Try again in a few minutes, or ask the tournament director to move the player.'

/** The note a player gets when their move closed a family payment page. */
export const FAMILY_PAGE_CLOSED = 'The payment page that was open for your family has been closed, so nothing can be paid at the old price. Pay for each entry from My LCA.'

/** The refusal a player gets for moving a settled entry to a section with another fee. */
export function paidMoveRefusal(oldAmount: number, newAmount: number): string {
  return newAmount > oldAmount
    ? `This entry is already paid at $${oldAmount}, and that section's fee is $${newAmount}. Ask the tournament director to move the player and collect the difference.`
    : `This entry is already paid at $${oldAmount}, and that section's fee is $${newAmount}. Ask the tournament director to move the player and settle the difference.`
}

/** The note a manager gets for moving a settled entry to a section with another fee; the organizers are emailed too. */
export function paidMoveNote(oldAmount: number, newAmount: number): string {
  return newAmount > oldAmount
    ? `Entry fee changed from $${oldAmount} to $${newAmount} after the entry was settled. The player owes $${newAmount - oldAmount}; collect it and record it by hand. The organizers were told.`
    : `Entry fee changed from $${oldAmount} to $${newAmount} after the entry was settled. $${oldAmount - newAmount} is to be refunded in the Stripe dashboard or kept by agreement. The organizers were told.`
}

/** How long a family checkout holds its entries' fees: a checkout lasts a day, and a late webhook comes within three. */
const FAMILY_CHECKOUT_HOLD_MS = 3 * 24 * 60 * 60 * 1000

// Whether an entry was written by a family checkout; kept here as well, where it was first defined.
export { madeByFamilyCheckout }
