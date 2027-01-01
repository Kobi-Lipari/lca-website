// functions/api/registrations.ts
//
// One player enters an event (createRegistration). The sections come from
// the tournament_sections table (live rows only, so a removed section takes
// no new entries), and every entry written here carries its section_id. The
// 0053 trigger that fills section_id from the name stays installed as a
// safety net and leaves an id set here alone.
import { mayList, type ApprovalEvent } from '../../domain/events/approval'
import type { Env } from '../types'
import { isResponse, requireAuthedMember } from '../utils/auth'
import { finishProfileFirst, mustFinishProfile } from '../utils/finishProfile'
import { createCheckoutSession } from '../utils/stripe'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../utils/response'
import { sendRegistrationConfirmations } from '../utils/registration/registrationEmails'
import { resolveSiteUrl } from '../utils/site'
import { hasPassed } from '../utils/time'
import { eligibilityProblem, formatGradeRange, parseGradeRange } from '../utils/sectionRules'
import { priceEntry } from '../utils/pricing'
import { getDb } from '../db/client'
import { loadSections, sectionWithRules } from '../utils/events/sectionsRepo'
import { createRegistrationRequestSchema } from '../../domain/contracts/registration'
import { formatDate } from '../../domain/format'
import { markCheckoutStarted } from '../utils/payments/checkoutStarted'
import { expireCheckoutsLater } from '../utils/payments/staleCheckouts'
import { checkByeRequest } from '../utils/registration/byes'
import { membershipRefusal } from '../utils/registration/membershipGate'
import {
  guardedEntryStatements,
  guardedWaitlistStatement,
  newRegistrationId,
  type GuardedEntry,
} from '../utils/registration/guardedEntries'
import { pauseRefusal } from '../utils/pauses'
import { CANCELLED_REFUSALS, isCancelled } from '../../domain/events/cancelled'
import { placesTaken } from '../utils/registration/seats'

/** The answer for a member who already has an entry in the event, on the waitlist or withdrawn. */
function alreadyEntered(existing: { withdrawn_at: string | null; waitlisted_at: string | null }): Response {
  if (existing.waitlisted_at && !existing.withdrawn_at) {
    return errorResponse("You're already on the waitlist for this tournament", 409)
  }
  return errorResponse(
    existing.withdrawn_at
      ? 'You were withdrawn from this tournament. Ask the tournament director to reinstate you.'
      : 'You are already registered for this tournament',
    409,
  )
}

/** The member's own entry in the event, if there is one. */
const findEntry = (db: D1Database, tournamentId: string, memberId: string) => db.prepare(
  'SELECT id, withdrawn_at, waitlisted_at FROM registrations WHERE tournament_id = ? AND member_id = ?',
).bind(tournamentId, memberId).first<{ id: string; withdrawn_at: string | null; waitlisted_at: string | null }>()

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed
  // An account made ahead with no name yet would put the placeholder on the entry list (decision 103).
  if (mustFinishProfile(authed.member)) return finishProfileFirst()

  // The grade range is the one the player confirmed they're in, "min-max"
  // with K = 0 (e.g. "0-8" for "8th grade or below"). We never ask the
  // actual grade.
  const body = await parseBody(context.request, createRegistrationRequestSchema)
  if (isResponse(body)) return body
  const db = getDb(context.env.DB)

  const tournament = await context.env.DB.prepare(
    'SELECT * FROM tournaments WHERE id = ?',
  )
    .bind(body.tournamentId)
    .first<{
      id: string
      status: string
      registration_status: string
      registration_closes_at: string | null
      entry_fee: number
      max_players: number | null
      name: string
      date: string
      early_deadline: string | null
      early_discount: number | null
      late_after: string | null
      late_fee: number | null
      rounds: number
      is_rated: number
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
  // An event still waiting for LCA approval takes no entry, whatever its registration says: approval is what opens it.
  if (!mayList(tournament as unknown as ApprovalEvent)) {
    return errorResponse('Registration is not open for this tournament', 400)
  }
  // A hidden draft (is_visible = 0) is not on any public page, and its own page answers 404 to everyone but its
  // managers. It takes no entry and starts no card payment either, whatever its registration status says: answered
  // as an event that does not exist.
  if (tournament.is_visible === 0) return errorResponse('Tournament not found', 404)

  // A finished event takes no more entries, whatever its registration switch still says: nobody closes the switch
  // when the last round ends, and a page left open from before could otherwise start a checkout for it.
  if (tournament.status === 'completed') {
    return errorResponse('This tournament has finished, so entries are closed', 400)
  }

  // Belt-and-suspenders deadline enforcement: even if no cron has flipped
  // registration_status yet, a past auto-close timestamp closes registration.
  if (hasPassed(tournament.registration_closes_at)) {
    return errorResponse('Registration is closed for this tournament', 400)
  }

  // A rated tournament needs the player's US Chess ID
  if (tournament.is_rated && !authed.member.uscf_id) {
    return errorResponse('A US Chess ID is required to enter a rated tournament.', 400)
  }

  const section = (await loadSections(db, tournament.id)).find((s) => s.name === body.section)
  if (!section) {
    return errorResponse('Invalid section', 400)
  }

  // Section eligibility (rating, grade). Directors can still place anyone by hand.
  const gradeRange = parseGradeRange(body.gradeRange ?? null)
  const problem = eligibilityProblem(sectionWithRules(section), { rating: authed.member.uscf_rating ?? null, gradeRange })
  if (problem) return errorResponse(problem, 400)
  const gradeText = gradeRange ? formatGradeRange(gradeRange) : null

  const existing = await findEntry(context.env.DB, tournament.id, authed.member.id)
  if (existing) return alreadyEntered(existing)

  // Byes are checked before the seat count, because a waitlist entry keeps
  // them too and becomes a real entry, byes and all, when the director
  // offers the spot. At most one less than the rounds, whole rounds only,
  // and a round asked for twice counts once.
  const byes = checkByeRequest(body.byeRounds, tournament.rounds)
  if (!byes.ok) {
    if (byes.problem === 'malformed') return errorResponse('Each bye must be a whole round number.', 400)
    if (byes.problem === 'too-many') {
      return errorResponse(
        `You can request at most ${byes.maxByes} bye${byes.maxByes !== 1 ? 's' : ''} (one less than total rounds)`,
        400,
      )
    }
    return errorResponse(`Round ${byes.round} is not valid for this tournament`, 400)
  }
  const byeRounds = byes.byeRounds

  // Waitlist: no charge until the director offers a spot.
  const joinWaitlist = async (): Promise<Response> => {
    const waitId = newRegistrationId(tournament.id)
    const joined = await guardedWaitlistStatement(context.env.DB, tournament.id, {
      registrationId: waitId,
      memberId: authed.member.id,
      section: section.name,
      sectionId: section.id,
      byeRounds,
      ratingAtEntry: authed.member.uscf_rating ?? null,
      grade: gradeText,
    }).run()
    if (joined.meta.changes === 0) {
      // This member's own other request got in first.
      const mine = await findEntry(context.env.DB, tournament.id, authed.member.id)
      return mine ? alreadyEntered(mine) : errorResponse("You're already on the waitlist for this tournament", 409)
    }
    return jsonResponse({
      registration: { id: waitId, waitlisted: true },
      paymentUrl: null,
      message: `You're on the waitlist for ${tournament.name}. If a spot opens, the director will email you.`,
    }, 201)
  }

  // What to tell a request whose guarded insert wrote nothing: the member's
  // own other request got in first, or the last seat went to someone else
  // after the count below. A request that asked for the waitlist is put on
  // it then, as it would have been had the count already shown the event full.
  const lostTheSeat = async (): Promise<Response> => {
    const mine = await findEntry(context.env.DB, tournament.id, authed.member.id)
    if (mine) return alreadyEntered(mine)
    if (body.waitlist) return joinWaitlist()
    return jsonResponse({ error: 'This tournament is full. You can join the waitlist.', full: true }, 400)
  }

  if (tournament.max_players != null) {
    if ((await placesTaken(context.env.DB, tournament.id)) >= tournament.max_players) {
      if (!body.waitlist) {
        return jsonResponse({ error: 'This tournament is full. You can join the waitlist.', full: true }, 400)
      }
      return joinWaitlist()
    }
  }

  // An entry needs a current LCA membership where the event asks for one (joinAndEnter). The waitlist above does
  // not: nothing is charged or entered there.
  const noMembership = await membershipRefusal(context.env.DB, tournament, [authed.member.id], authed.member.id)
  if (noMembership) return noMembership

  const registrationId = newRegistrationId(tournament.id)
  const paymentId = `pay-${registrationId}`
  // Everyone in the section pays the same; membership never changes the price.
  const amount = priceEntry(section, tournament, Date.now()).amount
  // Heads-up, not a block: the director may sell memberships at the door.
  const warnings: string[] = []
  if (tournament.is_rated && authed.member.uscf_expiration && authed.member.uscf_expiration.slice(0, 10) < String(tournament.date).slice(0, 10)) {
    warnings.push(`Your US Chess membership expires ${formatDate(authed.member.uscf_expiration.slice(0, 10), { year: true })}, before this event. Renew it at uschess.org so your games can be rated.`)
  }

  // The entry and its payment row, the same on the free and the paid path but
  // for the payment, written only if the member is still not entered and a
  // seat is still free (utils/registration/guardedEntries.ts). The rating is
  // the player's as it is now, read inside the insert, as before.
  const enter = async (payment: Pick<GuardedEntry, 'paymentStatus' | 'amount' | 'stripeSessionId'>): Promise<boolean> => {
    const [inserted] = await context.env.DB.batch(guardedEntryStatements(context.env.DB, tournament.id, [{
      registrationId,
      memberId: authed.member.id,
      section: section.name,
      sectionId: section.id,
      byeRounds,
      grade: gradeText,
      paymentId,
      ...payment,
    }]))
    return inserted.meta.changes > 0
  }

  // ── Free section: no Stripe involved, registered & paid immediately ──────
  if (amount <= 0) {
    if (!(await enter({ paymentStatus: 'paid', amount: 0, stripeSessionId: null }))) return lostTheSeat()

    const registration = await context.env.DB.prepare(
      'SELECT * FROM registrations WHERE id = ?',
    ).bind(registrationId).first()

    await sendRegistrationConfirmations(
      context.env, resolveSiteUrl(context.env, context.request), [registrationId],
    )

    return jsonResponse(
      {
        registration,
        payment: { id: paymentId, amount: 0, status: 'completed' },
        paymentUrl: null,
        warnings,
        message: `Registered for ${tournament.name} (${body.section}). No entry fee for this section — you're all set.`,
      },
      201,
    )
  }

  // ── Paid section: create the Checkout Session BEFORE inserting rows ──────
  // (Reverse order would leave an orphaned registration blocking
  // re-registration whenever Stripe errors.)
  // Online payments paused on Admin (sitePauses): no checkout is started and nothing is written.
  const paused = await pauseRefusal(context.env.DB, 'paymentsPaused')
  if (paused) return paused
  const origin = new URL(context.request.url).origin
  let session: { id: string; url: string }
  try {
    session = await createCheckoutSession(context.env.STRIPE_SECRET_KEY, {
      productName: `${tournament.name} — ${body.section} entry`,
      amountUsd: amount,
      successUrl: `${origin}/tournaments/${body.tournamentId}?payment=success`,
      cancelUrl: `${origin}/tournaments/${body.tournamentId}?payment=cancelled`,
      clientReferenceId: paymentId,
      metadata: {
        type: 'tournament',
        payment_id: paymentId,
        registration_id: registrationId,
        member_id: authed.member.id,
      },
    })
  } catch (err) {
    console.error('Stripe session creation failed:', err)
    // 424, not 502: on the live domain the host puts its own page in place of a 502, and these words would be lost (decision 84).
    return errorResponse(
      'Could not start the payment process. Please try again in a moment.',
      424,
    )
  }

  // When this writes nothing, the checkout made above is never handed out,
  // so nobody can pay for an entry that does not exist, and it is closed too.
  if (!(await enter({ paymentStatus: 'pending', amount, stripeSessionId: session.id }))) {
    expireCheckoutsLater(context, [session.id])
    return lostTheSeat()
  }
  await markCheckoutStarted(context.env.DB, [paymentId])

  const registration = await context.env.DB.prepare(
    'SELECT * FROM registrations WHERE id = ?',
  ).bind(registrationId).first()

  return jsonResponse(
    {
      registration,
      payment: { id: paymentId, amount, status: 'pending' },
      paymentUrl: session.url,
      warnings,
      message: `Registered for ${tournament.name} (${body.section}). Complete payment to confirm your spot.`,
    },
    201,
  )
}
