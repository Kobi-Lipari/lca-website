// functions/api/membership/checkout.ts
import type { Env } from '../../types'
import { isResponse, requireAuthedMember } from '../../utils/auth'
import { canActFor } from '../../utils/family'
import { finishProfileFirst, mustFinishProfile } from '../../utils/finishProfile'
import { activateMembershipPayment } from '../../utils/membership/membershipActivation'
import { sendMembershipConfirmation } from '../../utils/membership/confirmationEmail'
import { resolveSiteUrl } from '../../utils/site'
import { FAMILY_VIEW_ON } from '../../utils/familyView'
import { CHILD_ALREADY_COVERED, canBuyChildScholastic } from '../../../domain/membership/childScholastic'
import { PRICE_FOR, priceConfirmation, tickRefusal } from '../../../domain/membership/priceFor'
import { isMissingTableOrColumn } from '../../utils/clubs/migrationLag'
import { errorResponse, handleOptions, jsonResponse, parseJsonBody } from '../../utils/response'
import { createCheckoutSession, retrieveCheckoutSession } from '../../utils/stripe'
import { MEMBERSHIP_TIER_PRICES, isMembershipTier, type MembershipTier } from '../../../domain/membership/tiers'
import { scanDay } from '../../../domain/scanner/scanDay'
import { markCheckoutStarted } from '../../utils/payments/checkoutStarted'
import { expireCheckoutsLater } from '../../utils/payments/staleCheckouts'
import { pauseRefusal } from '../../utils/pauses'
import { tooBusy } from '../../utils/busy'
import { EARLIER_ORDER_PAID, closeOpenOrdersSelling } from '../../utils/registration/householdOrders'

interface CheckoutBody {
  tier?: string
  /** A child of the signed-in parent, when the membership is for the child. */
  childId?: unknown
  /** The tick under the line saying who a Scholastic or Senior price is for (domain/membership/priceFor.ts). */
  confirmed?: unknown
}

/** The child a membership is for, as the server holds them. */
interface Child {
  id: string
  full_name: string
  membership_status: string | null
  membership_expiry: string | null
  membership_type: string | null
}

const TIER_LABELS: Record<MembershipTier, string> = {
  adult: 'LCA Adult Membership (1 year)',
  scholastic: 'LCA Scholastic Membership (1 year)',
  family: 'LCA Family Membership (1 year)',
  senior: 'LCA Senior Membership (1 year)',
}

/**
 * The member's unpaid membership checkouts that pay for nothing else, newest first. A checkout that also pays for
 * something else (a household order) is not one of them.
 */
async function earlierCheckouts(db: D1Database, memberId: string, keepPaymentId: string): Promise<Array<{ id: string; session: string }>> {
  const { results } = await db.prepare(
    `SELECT p.id, p.stripe_session_id AS session FROM payments p
      WHERE p.member_id = ? AND p.type = 'membership' AND p.status = 'pending' AND p.id <> ? AND p.stripe_session_id IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM payments o WHERE o.stripe_session_id = p.stripe_session_id AND o.id <> p.id)
        AND NOT EXISTS (SELECT 1 FROM registration_orders r WHERE r.stripe_session_id = p.stripe_session_id)
      ORDER BY p.created_at DESC, p.rowid DESC LIMIT 5`,
  ).bind(memberId, keepPaymentId).all<{ id: string; session: string }>()
  return results ?? []
}

/**
 * Whether an earlier checkout for this person turns out to be paid, with Stripe's notice not yet in. It is recorded
 * then, so the buyer is not sent to pay again. A checkout Stripe cannot be asked about is left to be closed.
 */
export async function alreadyPaid(env: Env, siteUrl: string, childId: string): Promise<boolean> {
  let paid = false
  for (const earlier of await earlierCheckouts(env.DB, childId, '')) {
    let session
    try {
      session = await retrieveCheckoutSession(env.STRIPE_SECRET_KEY, earlier.session)
    } catch {
      continue
    }
    if (session?.payment_status !== 'paid') continue
    const activation = await activateMembershipPayment(env.DB, { paymentId: earlier.id, memberId: childId, paymentIntent: session.payment_intent })
    if (activation === 'activated') await sendMembershipConfirmation(env, siteUrl, earlier.id)
    paid = true
  }
  return paid
}

/**
 * The child a parent may buy this membership for, or the refusal. The id from the page is only a question: the row
 * must name the signed-in member as its guardian.
 */
async function childFor(env: Env, payerId: string, childId: unknown, tier: MembershipTier, confirmed: unknown): Promise<Child | Response> {
  if (typeof childId !== 'string' || !childId || childId === payerId || !(await canActFor(env.DB, payerId, childId))) {
    return errorResponse('You can only buy a membership for your own children', 403)
  }
  if (tier !== 'scholastic') return errorResponse('Only a Scholastic membership can be bought for a child', 400)
  if (confirmed !== true) return errorResponse(tickRefusal(PRICE_FOR.scholastic!), 400)
  const child = await env.DB.prepare('SELECT id, full_name, membership_status, membership_expiry, membership_type FROM members WHERE id = ?')
    .bind(childId).first<Child>()
  if (!child) return errorResponse('You can only buy a membership for your own children', 403)
  if (!canBuyChildScholastic(child, scanDay())) return errorResponse(CHILD_ALREADY_COVERED, 409)
  return child
}

/**
 * One open membership checkout at a time: a page left open in another tab could otherwise be paid as well, charging
 * twice and adding two years. A page
 * already paid or lapsed cannot be closed, and nothing changes for it. Never fails the new checkout.
 */
export async function closeEarlierCheckouts(context: Parameters<PagesFunction<Env>>[0], memberId: string, keepPaymentId: string): Promise<void> {
  try {
    const earlier = await earlierCheckouts(context.env.DB, memberId, keepPaymentId)
    expireCheckoutsLater(context, earlier.map((row) => row.session))
  } catch {
    console.warn('earlier membership checkouts could not be read, so none were closed')
  }
}

/**
 * Keeps what was ticked with the payment. A database migration 0114 has not reached yet has no column for it; the
 * checkout still goes on, and one line says it was not kept.
 */
export async function keepPriceConfirmation(db: D1Database, paymentId: string, words: string): Promise<void> {
  try {
    await db.prepare('UPDATE payments SET price_confirmed = ? WHERE id = ?').bind(words, paymentId).run()
  } catch (err) {
    if (!isMissingTableOrColumn(err)) throw err
    console.warn('membership checkout: the price_confirmed column of migration 0114 is not there yet, so the tick was not kept')
  }
}

/** The refusal for a parent who picks Scholastic for themselves. */
export const SCHOLASTIC_NOT_FOR_PARENT = 'A Scholastic membership is for a student under 18. Choose Adult, Senior or Family for yourself; you can buy Scholastic for a child from their page.'

/** Membership checkouts one account may start in an hour: room for a family and a few retries. */
export const MEMBERSHIP_CHECKOUTS_AN_HOUR = 20

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed

  const body = await parseJsonBody<CheckoutBody>(context.request)
  const tier = body?.tier

  // Tier is required — the old '?? "regular"' fallback wasn't a real tier
  // and rejected any request without one anyway.
  if (!isMembershipTier(tier)) {
    return errorResponse('Invalid membership tier', 400)
  }

  // Online payments paused on Admin (sitePauses): no checkout is started and nothing is written.
  const paused = await pauseRefusal(context.env.DB, 'paymentsPaused')
  if (paused) return paused

  // Each press makes a checkout at Stripe, so one account has a cap on them.
  const busy = await tooBusy(context.env, context.request, 'membership-checkout', MEMBERSHIP_CHECKOUTS_AN_HOUR, authed.member.id)
  if (busy) return busy

  // Who the membership is for: the signed-in member, or a child of theirs.
  let child: Child | null = null
  if (body?.childId !== undefined) {
    if (mustFinishProfile(authed.member)) return finishProfileFirst()
    const found = await childFor(context.env, authed.member.id, body.childId, tier, body.confirmed)
    if (found instanceof Response) return found
    child = found
    if (await alreadyPaid(context.env, resolveSiteUrl(context.env, context.request), child.id)) {
      return errorResponse(`A payment for ${child.full_name}'s membership has just come through. Nothing more is due.`, 409)
    }
  }
  // Scholastic is the students' price, a third of Adult. LCA stores no age, so the tier is the buyer's own word, but
  // one case the server can tell: an account with children of its own is a parent's. Such a member buys Scholastic for
  // a child (childId above), never for themselves.
  if (!child && tier === 'scholastic') {
    const parent = await context.env.DB.prepare('SELECT 1 AS found FROM members WHERE guardian_id = ? LIMIT 1')
      .bind(authed.member.id).first()
    if (parent) return errorResponse(SCHOLASTIC_NOT_FOR_PARENT, 400)
  }
  // A price that depends on who the buyer is needs their tick. A child's was asked for in childFor above.
  const priceFor = PRICE_FOR[tier]
  if (!child && priceFor && body?.confirmed !== true) return errorResponse(tickRefusal(priceFor), 400)
  const memberId = child?.id ?? authed.member.id
  const siteUrl = resolveSiteUrl(context.env, context.request)
  // The buyer's own earlier checkout is looked at as a child's is above: one already paid is recorded, not sold again.
  if (!child && await alreadyPaid(context.env, siteUrl, memberId)) {
    return errorResponse('A payment for your membership has just come through. Nothing more is due.', 409)
  }
  // An order still waiting that sells this person a membership with an entry is closed, or recorded if it was paid.
  if ((await closeOpenOrdersSelling(context.env, siteUrl, memberId)) === 'paid') return errorResponse(EARLIER_ORDER_PAID, 409)
  const paymentId = `pay-membership-${memberId}-${Date.now().toString(36)}`
  const amount = MEMBERSHIP_TIER_PRICES[tier]
  const origin = new URL(context.request.url).origin

  let session: { id: string; url: string }
  try {
    session = await createCheckoutSession(context.env.STRIPE_SECRET_KEY, {
      productName: child ? `${TIER_LABELS[tier]} for ${child.full_name}` : TIER_LABELS[tier],
      amountUsd: amount,
      customerEmail: authed.member.email,
      successUrl: `${origin}/membership/success?paymentId=${paymentId}`,
      cancelUrl: child && FAMILY_VIEW_ON ? `${origin}/family/${encodeURIComponent(child.id)}?payment=cancelled` : `${origin}/membership?payment=cancelled&tier=${tier}`,
      clientReferenceId: paymentId,
      metadata: {
        payment_id: paymentId,
        member_id: memberId,
        tier,
        type: 'membership',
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

  await context.env.DB.prepare(
    `INSERT INTO payments (id, member_id, amount, type, reference_id, status, stripe_session_id)
     VALUES (?, ?, ?, 'membership', ?, 'pending', ?)`
  ).bind(paymentId, memberId, amount, tier, session.id).run()
  if (priceFor) await keepPriceConfirmation(context.env.DB, paymentId, priceConfirmation(priceFor, !!child))
  await markCheckoutStarted(context.env.DB, [paymentId])
  await closeEarlierCheckouts(context, memberId, paymentId)

  return jsonResponse({
    paymentId,
    tier,
    amount,
    paymentUrl: session.url,
    successUrl: `/membership/success?paymentId=${paymentId}`,
  })
}
