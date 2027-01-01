// functions/api/registrations/batch.ts
//
// Register several players for one tournament in a single checkout — a
// parent entering themselves and their children. The single-player flow in
// ../registrations.ts is unchanged; this sits beside it.
//
// Each player still gets their own registration and payment row, exactly as
// if they had registered alone, so everything downstream (the roster, the
// director's payment toggles, "pay now" on one pending entry, withdrawals)
// works per player. Only the Stripe checkout is shared: every paid entry's
// payment row carries the same session id, and the webhook settles them all.
//
// The sections are read once, from the tournament_sections table (live rows
// only, so a removed section takes no new entries), and every entry written
// here carries its section_id.
import { mayList, type ApprovalEvent } from '../../../domain/events/approval'
import type { Env } from '../../types'
import { isResponse, requireAuthedMember } from '../../utils/auth'
import { finishProfileFirst, mustFinishProfile } from '../../utils/finishProfile'
import { canActFor } from '../../utils/family'
import { createCheckoutSession } from '../../utils/stripe'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../utils/response'
import { sendRegistrationConfirmations } from '../../utils/registration/registrationEmails'
import { resolveSiteUrl } from '../../utils/site'
import { hasPassed } from '../../utils/time'
import { eligibilityProblem, formatGradeRange, parseGradeRange } from '../../utils/sectionRules'
import { priceEntry } from '../../utils/pricing'
import { getDb } from '../../db/client'
import { loadSections, sectionWithRules } from '../../utils/events/sectionsRepo'
import { batchRegistrationRequestSchema } from '../../../domain/contracts/registration'
import { markCheckoutStarted } from '../../utils/payments/checkoutStarted'
import { expireCheckoutsLater } from '../../utils/payments/staleCheckouts'
import { checkByeRequest } from '../../utils/registration/byes'
import { membershipRefusal } from '../../utils/registration/membershipGate'
import { guardedEntryStatements } from '../../utils/registration/guardedEntries'
import { pauseRefusal } from '../../utils/pauses'
import { CANCELLED_REFUSALS, isCancelled } from '../../../domain/events/cancelled'
import { placesTaken } from '../../utils/registration/seats'

const MAX_ENTRIES = 9

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed
  const payer = authed.member
  // An account made ahead with no name yet would put the placeholder on the entry list and the payment (decision 103).
  if (mustFinishProfile(payer)) return finishProfileFirst()
  const db = context.env.DB

  // Each entry is one player: memberId omitted means the signed-in member,
  // and gradeRange is the range they confirmed, "min-max" (K = 0).
  const body = await parseBody(context.request, batchRegistrationRequestSchema)
  if (isResponse(body)) return body
  const entries = body.entries
  if (entries.length === 0) {
    return errorResponse('Choose at least one player.', 400)
  }
  if (entries.length > MAX_ENTRIES) {
    return errorResponse(`At most ${MAX_ENTRIES} players can be registered at once`, 400)
  }

  const tournament = await db.prepare('SELECT * FROM tournaments WHERE id = ?')
    .bind(body.tournamentId)
    .first<{
      id: string
      name: string
      date: string
      club_id: string | null
      requires_lca_membership: number | null
      status: string
      registration_status: string
      registration_closes_at: string | null
      entry_fee: number
      max_players: number | null
      rounds: number
      is_rated: number
      early_deadline: string | null
      early_discount: number | null
      late_after: string | null
      late_fee: number | null
      is_visible: number | null
    }>()
  if (!tournament) return errorResponse('Tournament not found', 404)

  // A cancelled event takes no entry and no waitlist place, and starts no card payment. A hidden draft still answers as
  // no event at all, below.
  if (isCancelled((tournament as { cancelled_at?: unknown }).cancelled_at) && tournament.is_visible !== 0) {
    return errorResponse(CANCELLED_REFUSALS.enter, 409)
  }

  if (tournament.registration_status !== 'open') {
    return errorResponse('Registration is not open for this tournament', 400)
  }
  // A finished event takes no more entries, whatever its registration switch still says: nobody closes the switch
  // when the last round ends, and a page left open from before could otherwise start a checkout for it.
  if (tournament.status === 'completed') {
    return errorResponse('This tournament has finished, so entries are closed', 400)
  }
  // An event still waiting for LCA approval takes no entry, whatever its registration says: approval is what opens it.
  if (!mayList(tournament as unknown as ApprovalEvent)) {
    return errorResponse('Registration is not open for this tournament', 400)
  }
  // A hidden draft (is_visible = 0) is not on any public page, and its own page answers 404 to everyone but its
  // managers. It takes no entry and starts no card payment either, whatever its registration status says: answered
  // as an event that does not exist.
  if (tournament.is_visible === 0) return errorResponse('Tournament not found', 404)
  if (hasPassed(tournament.registration_closes_at)) {
    return errorResponse('Registration is closed for this tournament', 400)
  }

  const orm = getDb(db)
  const sections = await loadSections(orm, tournament.id)
  const now = Date.now()

  // ── Validate every entry before writing anything ──────────────────────────
  const seen = new Set<string>()
  const resolved: Array<{
    memberId: string
    name: string
    section: string
    sectionId: string
    byeRounds: number[]
    amount: number
    grade: string | null
  }> = []

  for (const entry of entries) {
    const memberId = entry.memberId || payer.id
    if (seen.has(memberId)) return errorResponse('Each player can only be entered once', 400)
    seen.add(memberId)

    if (!(await canActFor(db, payer.id, memberId))) {
      return errorResponse('You can only register yourself and your own children', 403)
    }

    const player = await db.prepare(
      'SELECT id, full_name, uscf_id, uscf_rating, membership_status FROM members WHERE id = ?',
    )
      .bind(memberId)
      .first<{ id: string; full_name: string; uscf_id: string | null; uscf_rating: number | null; membership_status: string }>()
    if (!player) return errorResponse('Player not found', 404)

    if (tournament.is_rated && !player.uscf_id) {
      return errorResponse(`${player.full_name} needs a US Chess ID to enter a rated tournament. Add it on your profile.`, 400)
    }

    const section = sections.find((s) => s.name === entry.section)
    if (!section) return errorResponse(`Choose a valid section for ${player.full_name}`, 400)
    const gradeRange = parseGradeRange(entry.gradeRange ?? null)
    const problem = eligibilityProblem(sectionWithRules(section), { rating: player.uscf_rating, gradeRange })
    if (problem) return errorResponse(`${player.full_name}: ${problem}`, 400)

    // The same bye rules as a single entry (utils/registration/byes.ts):
    // whole rounds, a round asked for twice counts once, at most one less
    // than the number of rounds.
    const byes = checkByeRequest(entry.byeRounds, tournament.rounds)
    if (!byes.ok) {
      if (byes.problem === 'malformed') {
        return errorResponse(`${player.full_name}: each bye must be a whole round number.`, 400)
      }
      if (byes.problem === 'too-many') {
        return errorResponse(`${player.full_name}: at most ${byes.maxByes} bye${byes.maxByes !== 1 ? 's' : ''}`, 400)
      }
      return errorResponse(`${player.full_name}: a requested bye round is not part of this tournament`, 400)
    }
    const byeRounds = byes.byeRounds

    const existing = await db.prepare(
      'SELECT withdrawn_at FROM registrations WHERE tournament_id = ? AND member_id = ?',
    ).bind(tournament.id, memberId).first<{ withdrawn_at: string | null }>()
    if (existing) {
      return errorResponse(
        existing.withdrawn_at
          ? `${player.full_name} was withdrawn from this tournament. Ask the tournament director to reinstate them.`
          : `${player.full_name} is already registered for this tournament`,
        409,
      )
    }

    resolved.push({
      memberId,
      name: player.full_name,
      section: section.name,
      sectionId: section.id,
      byeRounds,
      amount: priceEntry(section, tournament, now).amount,
      grade: gradeRange ? formatGradeRange(gradeRange) : null,
    })
  }

  if (tournament.max_players != null) {
    const left = tournament.max_players - (await placesTaken(db, tournament.id))
    if (left < resolved.length) {
      return errorResponse(
        left <= 0
          ? 'This tournament is full'
          : `Only ${left} spot${left === 1 ? '' : 's'} left — fewer than the ${resolved.length} players you selected`,
        400,
      )
    }
  }

  // Every player needs a current LCA membership where the event asks for one (joinAndEnter).
  const noMembership = await membershipRefusal(db, tournament, resolved.map((r) => r.memberId), payer.id)
  if (noMembership) return noMembership

  // ── Checkout for the paid entries (before any rows exist) ────────────────
  const stamp = Date.now().toString(36)
  const rows = resolved.map((r, i) => {
    const registrationId = `reg-${tournament.id}-${stamp}-${i}${crypto.randomUUID().slice(0, 4)}`
    return { ...r, registrationId, paymentId: `pay-${registrationId}` }
  })
  const paid = rows.filter((r) => r.amount > 0)
  const total = paid.reduce((sum, r) => sum + r.amount, 0)

  let session: { id: string; url: string } | null = null
  if (paid.length > 0) {
    // Online payments paused on Admin (sitePauses): no checkout is started and nothing is written.
    const paused = await pauseRefusal(context.env.DB, 'paymentsPaused')
    if (paused) return paused
    const origin = new URL(context.request.url).origin
    try {
      session = await createCheckoutSession(context.env.STRIPE_SECRET_KEY, {
        productName: `${tournament.name} entries`,
        amountUsd: total,
        lineItems: paid.map((r) => ({ name: `${tournament.name} — ${r.name} (${r.section})`, amountUsd: r.amount })),
        successUrl: `${origin}/tournaments/${tournament.id}?payment=success`,
        cancelUrl: `${origin}/tournaments/${tournament.id}?payment=cancelled`,
        clientReferenceId: `batch-${tournament.id}-${stamp}`,
        customerEmail: payer.email,
        metadata: {
          type: 'tournament_batch',
          tournament_id: tournament.id,
          member_id: payer.id,
        },
      })
    } catch (err) {
      console.error('Stripe session creation failed:', err)
      // 424, not 502: on the live domain the host puts its own page in place of a 502, and these words would be lost (decision 84).
      return errorResponse('Could not start the payment process. Please try again in a moment.', 424)
    }
  }

  // ── Write every registration + payment together ──────────────────────────
  // All or nothing for the group, with the seat and "already entered" checks
  // inside the insert (utils/registration/guardedEntries.ts): the checks
  // above ran before the Stripe call, so another request may have taken the
  // seats, or entered one of these players, since.
  const [firstRow] = await db.batch(guardedEntryStatements(db, tournament.id, rows.map((r) => {
    const free = r.amount <= 0
    return {
      registrationId: r.registrationId,
      memberId: r.memberId,
      section: r.section,
      sectionId: r.sectionId,
      paymentStatus: free ? 'paid' : 'pending',
      byeRounds: r.byeRounds,
      grade: r.grade,
      paymentId: r.paymentId,
      amount: free ? 0 : r.amount,
      stripeSessionId: free ? null : session?.id ?? null,
    } as const
  })))

  // Nothing was written, and the checkout made above is never handed out, so
  // nobody can pay for entries that do not exist. It is closed too.
  if (firstRow.meta.changes === 0) {
    if (session) expireCheckoutsLater(context, [session.id])
    const taken = await db.prepare(
      `SELECT m.full_name, r.withdrawn_at FROM registrations r JOIN members m ON m.id = r.member_id
        WHERE r.tournament_id = ?1 AND r.member_id IN (SELECT value FROM json_each(?2))
        LIMIT 1`,
    ).bind(tournament.id, JSON.stringify(rows.map((r) => r.memberId))).first<{ full_name: string; withdrawn_at: string | null }>()
    if (taken) {
      return errorResponse(
        taken.withdrawn_at
          ? `${taken.full_name} was withdrawn from this tournament. Ask the tournament director to reinstate them.`
          : `${taken.full_name} is already registered for this tournament`,
        409,
      )
    }
    // The seats went to someone else after the count above: answered as that
    // count would answer now, when it gives an answer.
    if (tournament.max_players != null) {
      const left = tournament.max_players - (await placesTaken(db, tournament.id))
      if (left <= 0) return errorResponse('This tournament is full', 400)
      if (left < rows.length) {
        return errorResponse(
          `Only ${left} spot${left === 1 ? '' : 's'} left, fewer than the ${rows.length} players you selected. Nothing was charged.`,
          400,
        )
      }
    }
    // The event has no limit, or seats came free again since: nothing to name.
    return errorResponse('Those spots were just taken. Nothing was charged. Please try again.', 400)
  }
  await markCheckoutStarted(context.env.DB, rows.filter((r) => r.amount > 0).map((r) => r.paymentId))

  // Free entries are confirmed now; paid ones when Stripe reports payment.
  const confirmedNow = rows.filter((r) => r.amount <= 0).map((r) => r.registrationId)
  await sendRegistrationConfirmations(
    context.env, resolveSiteUrl(context.env, context.request), confirmedNow,
  )

  const names = rows.map((r) => r.name).join(', ')
  return jsonResponse(
    {
      registrations: rows.map((r) => ({
        id: r.registrationId,
        memberId: r.memberId,
        section: r.section,
        amount: r.amount,
        paymentStatus: r.amount > 0 ? 'pending' : 'paid',
      })),
      total,
      paymentUrl: session?.url ?? null,
      message: session
        ? `Registered ${names} for ${tournament.name}. Complete payment ($${total}) to confirm the spots.`
        : `Registered ${names} for ${tournament.name}. No entry fee — you're all set.`,
    },
    201,
  )
}
