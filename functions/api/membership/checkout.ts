// functions/api/membership/checkout.ts
import type { Env } from '../../types'
import { isResponse, requireAuthedMember } from '../../utils/auth'
import { errorResponse, handleOptions, jsonResponse, parseJsonBody } from '../../utils/response'
import { createCheckoutSession } from '../../utils/stripe'
import { MEMBERSHIP_TIER_PRICES, isMembershipTier, type MembershipTier } from '../../../domain/membership/tiers'
import { markCheckoutStarted } from '../../utils/payments/checkoutStarted'
import { expireCheckoutsLater } from '../../utils/payments/staleCheckouts'
import { pauseRefusal } from '../../utils/pauses'

interface CheckoutBody {
  tier?: string
}

const TIER_LABELS: Record<MembershipTier, string> = {
  adult: 'LCA Adult Membership (1 year)',
  scholastic: 'LCA Scholastic Membership (1 year)',
  family: 'LCA Family Membership (1 year)',
  senior: 'LCA Senior Membership (1 year)',
}

/**
 * One open membership checkout at a time: a page left open in another tab could otherwise be paid as well, charging
 * twice and adding two years. A checkout that also pays for something else (a household order) is left alone. A page
 * already paid or lapsed cannot be closed, and nothing changes for it. Never fails the new checkout.
 */
async function closeEarlierCheckouts(context: Parameters<PagesFunction<Env>>[0], memberId: string, keepPaymentId: string): Promise<void> {
  try {
    const { results } = await context.env.DB.prepare(
      `SELECT p.stripe_session_id AS id FROM payments p
        WHERE p.member_id = ? AND p.type = 'membership' AND p.status = 'pending' AND p.id <> ? AND p.stripe_session_id IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM payments o WHERE o.stripe_session_id = p.stripe_session_id AND o.id <> p.id)
          AND NOT EXISTS (SELECT 1 FROM registration_orders r WHERE r.stripe_session_id = p.stripe_session_id)
        ORDER BY p.created_at DESC, p.rowid DESC LIMIT 5`,
    ).bind(memberId, keepPaymentId).all<{ id: string }>()
    expireCheckoutsLater(context, (results ?? []).map((row) => row.id))
  } catch {
    console.warn('earlier membership checkouts could not be read, so none were closed')
  }
}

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

  const paymentId = `pay-membership-${authed.member.id}-${Date.now().toString(36)}`
  const amount = MEMBERSHIP_TIER_PRICES[tier]
  const origin = new URL(context.request.url).origin

  let session: { id: string; url: string }
  try {
    session = await createCheckoutSession(context.env.STRIPE_SECRET_KEY, {
      productName: TIER_LABELS[tier],
      amountUsd: amount,
      customerEmail: authed.member.email,
      successUrl: `${origin}/membership/success?paymentId=${paymentId}`,
      cancelUrl: `${origin}/membership`,
      clientReferenceId: paymentId,
      metadata: {
        payment_id: paymentId,
        member_id: authed.member.id,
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
  ).bind(paymentId, authed.member.id, amount, tier, session.id).run()
  await markCheckoutStarted(context.env.DB, [paymentId])
  await closeEarlierCheckouts(context, authed.member.id, paymentId)

  return jsonResponse({
    paymentId,
    tier,
    amount,
    paymentUrl: session.url,
    successUrl: `/membership/success?paymentId=${paymentId}`,
  })
}
