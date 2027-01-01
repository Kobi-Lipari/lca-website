// functions/api/registrations/household.ts
//
// POST: one checkout for a whole household. The player picks who is playing
// and a section for each; this route works out every price itself from the
// database (priceEntry, the membership tiers, the site setting that requires a
// membership everywhere) and never reads a price from the request. Money is
// integer cents from here on (domain/registration/householdCart.ts).
//
// The request carries an idempotency key, one per attempt. The same key from
// the same payer answers the same order, so a double tap or a retry makes one
// checkout. Entries and their payment rows are written pending in one batch,
// with the seat and "already entered" checks inside the insert, and the
// order and its lines are written in the same batch only if that insert took.
// The order settles when Stripe reports the payment (settleHouseholdOrder).
//
// Open while HOUSEHOLD_CHECKOUT_ON is set or Admin's "Membership with the entry" setting (joinAndEnter) is on;
// otherwise the route answers 404.
import { mayList, type ApprovalEvent } from '../../../domain/events/approval'
import type { Env } from '../../types'
import { isResponse, requireAuthedMember } from '../../utils/auth'
import { finishProfileFirst, mustFinishProfile } from '../../utils/finishProfile'
import { canActFor } from '../../utils/family'
import { createCheckoutSession } from '../../utils/stripe'
import { errorResponse, handleOptions, jsonResponse, parseJsonBody } from '../../utils/response'
import { resolveSiteUrl } from '../../utils/site'
import { hasPassed } from '../../utils/time'
import { eligibilityProblem, formatGradeRange, parseGradeRange } from '../../utils/sectionRules'
import { priceEntry } from '../../utils/pricing'
import { getDb } from '../../db/client'
import { loadSections, sectionWithRules } from '../../utils/events/sectionsRepo'
import { markCheckoutStarted } from '../../utils/payments/checkoutStarted'
import { expireCheckoutsLater } from '../../utils/payments/staleCheckouts'
import { eventIsCancelled } from '../../utils/events/cancelColumn'
import { CANCELLED_REFUSALS } from '../../../domain/events/cancelled'
import { checkByeRequest } from '../../utils/registration/byes'
import { guardedEntryStatements } from '../../utils/registration/guardedEntries'
import { HOUSEHOLD_CHECKOUT_ON } from '../../utils/registration/checkout'
import { joinAndEnterOn, membershipRequiredForAll } from '../../utils/registration/membershipGate'
import { alreadyPaid, closeEarlierCheckouts, keepPriceConfirmation, SCHOLASTIC_NOT_FOR_PARENT } from '../membership/checkout'
import { PRICE_FOR, priceConfirmation, tickRefusal } from '../../../domain/membership/priceFor'
import { EARLIER_ORDER_PAID, REVIEW_WORDS, closeOpenOrdersSelling, loadOrder, releaseHouseholdOrder, settleHouseholdOrder } from '../../utils/registration/householdOrders'
import { needsMembershipAtCheckout } from '../../../domain/membership/requirement'
import { FAMILY_MEMBERSHIP_CHILDREN } from '../../../domain/households/family'
import {
  buildHouseholdCart, entryPriceFromDollars, isRefusal, entryTotalCents, tierCents,
  type CartPlayer, type CartResult,
} from '../../../domain/registration/householdCart'
import { pauseRefusal } from '../../utils/pauses'
import { placesTaken } from '../../utils/registration/seats'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

interface PlayerBody {
  memberId?: unknown
  section?: unknown
  byeRounds?: unknown
  gradeRange?: unknown
  senior?: unknown
  student?: unknown
}

interface Body {
  tournamentId?: unknown
  idempotencyKey?: unknown
  players?: unknown
  prefer?: unknown
  childrenConfirmed?: unknown
}

interface MemberRow {
  id: string
  full_name: string
  uscf_id: string | null
  uscf_rating: number | null
  membership_status: string | null
  membership_expiry: string | null
  membership_type: string | null
  guardian_id: string | null
  created_at: string
}

const KEY_PATTERN = /^[A-Za-z0-9_-]{8,64}$/

/** What the answer to a request says about an order, the same for a first call and a repeat. */
function orderAnswer(order: { id: string; total_cents: number; status: string; checkout_url: string | null }, status = 200) {
  return jsonResponse({
    orderId: order.id,
    totalCents: order.total_cents,
    status: order.status,
    paymentUrl: order.status === 'pending' ? order.checkout_url : null,
    message: order.status === 'review' ? REVIEW_WORDS : null,
  }, status)
}

/**
 * GET /api/registrations/household: what the checkout page needs before it prices anything, so the total it shows is
 * the total Stripe charges: whether the site asks an LCA membership for every event. With ?tournamentId= it also names
 * the caller's own unpaid order for that event, if there is one.
 */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  if (!HOUSEHOLD_CHECKOUT_ON && !(await joinAndEnterOn(context.env.DB))) return errorResponse('Not found', 404)
  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed
  // An order this person began for the event and has not paid: its players are held, so the page offers it instead of a new one.
  const tournamentId = new URL(context.request.url).searchParams.get('tournamentId') ?? ''
  const open = tournamentId === '' ? null : await context.env.DB.prepare(
    `SELECT id FROM registration_orders WHERE payer_member_id = ? AND tournament_id = ? AND status = 'pending' ORDER BY created_at DESC LIMIT 1`,
  ).bind(authed.member.id, tournamentId).first<{ id: string }>()
  return jsonResponse({ membershipRequiredForAll: await membershipRequiredForAll(context.env.DB), openOrderId: open?.id ?? null }, 200, { 'Cache-Control': 'private, no-store' })
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const joining = await joinAndEnterOn(context.env.DB)
  if (!HOUSEHOLD_CHECKOUT_ON && !joining) return errorResponse('Not found', 404)
  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed
  const payer = authed.member
  if (mustFinishProfile(payer)) return finishProfileFirst()
  const db = context.env.DB

  const body = await parseJsonBody<Body>(context.request)
  if (!body || typeof body !== 'object') return errorResponse('Send the players as JSON.', 400)
  const tournamentId = typeof body.tournamentId === 'string' ? body.tournamentId : ''
  const key = typeof body.idempotencyKey === 'string' ? body.idempotencyKey : ''
  if (!tournamentId) return errorResponse('Choose an event.', 400)
  if (!KEY_PATTERN.test(key)) return errorResponse('The request needs an idempotency key of 8 to 64 letters, digits, dashes or underscores.', 400)
  if (!Array.isArray(body.players) || body.players.length === 0) return errorResponse('Choose who is playing.', 400)
  const prefer = body.prefer === 'family' || body.prefer === 'separate' ? body.prefer : undefined

  // A cancelled event takes no entry and starts no card payment, an order made earlier included.
  if (await eventIsCancelled(db, tournamentId)) return errorResponse(CANCELLED_REFUSALS.enter, 409)

  // The same key from the same payer is the same order.
  const earlier = await db.prepare(
    `SELECT id, total_cents, status, checkout_url FROM registration_orders WHERE payer_member_id = ? AND idempotency_key = ?`,
  ).bind(payer.id, key).first<{ id: string; total_cents: number; status: string; checkout_url: string | null }>()
  if (earlier) return orderAnswer(earlier)

  const tournament = await db.prepare(
    `SELECT id, name, date, status, club_id, requires_lca_membership, registration_status, registration_closes_at, entry_fee,
            max_players, rounds, is_rated, early_deadline, early_discount, late_after, late_fee, needs_lca_approval, approved_at, is_visible
       FROM tournaments WHERE id = ?`,
  ).bind(tournamentId).first<{
    id: string; name: string; date: string; club_id: string | null; requires_lca_membership: number | null
    status: string; registration_status: string; registration_closes_at: string | null; entry_fee: number; max_players: number | null
    rounds: number; is_rated: number; early_deadline: string | null; early_discount: number | null
    late_after: string | null; late_fee: number | null; is_visible: number | null
  }>()
  if (!tournament) return errorResponse('Tournament not found', 404)
  if (tournament.registration_status !== 'open') return errorResponse('Registration is not open for this tournament', 400)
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
  if (hasPassed(tournament.registration_closes_at)) return errorResponse('Registration is closed for this tournament', 400)

  const orm = getDb(db)
  const sections = await loadSections(orm, tournament.id)
  const now = Date.now()
  const forceAll = await membershipRequiredForAll(db)

  // ── Every player, checked and priced from the database ───────────────────
  const seen = new Set<string>()
  const resolved: Array<{ player: CartPlayer; memberId: string; section: string; sectionId: string; byeRounds: number[]; grade: string | null; createdAt: string }> = []
  for (const raw of body.players as PlayerBody[]) {
    const memberId = typeof raw?.memberId === 'string' && raw.memberId ? raw.memberId : payer.id
    if (seen.has(memberId)) return errorResponse('Each player can only be entered once', 400)
    seen.add(memberId)
    if (!(await canActFor(db, payer.id, memberId))) {
      return errorResponse('You can only register yourself and your own children', 403)
    }
    // A membership paid on its own a moment ago, with Stripe's notice not yet in, is recorded first and not sold again.
    if (joining) await alreadyPaid(context.env, resolveSiteUrl(context.env, context.request), memberId)
    const member = await db.prepare(
      `SELECT id, full_name, uscf_id, uscf_rating, membership_status, membership_expiry, membership_type, guardian_id, created_at
         FROM members WHERE id = ?`,
    ).bind(memberId).first<MemberRow>()
    if (!member) return errorResponse('Player not found', 404)
    if (tournament.is_rated && !member.uscf_id) {
      return errorResponse(`${member.full_name} needs a US Chess ID to enter a rated tournament. Add it on your profile.`, 400)
    }
    const section = sections.find((s) => s.name === raw.section)
    if (!section) return errorResponse(`Choose a valid section for ${member.full_name}`, 400)
    const gradeRange = parseGradeRange(typeof raw.gradeRange === 'string' ? raw.gradeRange : null)
    const problem = eligibilityProblem(sectionWithRules(section), { rating: member.uscf_rating, gradeRange })
    if (problem) return errorResponse(`${member.full_name}: ${problem}`, 400)
    const byes = checkByeRequest(raw.byeRounds as number[] | undefined, tournament.rounds)
    if (!byes.ok) return errorResponse(`${member.full_name}: the bye request is not valid for this event.`, 400)
    const existing = await db.prepare('SELECT withdrawn_at FROM registrations WHERE tournament_id = ? AND member_id = ?')
      .bind(tournament.id, memberId).first<{ withdrawn_at: string | null }>()
    if (existing) {
      return errorResponse(
        existing.withdrawn_at
          ? `${member.full_name} was withdrawn from this tournament. Ask the tournament director to reinstate them.`
          : `${member.full_name} is already registered for this tournament`,
        409,
      )
    }
    const isPayer = memberId === payer.id
    const role: CartPlayer['role'] = isPayer ? 'guardian' : 'child'
    const student = joining && isPayer && raw.student === true
    if (student && await db.prepare('SELECT 1 AS found FROM members WHERE guardian_id = ? LIMIT 1').bind(payer.id).first()) {
      return errorResponse(SCHOLASTIC_NOT_FOR_PARENT, 400)
    }
    const needs = needsMembershipAtCheckout(
      { membership_status: member.membership_status, membership_expiry: member.membership_expiry },
      { club_id: tournament.club_id, requires_lca_membership: tournament.requires_lca_membership, date: tournament.date },
      { forceAll },
    )
    resolved.push({
      memberId, section: section.name, sectionId: section.id, byeRounds: byes.byeRounds,
      grade: gradeRange ? formatGradeRange(gradeRange) : null, createdAt: member.created_at,
      player: {
        id: memberId,
        name: member.full_name,
        role,
        // Senior is the payer's own word, as /membership asks it: LCA stores no age, so nothing can check it. Only the
        // payer is asked; a child is priced as a child (Scholastic), and an adult child (18 or older) cannot be told
        // from one while no date of birth is stored, so is priced as today's family pages price them.
        senior: isPayer && raw.senior === true,
        student,
        needsMembership: needs,
        entries: [{
          sectionId: section.id,
          label: `${tournament.name} (${section.name})`,
          price: entryPriceFromDollars(priceEntry(section, tournament, now)),
        }],
      },
    })
  }
  // The payer first, then the children in the order they were added: Family covers the first three.
  resolved.sort((a, b) => {
    if (a.player.role !== b.player.role) return a.player.role === 'guardian' ? -1 : 1
    return a.createdAt === b.createdAt ? a.memberId.localeCompare(b.memberId) : a.createdAt < b.createdAt ? -1 : 1
  })

  // Places a Family membership the payer already holds still has free for the children who need one.
  let familyPlacesFree = 0
  const holder = await db.prepare('SELECT membership_status, membership_expiry, membership_type FROM members WHERE id = ?')
    .bind(payer.id).first<{ membership_status: string | null; membership_expiry: string | null; membership_type: string | null }>()
  if (holder?.membership_type === 'family' && holder.membership_status === 'active'
      && (!holder.membership_expiry || holder.membership_expiry.slice(0, 10) >= tournament.date.slice(0, 10))) {
    const covered = await db.prepare(
      `SELECT COUNT(*) AS n FROM members WHERE guardian_id = ? AND membership_type = 'family' AND membership_status = 'active'`,
    ).bind(payer.id).first<{ n: number }>()
    familyPlacesFree = Math.max(0, FAMILY_MEMBERSHIP_CHILDREN - (covered?.n ?? 0))
  }

  const built = buildHouseholdCart({ players: resolved.map((r) => r.player), familyPlacesFree, prefer })
  if (isRefusal(built)) return errorResponse(built.message, 400)
  const cart: CartResult = built

  if (tournament.max_players != null) {
    const left = tournament.max_players - (await placesTaken(db, tournament.id))
    if (left < resolved.length) {
      return errorResponse(left <= 0 ? 'This tournament is full' : `Only ${left} spot${left === 1 ? '' : 's'} left, fewer than the ${resolved.length} players you selected`, 400)
    }
  }

  // The price for students is a child's or a ticked one, as the membership page asks it (domain/membership/priceFor.ts).
  const childScholastic = cart.plan.purchases.some((m) => m.tier === 'scholastic' && m.playerIds.some((id) => id !== payer.id))
  if (joining && childScholastic && body.childrenConfirmed !== true) return errorResponse(tickRefusal(PRICE_FOR.scholastic!), 400)

  // ── What is charged: one Stripe line per paid entry and per membership ───
  const orderId = `ord-${crypto.randomUUID()}`
  const stamp = Date.now().toString(36)
  const entryRows = resolved.map((r, i) => {
    const registrationId = `reg-${tournament.id}-${stamp}-${i}${crypto.randomUUID().slice(0, 4)}`
    const cents = entryTotalCents(r.player.entries[0].price)
    return { ...r, registrationId, paymentId: `pay-${registrationId}`, cents }
  })
  // A tier that covers several people of one tier (Scholastic for children) is one payment row per person.
  const membershipPayments: Array<{ paymentId: string; memberId: string; tier: string; cents: number; label: string }> = []
  cart.plan.purchases.forEach((m, i) => {
    if (m.tier === 'family') {
      membershipPayments.push({ paymentId: `pay-membership-${orderId}-${i}`, memberId: payer.id, tier: 'family', cents: m.amountCents, label: 'LCA Family Membership (1 year)' })
    } else {
      m.playerIds.forEach((pid, j) => {
        const name = resolved.find((r) => r.memberId === pid)!.player.name
        membershipPayments.push({ paymentId: `pay-membership-${orderId}-${i}-${j}`, memberId: pid, tier: m.tier, cents: tierCents(m.tier), label: `${name}: LCA ${m.tier[0].toUpperCase()}${m.tier.slice(1)} Membership (1 year)` })
      })
    }
  })

  const stripeItems = [
    ...entryRows.filter((r) => r.cents > 0).map((r) => ({ name: `${tournament.name} — ${r.player.name} (${r.section})`, amountUsd: r.cents / 100 })),
    ...membershipPayments.filter((m) => m.cents > 0).map((m) => ({ name: m.label, amountUsd: m.cents / 100 })),
  ]
  const chargedCents = stripeItems.reduce((s, i) => s + Math.round(i.amountUsd * 100), 0)
  if (chargedCents !== cart.totalCents) {
    console.error(`household cart total ${cart.totalCents} differs from its Stripe lines ${chargedCents}`)
    return errorResponse('Could not work out the total. Please try again.', 500)
  }

  // An earlier order still waiting that sells one of these people a membership is closed first, so the two cannot both
  // be paid. One that turns out to be paid is recorded, and nothing is sold here.
  const siteUrl = resolveSiteUrl(context.env, context.request)
  const gettingMembership = new Set([
    ...membershipPayments.map((m) => m.memberId),
    ...cart.plan.purchases.filter((m) => m.tier === 'family').flatMap((m) => m.playerIds),
  ])
  for (const id of gettingMembership) {
    if ((await closeOpenOrdersSelling(context.env, siteUrl, id)) === 'paid') return errorResponse(EARLIER_ORDER_PAID, 409)
  }

  let session: { id: string; url: string } | null = null
  if (chargedCents > 0) {
    // Online payments paused on Admin (sitePauses): no checkout is started and nothing is written.
    const paused = await pauseRefusal(context.env.DB, 'paymentsPaused')
    if (paused) return paused
    const origin = new URL(context.request.url).origin
    try {
      session = await createCheckoutSession(context.env.STRIPE_SECRET_KEY, {
        productName: `${tournament.name} entries`,
        amountUsd: chargedCents / 100,
        lineItems: stripeItems,
        // Both land on the order's own page, which reads the order and settles it if the webhook has not.
        successUrl: `${origin}/tournaments/${tournament.id}/register?order=${encodeURIComponent(orderId)}`,
        cancelUrl: `${origin}/tournaments/${tournament.id}/register?order=${encodeURIComponent(orderId)}&paid=no`,
        clientReferenceId: orderId,
        customerEmail: payer.email,
        metadata: { type: 'household_order', order_id: orderId, tournament_id: tournament.id, member_id: payer.id },
      })
    } catch (err) {
      console.error('Stripe session creation failed:', err)
      return errorResponse('Could not start the payment process. Please try again in a moment.', 424)
    }
  }

  // ── Write the entries, the order and its lines together ──────────────────
  const first = entryRows[0].registrationId
  const onlyIfEntered = `WHERE EXISTS (SELECT 1 FROM registrations WHERE id = ?)`
  const statements: D1PreparedStatement[] = [
    ...guardedEntryStatements(db, tournament.id, entryRows.map((r) => ({
      registrationId: r.registrationId,
      memberId: r.memberId,
      section: r.section,
      sectionId: r.sectionId,
      // Free entries wait too: nothing is confirmed until the whole order settles. Each row carries the order's
      // payment page, a free one as well, so while the order is unpaid its entries take no place
      // (utils/registration/seats.ts) and the page is found with the event's other open ones.
      paymentStatus: 'pending',
      byeRounds: r.byeRounds,
      grade: r.grade,
      paymentId: r.paymentId,
      amount: r.cents / 100,
      stripeSessionId: session?.id ?? null,
    } as const))),
    db.prepare(
      `INSERT INTO registration_orders (id, payer_member_id, tournament_id, idempotency_key, status, total_cents, plan_json, stripe_session_id, checkout_url)
       SELECT ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM registrations WHERE id = ?)`,
    ).bind(orderId, payer.id, tournament.id, key, 'pending', cart.totalCents,
      JSON.stringify(cart.plan), session?.id ?? null, session?.url ?? null, first),
  ]
  for (const m of membershipPayments) {
    statements.push(
      db.prepare(
        `INSERT INTO payments (id, member_id, amount, type, reference_id, status, stripe_session_id)
         SELECT ?, ?, ?, 'membership', ?, 'pending', ? ${onlyIfEntered}`,
      ).bind(m.paymentId, m.memberId, m.cents / 100, m.tier, session?.id ?? null, first),
    )
  }
  const lineInsert = (kind: string, memberId: string | null, registrationId: string | null, paymentId: string | null, label: string, cents: number) =>
    db.prepare(
      `INSERT INTO registration_order_lines (order_id, kind, member_id, registration_id, payment_id, label, amount_cents)
       SELECT ?, ?, ?, ?, ?, ?, ? ${onlyIfEntered}`,
    ).bind(orderId, kind, memberId, registrationId, paymentId, label, cents, first)
  for (const r of entryRows) {
    statements.push(lineInsert('entry', r.memberId, r.registrationId, r.paymentId, `${r.player.name}: ${tournament.name} (${r.section})`, r.cents))
  }
  for (const m of membershipPayments) {
    statements.push(lineInsert('membership', m.memberId, null, m.paymentId, m.label, m.cents))
  }
  // The children a Family membership covers, each by name: the ones the order buys it for, and the ones a Family
  // membership the payer already holds still has places for. Settling names them under the payer's Family membership.
  const familyPayment = membershipPayments.find((m) => m.tier === 'family')
  const coveredByPurchase = cart.plan.purchases.find((m) => m.tier === 'family')?.playerIds.filter((id) => id !== payer.id) ?? []
  for (const id of coveredByPurchase) {
    const name = resolved.find((r) => r.memberId === id)!.player.name
    statements.push(lineInsert('family_covered', id, null, familyPayment?.paymentId ?? null, `${name}: covered by your Family membership`, 0))
  }
  for (const id of cart.coveredIds) {
    const name = resolved.find((r) => r.memberId === id)!.player.name
    statements.push(lineInsert('family_covered', id, null, null, `${name}: covered by your Family membership`, 0))
  }

  let firstResult
  try {
    ;[firstResult] = await db.batch(statements)
  } catch (err) {
    // The same key arrived twice at once: the other request made the order.
    if (session) expireCheckoutsLater(context, [session.id])
    const raced = await db.prepare(
      `SELECT id, total_cents, status, checkout_url FROM registration_orders WHERE payer_member_id = ? AND idempotency_key = ?`,
    ).bind(payer.id, key).first<{ id: string; total_cents: number; status: string; checkout_url: string | null }>()
    if (raced) return orderAnswer(raced)
    console.error('household order write failed:', err)
    return errorResponse('Could not save the order. Nothing was charged. Please try again.', 500)
  }
  if (firstResult.meta.changes === 0) {
    if (session) expireCheckoutsLater(context, [session.id])
    // The same key arriving twice at once: the other request wrote the entries, so this one answers its order.
    const twin = await db.prepare(
      `SELECT id, total_cents, status, checkout_url FROM registration_orders WHERE payer_member_id = ? AND idempotency_key = ?`,
    ).bind(payer.id, key).first<{ id: string; total_cents: number; status: string; checkout_url: string | null }>()
    if (twin) return orderAnswer(twin)
    return errorResponse('Those spots were just taken, or a player is already entered. Nothing was charged. Please try again.', 409)
  }
  if (joining) {
    for (const m of membershipPayments) {
      const line = PRICE_FOR[m.tier as keyof typeof PRICE_FOR]
      if (line) await keepPriceConfirmation(db, m.paymentId, priceConfirmation(line, m.memberId !== payer.id))
      // A membership checkout left open elsewhere could otherwise be paid as well.
      await closeEarlierCheckouts(context, m.memberId, m.paymentId)
    }
  }
  await markCheckoutStarted(db, session ? [...entryRows.map((r) => r.paymentId), ...membershipPayments.map((m) => m.paymentId)] : [])

  // Nothing to pay: the order is complete now, memberships (none can be charged here) and entries included. When
  // that cannot be recorded just now, the order is given back rather than left waiting for a payment that will never
  // come: its seats are free and the payer is asked to try again.
  if (chargedCents === 0) {
    let outcome = await settleHouseholdOrder(context.env, siteUrl, { orderId, paymentIntent: null, chargedCents: 0 })
    if (outcome === 'retry') outcome = await settleHouseholdOrder(context.env, siteUrl, { orderId, paymentIntent: null, chargedCents: 0 })
    if (outcome === 'retry') {
      await releaseHouseholdOrder(db, orderId, 'cancelled')
      return errorResponse('Could not finish your registration just now. Nothing was charged. Please try again.', 500)
    }
  }
  const order = await loadOrder(db, orderId)
  return orderAnswer({ id: orderId, total_cents: cart.totalCents, status: order?.status ?? 'pending', checkout_url: session?.url ?? null }, 201)
}
