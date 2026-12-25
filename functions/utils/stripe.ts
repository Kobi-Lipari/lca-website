export async function createCheckoutSession(
  secretKey: string,
  params: {
    productName: string
    amountUsd: number
    successUrl: string
    cancelUrl: string
    clientReferenceId: string
    metadata: Record<string, string>
    /**
     * Prefills the email field at checkout, and — because Stripe addresses
     * its receipt to whatever ends up on the charge — pins that receipt to
     * the address on the member's LCA account. Without it Checkout still
     * asks for an email, so a receipt is still sent; it just goes wherever
     * the payer typed, which may not be the account they hold.
     */
    customerEmail?: string
    /**
     * Several items in one checkout (a family registering together). When
     * given, productName/amountUsd are ignored and each item is its own
     * line on the Stripe page and the receipt.
     */
    lineItems?: Array<{ name: string; amountUsd: number }>
  }
): Promise<{ id: string; url: string }> {
  const body = new URLSearchParams()
  body.set('mode', 'payment')
  body.set('success_url', params.successUrl)
  body.set('cancel_url', params.cancelUrl)
  body.set('client_reference_id', params.clientReferenceId)
  if (params.customerEmail) body.set('customer_email', params.customerEmail)
  const items = params.lineItems?.length
    ? params.lineItems
    : [{ name: params.productName, amountUsd: params.amountUsd }]
  items.forEach((item, i) => {
    body.set(`line_items[${i}][price_data][currency]`, 'usd')
    body.set(`line_items[${i}][price_data][product_data][name]`, item.name)
    body.set(`line_items[${i}][price_data][unit_amount]`, String(Math.round(item.amountUsd * 100)))
    body.set(`line_items[${i}][quantity]`, '1')
  })

  for (const [key, value] of Object.entries(params.metadata)) {
    body.set(`metadata[${key}]`, value)
  }

  const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
  })

  if (!res.ok) {
    // The card processor's own words can repeat what was sent, a payer's email address among it, and every caller
    // logs this error: only the kind and the code of the refusal are kept.
    let kind: string
    try {
      const said = (await res.json()) as { error?: { type?: unknown; code?: unknown } }
      kind = [said.error?.type, said.error?.code].filter((part): part is string => typeof part === 'string' && /^[a-z0-9_]{1,64}$/.test(part)).join(' ')
    } catch {
      kind = ''
    }
    throw new Error(`Stripe API error: ${res.status}${kind ? ` ${kind}` : ''}`)
  }

  return res.json()
}

/**
 * What asking Stripe to close a checkout came to: 'expired' when the page is
 * now closed, 'closed' when Stripe said it was no longer open (already paid,
 * or already lapsed), and 'failed' for anything else, the request included.
 */
export type ExpireCheckoutOutcome = 'expired' | 'closed' | 'failed'

/** The one log line for a checkout that could not be closed; it names the session and Stripe's answer, nothing else. */
export const CHECKOUT_EXPIRE_FAILED_LOG = 'checkout session could not be expired'

/**
 * Closes a Checkout Session so its page can no longer take a payment
 * (POST /v1/checkout/sessions/{id}/expire).
 *
 * Stripe closes only an open session. One already paid or already lapsed is
 * refused with a 400 that says so, which is the outcome wanted anyway, so it
 * counts as 'closed' and nothing is logged. Any other answer, or no answer,
 * is logged in one plain line and reported as 'failed'.
 *
 * Never throws: a caller runs this after its own write, and the person's
 * request must not fail because Stripe did not close a page.
 */
export async function expireCheckoutSession(
  secretKey: string,
  sessionId: string,
): Promise<ExpireCheckoutOutcome> {
  try {
    const res = await fetch(
      `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}/expire`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secretKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      },
    )
    if (res.ok) return 'expired'
    const answer = await res.json<{ error?: { message?: string; code?: string } }>().catch(() => null)
    const message = answer?.error?.message ?? ''
    // Stripe's words for a session that is not open: "Only Checkout Sessions
    // with a status in ["open"] can be expired."
    if (res.status === 400 && /status/i.test(message) && /open/i.test(message)) return 'closed'
    console.warn(CHECKOUT_EXPIRE_FAILED_LOG, { sessionId, status: res.status, code: answer?.error?.code ?? null })
    return 'failed'
  } catch (err) {
    console.warn(CHECKOUT_EXPIRE_FAILED_LOG, { sessionId, status: null, reason: err instanceof Error ? err.message : String(err) })
    return 'failed'
  }
}

/**
 * The amount of each line on a Checkout Session, in cents, in the order the
 * lines were made (GET /v1/checkout/sessions/{id}/line_items). Null when the
 * lines could not be read, or there are more than one page of them.
 */
export async function listCheckoutLineItems(secretKey: string, sessionId: string): Promise<number[] | null> {
  try {
    const res = await fetch(
      `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}/line_items?limit=100`,
      { headers: { Authorization: `Bearer ${secretKey}` } },
    )
    if (!res.ok) return null
    const list = await res.json<{ data?: Array<{ amount_total?: unknown }>; has_more?: boolean }>()
    if (!Array.isArray(list.data) || list.has_more) return null
    const amounts = list.data.map((line) => line.amount_total)
    return amounts.every((n): n is number => typeof n === 'number' && Number.isInteger(n)) ? amounts : null
  } catch {
    return null
  }
}

/**
 * How old a signed payload may be, matching Stripe's own default tolerance.
 *
 * Without this the signature alone proves the body was signed at some point,
 * not that it was signed recently — so anyone who captures one delivery can
 * replay it forever, and every replay of a membership payment is another year
 * granted for free.
 */
const SIGNATURE_TOLERANCE_SECONDS = 300

/**
 * Compares two hex digests without leaking where they diverge.
 *
 * A plain `===` returns as soon as it finds a differing byte, so the time it
 * takes is a measurement of how much of the prefix was right — enough, over
 * many attempts, to reconstruct a valid signature a byte at a time. This
 * always walks the full length and folds every difference into one accumulator.
 */
function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

export interface RetrievedCheckoutSession {
  payment_status: 'paid' | 'unpaid' | 'no_payment_required'
  payment_intent: string | null
  /**
   * Where the checkout itself stands: 'open' while the person can still pay
   * on Stripe's page, 'complete' once they have finished it, 'expired' when
   * the page lapsed (about 24 hours) with nothing charged. Null for an
   * answer that did not carry one.
   */
  status: 'open' | 'complete' | 'expired' | null
  /** The Stripe page to finish paying on; Stripe returns it only while the session is open. */
  url: string | null
  /** What the checkout charges, in cents; null for an answer that did not carry it. */
  amount_total: number | null
  /** The metadata the checkout was made with (its type, payment and entry ids); empty when the answer carried none. */
  metadata: Record<string, string>
}

/**
 * The source of truth for whether a checkout was actually paid.
 *
 * Everything else in this codebase learns that from a webhook, which is fine
 * until the webhook does not arrive — at which point nothing in the product
 * can tell the difference between "not paid" and "we were never told". This
 * asks.
 */
export async function retrieveCheckoutSession(
  secretKey: string,
  sessionId: string,
): Promise<RetrievedCheckoutSession | null> {
  const res = await fetch(
    `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
    { headers: { Authorization: `Bearer ${secretKey}` } },
  )
  if (!res.ok) return null

  const session = await res.json<{
    payment_status?: string
    payment_intent?: string | { id?: string } | null
    status?: string
    url?: string | null
    amount_total?: number | null
    metadata?: Record<string, unknown> | null
  }>()

  const metadata: Record<string, string> = {}
  if (session.metadata && typeof session.metadata === 'object') {
    for (const [k, v] of Object.entries(session.metadata)) if (typeof v === 'string') metadata[k] = v
  }
  const intent = session.payment_intent
  const status = session.status
  return {
    payment_status: (session.payment_status ?? 'unpaid') as RetrievedCheckoutSession['payment_status'],
    payment_intent: typeof intent === 'string' ? intent : intent?.id ?? null,
    status: status === 'open' || status === 'complete' || status === 'expired' ? status : null,
    url: typeof session.url === 'string' && session.url ? session.url : null,
    amount_total: typeof session.amount_total === 'number' && Number.isInteger(session.amount_total) ? session.amount_total : null,
    metadata,
  }
}

/**
 * Verifies the `Stripe-Signature` header using Web Crypto (no Node crypto needed).
 *
 * The header can carry more than one `v1` value: while a webhook secret is
 * being rolled, Stripe signs each delivery with the old secret and the new one,
 * and the order of the two is not promised. A delivery is genuine when any of
 * them matches; reading only the last one would refuse valid deliveries for as
 * long as the roll lasts.
 */
export async function verifyStripeSignature(
  payload: string,
  signatureHeader: string,
  webhookSecret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000)
): Promise<boolean> {
  let timestamp: string | undefined
  const signatures: string[] = []
  for (const part of signatureHeader.split(',')) {
    const at = part.indexOf('=')
    if (at < 0) continue
    const name = part.slice(0, at).trim()
    const value = part.slice(at + 1).trim()
    if (name === 't') timestamp = value
    else if (name === 'v1' && value) signatures.push(value)
  }
  if (!timestamp || signatures.length === 0) return false

  // Reject stale and implausibly-future timestamps before spending a HMAC on
  // them. Math.abs covers clock skew in both directions.
  const signedAt = Number(timestamp)
  if (!Number.isFinite(signedAt)) return false
  if (Math.abs(nowSeconds - signedAt) > SIGNATURE_TOLERANCE_SECONDS) return false

  const signedPayload = `${timestamp}.${payload}`
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(webhookSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const sigBuffer = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(signedPayload))
  const expectedHex = [...new Uint8Array(sigBuffer)].map((b) => b.toString(16).padStart(2, '0')).join('')

  // Every value is compared, so the time taken does not say which one matched.
  let matched = false
  for (const signature of signatures) {
    if (timingSafeEqualHex(expectedHex, signature)) matched = true
  }
  return matched
}
