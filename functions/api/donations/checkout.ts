// functions/api/donations/checkout.ts
import type { Env } from '../../types'
import { isResponse, optionalAuthedMember } from '../../utils/auth'
import { errorResponse, handleOptions, jsonResponse, parseJsonBody } from '../../utils/response'
import { createCheckoutSession } from '../../utils/stripe'
import { markCheckoutStarted } from '../../utils/payments/checkoutStarted'
import { NEW_MEMBERSHIP_ON } from '../../utils/membershipSwitch'
import { limit } from '../../utils/rateLimit'
import { pauseRefusal } from '../../utils/pauses'

/** How many gift checkouts one place may open in an hour: far more than a room of donors on one connection needs. */
export const CHECKOUTS_AN_HOUR = 30
/** How many payment pages visitors who are not signed in may open in an hour, all together. */
export const GUEST_CHECKOUTS_AN_HOUR_SITE_WIDE = 300
export const TOO_MANY_CHECKOUTS = 'Too many payment pages were opened from here. Please try again in an hour.'

/**
 * Only the amount comes from the body.
 *
 * memberId used to be accepted here and written straight into
 * payments.member_id. This endpoint is unauthenticated, so anyone could
 * attribute a donation to any member id they cared to name. Nothing ever
 * sent it — the donate button only posts an amount — so it was pure attack
 * surface, and signed-in donors were recorded as anonymous either way.
 */
interface DonateBody {
  amount?: number
  /**
   * 'give' is sent only by the Give page (WS12, behind newMembership): the
   * donor comes back to /give/thanks once paid, or to /give with the
   * choices kept if they cancel. Anything else, or nothing, keeps today's
   * addresses (and while the newMembership server switch is off, always), so today's Donate dialog never returns to a page that is not
   * there.
   */
  returnTo?: string
}

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const body = await parseJsonBody<DonateBody>(context.request)
  const amount = body?.amount

  // Donations stay open to anyone, signed in or not. When there is a session
  // we take the member from it, never from the request — which also means a
  // signed-in donor finally gets credited, which they previously did not.
  const authed = await optionalAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed
  const memberId = authed?.member.id ?? null

  if (!amount || typeof amount !== 'number' || amount < 1) {
    return errorResponse('Donation amount must be at least $1', 400)
  }
  // At most two decimal places: a part of a cent cannot be charged. The Give page sends whole dollars; today's Donate dialog may send cents.
  if (!Number.isFinite(amount) || Math.abs(Math.round(amount * 100) - amount * 100) > 1e-6) {
    return errorResponse('Donation amount must be in dollars and cents, such as 25 or 12.50', 400)
  }
  if (amount > 10000) {
    return errorResponse('For donations over $10,000, please contact the board directly', 400)
  }

  // Online payments paused on Admin (sitePauses): no checkout is started and nothing is written.
  const paused = await pauseRefusal(context.env.DB, 'paymentsPaused')
  if (paused) return paused

  // Counted by place, once the amount is one that can be given. A count that cannot be kept never stops a gift.
  const counted = await limit(context.env, context.request, 'donations/checkout', { perHour: CHECKOUTS_AN_HOUR })
  if (!counted.ok && counted.status === 429) return errorResponse(TOO_MANY_CHECKOUTS, 429)
  // And counted once for the whole site, for a visitor who is not signed in: this door takes no sign-in and no spam
  // check, each call opens a payment page at the card processor and writes a row, and a count by place alone is one
  // a sender with many addresses walks around. Far more gifts than a real hour brings stop the door for that hour.
  if (!authed) {
    const all = await limit(context.env, context.request, 'donations/checkout:all', { perHour: GUEST_CHECKOUTS_AN_HOUR_SITE_WIDE, key: 'every-guest' })
    if (!all.ok && all.status === 429) return errorResponse(TOO_MANY_CHECKOUTS, 429)
  }

  const paymentId = `pay-donation-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
  const origin = new URL(context.request.url).origin
  const toGive = NEW_MEMBERSHIP_ON && body?.returnTo === 'give'
  const successUrl = toGive ? `${origin}/give/thanks?paymentId=${paymentId}` : `${origin}/donate/success?paymentId=${paymentId}`
  const cancelUrl = toGive ? `${origin}/give?cancelled=1&amount=${amount}` : `${origin}/`

  let session: { id: string; url: string }
  try {
    session = await createCheckoutSession(context.env.STRIPE_SECRET_KEY, {
      productName: 'Donation to Louisiana Chess Association',
      amountUsd: amount,
      customerEmail: authed?.member.email,
      successUrl,
      cancelUrl,
      clientReferenceId: paymentId,
      metadata: {
        payment_id: paymentId,
        type: 'donation',
        member_id: memberId ?? '',
      },
    })
  } catch (err) {
    console.error('Stripe session creation failed:', err)
    // 424, not 502: on the live domain the host puts its own page in place of a 502, and these words would be lost (decision 84).
    return errorResponse('Could not start the payment process. Please try again in a moment.', 424)
  }

  await context.env.DB.prepare(
    `INSERT INTO payments (id, member_id, amount, type, reference_id, status, stripe_session_id)
     VALUES (?, ?, ?, 'donation', 'donation', 'pending', ?)`,
  ).bind(paymentId, memberId, amount, session.id).run()
  await markCheckoutStarted(context.env.DB, [paymentId])

  return jsonResponse({ paymentId, paymentUrl: session.url })
}