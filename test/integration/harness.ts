// test/integration/harness.ts
import { createHash, createHmac } from 'node:crypto'
import { env } from 'cloudflare:test'
import { prettifyError, type output, type ZodType } from 'zod'
import type { Env } from '../../functions/types'

// The rate limiter counts with this key (the public ticket forms are counted); a made-up one, set at run time.
Object.assign(env, { SIGNING_SECRET: 'harness-made-up-signing-key-for-the-limiter-0042' })

// ── Assertion surfaces ───────────────────────────────────────────

export interface SentEmail {
  to: string
  subject: string
  html: string
  text?: string
  from: string
  /**
   * The message's own headers, keyed by name, as the request carried them: Resend's headers object, or Amazon SES's
   * list of headers read into the same form. Only a message with headers of its own has them, such as a test send's
   * one-click pair.
   */
  headers?: Record<string, string>
  /** Amazon SES's tags on the message, keyed by name: its kind and, for list mail and a test of it, its list. */
  tags?: Record<string, string>
  /** The reply address, kept only when it is a help request's own reply address (it carries "+help-"). */
  replyTo?: string
  /** The catch point that took the message: Resend's or Amazon SES's. */
  via?: 'resend' | 'ses'
}

export interface CreatedStripeSession {
  id: string
  url: string
  /** Flattened metadata[...] fields exactly as sent to Stripe */
  metadata: Record<string, string>
  amountCents: number
  productName: string
  clientReferenceId: string | null
  /** Whose address Stripe will put its receipt against. */
  customerEmail: string | null
  /** Every line on the checkout (one for a single entry, several for a family). */
  lineItems: Array<{ name: string; amountCents: number }>
  /** Where Stripe sends the payer back to once they have paid, and where if they cancel. */
  successUrl: string | null
  cancelUrl: string | null
}

/** Every email "sent" via Resend or Amazon SES during the current test file, each marked with the catch point that took it. */
export const emailOutbox: SentEmail[] = []

/** The signature of every request Amazon SES's catch point took as signed, so a case can look for one where it must not be. */
export const sesSignatures: string[] = []

/** Every Stripe Checkout Session "created" during the current test file. */
export const stripeSessions: CreatedStripeSession[] = []

/** Every session id a request asked Stripe to read (GET /v1/checkout/sessions/{id}), in order. */
export const stripeSessionReads: string[] = []

/** The id of every Checkout Session the site asked Stripe to expire, in order, whatever the answer. */
export const stripeExpireCalls: string[] = []

/** The id of every Checkout Session whose lines the site read, in order, whatever the answer. */
export const stripeLineItemReads: string[] = []

/**
 * Resend behaviour knobs.
 *
 * succeed=false simulates an outage. status picks which kind: 500 is a
 * transient failure the campaign sender will retry, 422 is a rejection of
 * that specific address which it must not retry. failFor narrows the outage
 * to particular recipients, so a test can have one bad address in an
 * otherwise healthy batch.
 *
 * loseAnswer is a count of sends whose answer is lost: each of the next
 * that many messages goes into the outbox, as the service took it, and then
 * the request throws, as a lost answer looks from the site. limitAfter is a
 * count of outside calls, of any host, after which every call throws the
 * Workers runtime's words for an invocation that has used its outside
 * calls, as production does past the plan's limit.
 *
 * Amazon SES's catch point reads the same knobs, answering a refusal with
 * Amazon's code for its status (AMAZON_CODES below) in the x-amzn-errortype
 * header and the body, and two of its own: code, the code a refusal is
 * answered with in place of that one, and noAnswer, a count of requests
 * that get no answer at all: each of the next that many throws before the
 * message is taken.
 */
export const emailBehavior: {
  succeed: boolean
  status: number
  failFor: string[] | null
  loseAnswer: number | null
  limitAfter: number | null
  code: string | null
  noAnswer: number | null
} = { succeed: true, status: 500, failFor: null, loseAnswer: null, limitAfter: null, code: null, noAnswer: null }

/** Amazon's code for each status its catch point is asked to answer; a status with none, a 502 or a 504, comes as a gateway's page. */
export const AMAZON_CODES: Record<number, string> = {
  400: 'MessageRejected',
  401: 'NotAuthorized',
  403: 'AccessDeniedException',
  404: 'NotFoundException',
  408: 'RequestTimeoutException',
  413: 'RequestEntityTooLargeException',
  422: 'MessageRejected',
  429: 'TooManyRequestsException',
  500: 'InternalFailure',
  503: 'ServiceUnavailable',
}

/** The outside calls the interceptor has answered since the last resetHarness, of every host. */
export let fetchCount = 0

/**
 * Amazon SNS in the site's region, as the receiver of Amazon's reports reaches it (WS16 step 8). certificate is the
 * text a GET of any path ending in .pem answers, the test certificate test/integration/helpers/sns.ts sets, or none;
 * certReachable false, or no certificate set, answers that GET with a 503. redirects.certificate, when set, answers a
 * GET of a .pem path with a 302 to that address on another host, and redirects.confirmation the confirming GET; a
 * request that does not ask for redirect 'manual' is then followed there, as the runtime would follow it, so a case
 * can count a second fetch.
 */
export const snsBehavior: {
  certificate: string | null
  certReachable: boolean
  redirects: { certificate: string | null; confirmation: string | null }
} = { certificate: null, certReachable: true, redirects: { certificate: null, confirmation: null } }

/** Every GET of a certificate the SNS catch point took, by its address, so a case can count what the receiver fetched. */
export const snsCertificateFetches: string[] = []

/** Every GET the SNS catch point took whose query holds Action=ConfirmSubscription, by its address. */
export const snsConfirmations: string[] = []

/**
 * Set succeed=false to simulate Stripe being down (createCheckoutSession
 * throws). sessionPaymentStatus is what a retrieved Checkout Session reports,
 * which is how the success page finds out a payment cleared when the webhook
 * never arrived.
 */
export const stripeBehavior: {
  succeed: boolean
  sessionPaymentStatus: 'paid' | 'unpaid' | 'no_payment_required'
  /** What a retrieved Checkout Session says about the page itself: still open, finished, or lapsed. */
  sessionStatus: 'open' | 'complete' | 'expired'
  /**
   * How a request to expire a session is answered: closed, refused as Stripe
   * refuses a session that is no longer open (already paid or lapsed), a
   * server error, or no answer at all (the request throws, as a network
   * failure does).
   */
  expireAnswer: 'expired' | 'not_open' | 'error' | 'throw'
  /** false answers a read of a session's lines with a 404, as for a session Stripe does not know. */
  lineItemsReadable: boolean
  /** What a retrieved session says it charged, in cents; null answers the sum of the lines the session was made with. */
  amountTotal: number | null
} = { succeed: true, sessionPaymentStatus: 'paid', sessionStatus: 'complete', expireAnswer: 'expired', lineItemsReadable: true, amountTotal: null }

/**
 * Extra user_metadata for the stubbed Supabase user. Real accounts carry a
 * signup snapshot here — 202 of 205 production users have a full_name and a
 * few have a uscf_id — and that snapshot is never updated afterwards, so
 * tests need to be able to reproduce a stale one.
 */
export const authBehavior: { extraMetadata: Record<string, unknown> } = { extraMetadata: {} }

/**
 * The US Chess ratings API, keyed by USCF id.
 *
 * ratings is what /members/{id} returns verbatim, so a member unrated in a
 * system is an entry with no `rating` key — not a null, which is a real
 * distinction the snapshot code has to get right. reachable=false simulates
 * the outage case, where recording nothing is correct and recording a null
 * would be indistinguishable later from a genuine unrating.
 */
export const uscfBehavior: {
  reachable: boolean
  members: Record<string, { ratings: unknown[]; lastChangedDate?: string; expirationDate?: string; stateRep?: string; jurisdiction?: string }>
} = { reachable: true, members: {} }

/**
 * The Anthropic Messages API, as the scoresheet scanner sees it.
 *
 * reply is the text the model "answers" with; null means a small, valid
 * two-row scan. status other than 200 simulates the service failing, and
 * throws=true a network failure before any status. Every request is kept in
 * anthropicRequests so a test can check what was sent: the model, the
 * prompt, and that the image went through untouched.
 */
export interface AnthropicRequest {
  apiKey: string | null
  model: string
  mediaType: string
  imageBase64: string
  prompt: string
}

export const anthropicBehavior: {
  reply: string | null
  status: number
  throws: boolean
} = { reply: null, status: 200, throws: false }

export const anthropicRequests: AnthropicRequest[] = []

/**
 * The spam check's provider, at its siteverify address (functions/utils/spamCheck.ts, WS09 step 25). answer 'pass'
 * says success, 'fail' says no with the provider's code for a bad token, and 'none' gives no answer at all, as a
 * provider that does not answer within the check's five seconds would. Every request is kept in spamCheckRequests
 * as the form fields it sent, so a case can check what went out and what did not.
 */
export const spamCheckBehavior: { answer: 'pass' | 'fail' | 'none' } = { answer: 'pass' }

export const spamCheckRequests: Array<Record<string, string>> = []

export const DEFAULT_SCAN_REPLY = JSON.stringify({
  header: { whiteName: 'White Player', blackName: 'Black Player', result: '1-0', legibility: 'clear' },
  rows: [
    { n: 1, white: { raw: 'e4', confidence: 'high' }, black: { raw: 'e5', confidence: 'high' } },
    { n: 2, white: { raw: 'Nf3', alts: ['Nf5'], confidence: 'medium' }, black: null },
  ],
})

/**
 * Work an endpoint handed to context.waitUntil during the current test.
 *
 * The context used to discard these. They did not vanish — a floating
 * promise still runs — they just ran at a moment no test controlled, which
 * is how background sends end up interleaved with assertions. Collecting
 * them makes that work awaitable; see flushWaitUntil.
 */
const backgroundWork: Promise<unknown>[] = []

/**
 * Runs the background work scheduled so far, and anything it schedules in
 * turn. Call this after invoking an endpoint whose real behaviour continues
 * past the response.
 */
export async function flushWaitUntil(): Promise<void> {
  while (backgroundWork.length > 0) {
    await Promise.all(backgroundWork.splice(0))
  }
}

export function resetHarness(): void {
  backgroundWork.length = 0
  emailOutbox.length = 0
  sesSignatures.length = 0
  stripeSessions.length = 0
  stripeExpireCalls.length = 0
  stripeLineItemReads.length = 0
  stripeSessionReads.length = 0
  emailBehavior.succeed = true
  emailBehavior.status = 500
  emailBehavior.failFor = null
  emailBehavior.loseAnswer = null
  emailBehavior.limitAfter = null
  emailBehavior.code = null
  emailBehavior.noAnswer = null
  fetchCount = 0
  snsBehavior.certificate = null
  snsBehavior.certReachable = true
  snsBehavior.redirects = { certificate: null, confirmation: null }
  snsCertificateFetches.length = 0
  snsConfirmations.length = 0
  stripeBehavior.succeed = true
  stripeBehavior.sessionPaymentStatus = 'paid'
  stripeBehavior.sessionStatus = 'complete'
  stripeBehavior.expireAnswer = 'expired'
  stripeBehavior.lineItemsReadable = true
  stripeBehavior.amountTotal = null
  authBehavior.extraMetadata = {}
  uscfBehavior.reachable = true
  uscfBehavior.members = {}
  anthropicBehavior.reply = null
  anthropicBehavior.status = 200
  anthropicBehavior.throws = false
  anthropicRequests.length = 0
  spamCheckBehavior.answer = 'pass'
  spamCheckRequests.length = 0
}

// ── Fetch interceptor ────────────────────────────────────────────
// One interceptor for every external service. Everything else about the code under
// test runs for real: supabase-js builds a real /auth/v1/user request,
// createCheckoutSession builds a real Stripe form body, sendEmail builds
// a real Resend JSON body. We answer at the network edge only.

let installed = false
let sessionCounter = 0

// ── Access tokens ────────────────────────────────────────────────
// requireAdmin reads the aal claim straight off the bearer token, so a bare
// member id is no longer enough to reach an admin route — the harness has to
// hand out something JWT-shaped. Only the payload segment is ever read (by
// readTokenAal in functions/utils/auth, and by the interceptor below);
// nothing verifies the signature, so the third segment is a placeholder.

function base64Url(value: string): string {
  return btoa(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export type Aal = 'aal1' | 'aal2'

/** Builds the access token for a member. aal2 unless a test says otherwise. */
export function accessToken(memberId: string, aal: Aal = 'aal2'): string {
  const header = base64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const payload = base64Url(JSON.stringify({ sub: memberId, aal, role: 'authenticated' }))
  return `${header}.${payload}.harness-not-a-signature`
}

/** The member id inside a harness token, or the token itself when it is a
 *  bare string — negative tests still pass things like "invalid-token". */
function memberIdFromToken(token: string): string | null {
  const parts = token.split('.')
  if (parts.length !== 3) return token
  try {
    const claims = JSON.parse(
      atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')),
    ) as { sub?: string }
    return claims.sub ?? null
  } catch {
    return null
  }
}

// ── Amazon SES ───────────────────────────────────────────────────
// The catch point's own check of Signature Version 4, written apart from
// functions/utils/mail/sigv4.ts. The pool binds AKIDEXAMPLE, the example key
// id of AWS's own documentation, which opens nothing, with a made-up secret
// (vitest.integration.config.ts).

const SES_HOST = 'email.us-east-1.amazonaws.com'
const SES_PATH = '/v2/email/outbound-emails'
const SES_SCOPE = 'us-east-1/ses/aws4_request'
/** Amazon SNS's host in the same region, where the receiver of Amazon's reports fetches certificates and confirms its subscription. */
const SNS_HOST = 'sns.us-east-1.amazonaws.com'

/** What SES's v2 SendEmail carries, as far as the catch point reads it. */
interface SesRequestBody {
  FromEmailAddress: string
  Destination: { ToAddresses: string[] }
  Content: {
    Simple: {
      Subject: { Data: string }
      Body: { Html: { Data: string }; Text?: { Data: string } }
      Headers?: Array<{ Name: string; Value: string }>
    }
  }
  EmailTags: Array<{ Name: string; Value: string }>
  ReplyToAddresses?: string[]
}

/**
 * A message's reply address, kept on its outbox entry only when it is a help request's own (it carries "+help-"), so
 * every other entry is as it always was.
 */
function helpReplyTo(address: unknown): { replyTo?: string } {
  return typeof address === 'string' && address.includes('+help-') ? { replyTo: address } : {}
}

/** A refusal as Amazon writes one: its code in the x-amzn-errortype header and in the body, or, with no code, a gateway's page. */
function amazonRefusal(status: number, code: string | null, message: string): Response {
  if (code === null) return new Response(`<html><body><h1>${status}</h1><p>${message}</p></body></html>`, { status, headers: { 'Content-Type': 'text/html' } })
  return Response.json(
    { __type: `com.amazon.coral.service#${code}`, message },
    { status, headers: { 'x-amzn-errortype': `${code}:http://internal.amazon.com/coral/com.amazon.coral.service/` } },
  )
}

/**
 * Why Amazon would refuse this request's signature, or null when it would take it: the Authorization header in its
 * form, with AKIDEXAMPLE, today's date, us-east-1, ses and aws4_request, the three signed headers and a signature of 64
 * hex characters, the request carrying exactly those headers, and a time within the five minutes AWS allows, else 400
 * IncompleteSignature or 403 SignatureDoesNotMatch; and the signature itself, worked out again from the method, the
 * path, the headers as sent and the hash of the body's own bytes, else 403 SignatureDoesNotMatch.
 */
function sesSignatureRefusal(request: Request, url: URL, bytes: Uint8Array): Response | null {
  const now = new Date()
  const today = now.toISOString().slice(0, 10).replace(/-/g, '')
  const form = new RegExp(`^AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/${today}/${SES_SCOPE}, SignedHeaders=content-type;host;x-amz-date, Signature=([0-9a-f]{64})$`)
  const signature = form.exec(request.headers.get('authorization') ?? '')?.[1]
  const time = request.headers.get('x-amz-date') ?? ''
  const names = [...request.headers.keys()].sort().join(';')
  if (!signature || !/^\d{8}T\d{6}Z$/.test(time) || !time.startsWith(today) || names !== 'authorization;content-type;x-amz-date') {
    return amazonRefusal(400, 'IncompleteSignature', 'The request signature does not conform to AWS standards.')
  }
  const at = Date.UTC(+time.slice(0, 4), +time.slice(4, 6) - 1, +time.slice(6, 8), +time.slice(9, 11), +time.slice(11, 13), +time.slice(13, 15))
  if (Math.abs(now.getTime() - at) > 5 * 60 * 1000) return amazonRefusal(403, 'SignatureDoesNotMatch', 'Signature expired.')
  const canonical = [
    request.method,
    url.pathname,
    '',
    `content-type:${request.headers.get('content-type')}\nhost:${url.host}\nx-amz-date:${time}\n`,
    'content-type;host;x-amz-date',
    createHash('sha256').update(bytes).digest('hex'),
  ].join('\n')
  const toSign = ['AWS4-HMAC-SHA256', time, `${today}/${SES_SCOPE}`, createHash('sha256').update(canonical).digest('hex')].join('\n')
  let key: Buffer = createHmac('sha256', `AWS4${(env as unknown as Env).SES_SECRET_ACCESS_KEY ?? ''}`).update(today).digest()
  for (const part of ['us-east-1', 'ses', 'aws4_request']) key = createHmac('sha256', key).update(part).digest()
  if (createHmac('sha256', key).update(toSign).digest('hex') !== signature) {
    return amazonRefusal(403, 'SignatureDoesNotMatch', 'The request signature we calculated does not match the signature you provided.')
  }
  sesSignatures.push(signature)
  return null
}

export function installFetchInterceptor(): void {
  if (installed) return
  installed = true

  globalThis.fetch = (async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> => {
    // Past the limit a call is refused before it is made, so it is not counted. The words are the seam's one copy,
    // imported here at the call rather than at the top: the setup file loads this harness before a test file's
    // mocks of the mail modules are in place, and a static import would load the real ones first.
    if (emailBehavior.limitAfter !== null && fetchCount >= emailBehavior.limitAfter) {
      const { TOO_MANY_OUTSIDE_CALLS } = await import('../../functions/utils/mail/send')
      throw new Error(TOO_MANY_OUTSIDE_CALLS)
    }
    fetchCount++
    const request = new Request(input as RequestInfo, init)
    const url = new URL(request.url)

    // Supabase auth: the bearer token carries the member id in its sub
    // claim (see accessToken). Tokens prefixed "invalid" are still rejected,
    // for negative tests.
    if (url.origin === 'https://test-supabase.local') {
      if (url.pathname === '/auth/v1/user') {
        const auth = request.headers.get('Authorization') ?? ''
        const token = auth.replace(/^Bearer\s+/i, '')
        const memberId = token ? memberIdFromToken(token) : null
        if (!memberId || memberId.startsWith('invalid')) {
          return Response.json(
            { message: 'invalid token' },
            { status: 401 },
          )
        }
        return Response.json({
          id: memberId,
          aud: 'authenticated',
          role: 'authenticated',
          email: `${memberId}@test.lca`,
          user_metadata: { full_name: `Test User ${memberId}`, ...authBehavior.extraMetadata },
          app_metadata: {},
          created_at: '2026-01-01T00:00:00Z',
        })
      }
      return Response.json({ message: 'not implemented in harness' }, { status: 500 })
    }

    // US Chess ratings API.
    if (url.hostname === 'ratings-api.uschess.org') {
      if (!uscfBehavior.reachable) {
        return Response.json({ message: 'upstream down' }, { status: 503 })
      }
      const MEMBER_PREFIX = '/api/v1/members/'
      if (url.pathname.startsWith(MEMBER_PREFIX)) {
        const id = url.pathname.slice(MEMBER_PREFIX.length)
        const found = uscfBehavior.members[id]
        if (!found) return Response.json({ message: 'not found' }, { status: 404 })
        return Response.json({
          id,
          firstName: 'Test',
          lastName: 'Player',
          status: 'Active',
          ...found,
        })
      }
      return Response.json({ message: 'not stubbed' }, { status: 500 })
    }

    // Stripe: capture Checkout Session creation.
    if (url.hostname === 'api.stripe.com') {
      // Expiring one session: POST /v1/checkout/sessions/{id}/expire, recorded whatever the answer.
      const expiring = request.method === 'POST' ? /^\/v1\/checkout\/sessions\/([^/]+)\/expire$/.exec(url.pathname) : null
      if (expiring) {
        const id = decodeURIComponent(expiring[1])
        stripeExpireCalls.push(id)
        if (stripeBehavior.expireAnswer === 'throw') throw new TypeError('harness: simulated network failure')
        if (!stripeBehavior.succeed || stripeBehavior.expireAnswer === 'error') {
          return Response.json({ error: { message: 'harness: simulated Stripe outage' } }, { status: 500 })
        }
        if (stripeBehavior.expireAnswer === 'not_open') {
          return Response.json(
            { error: { type: 'invalid_request_error', message: 'Only Checkout Sessions with a status in ["open"] can be expired.' } },
            { status: 400 },
          )
        }
        return Response.json({ id, object: 'checkout.session', status: 'expired', url: null })
      }
      if (!stripeBehavior.succeed) {
        return Response.json(
          { error: { message: 'harness: simulated Stripe outage' } },
          { status: 500 },
        )
      }
      // The lines of one session: GET /v1/checkout/sessions/{id}/line_items, as it was created here.
      const lines = request.method === 'GET' ? /^\/v1\/checkout\/sessions\/([^/]+)\/line_items$/.exec(url.pathname) : null
      if (lines) {
        stripeLineItemReads.push(decodeURIComponent(lines[1]))
        const made = stripeSessions.find((s) => s.id === decodeURIComponent(lines[1]))
        if (!made || stripeBehavior.lineItemsReadable === false) {
          return Response.json({ error: { message: 'harness: no such checkout session' } }, { status: 404 })
        }
        return Response.json({
          object: 'list',
          data: made.lineItems.map((line) => ({ object: 'item', description: line.name, amount_total: line.amountCents, quantity: 1 })),
          has_more: false,
        })
      }
      // Retrieving one session: GET /v1/checkout/sessions/{id}
      const PREFIX = '/v1/checkout/sessions/'
      if (request.method === 'GET' && url.pathname.startsWith(PREFIX)) {
        const id = url.pathname.slice(PREFIX.length)
        stripeSessionReads.push(id)
        return Response.json({
          id,
          payment_status: stripeBehavior.sessionPaymentStatus,
          // One payment intent per checkout, as Stripe's are: two checkouts paid in one case are two charges.
          payment_intent: `pi_from_retrieve_${id}`,
          // The metadata the checkout was made with, as Stripe hands it back.
          metadata: stripeSessions.find((s) => s.id === id)?.metadata ?? {},
          amount_total: stripeBehavior.amountTotal
            ?? stripeSessions.find((s) => s.id === id)?.lineItems.reduce((n, l) => n + l.amountCents, 0),
          status: stripeBehavior.sessionStatus,
          // Stripe hands the page's address back only while it can still be used.
          url: stripeBehavior.sessionStatus === 'open' ? `https://checkout.stripe.test/${id}` : null,
        })
      }

      if (url.pathname === '/v1/checkout/sessions' && request.method === 'POST') {
        const form = new URLSearchParams(await request.text())
        const metadata: Record<string, string> = {}
        for (const [key, value] of form.entries()) {
          const m = key.match(/^metadata\[(.+)\]$/)
          if (m) metadata[m[1]] = value
        }
        const id = `cs_test_${++sessionCounter}`
        const session: CreatedStripeSession = {
          id,
          url: `https://checkout.stripe.test/${id}`,
          metadata,
          amountCents: Number(
            form.get('line_items[0][price_data][unit_amount]') ?? 0,
          ),
          productName:
            form.get('line_items[0][price_data][product_data][name]') ?? '',
          clientReferenceId: form.get('client_reference_id'),
          customerEmail: form.get('customer_email'),
          successUrl: form.get('success_url'),
          cancelUrl: form.get('cancel_url'),
          lineItems: [...form.keys()]
            .map((k) => k.match(/^line_items\[(\d+)\]\[quantity\]$/)?.[1])
            .filter((i): i is string => i !== undefined)
            .map((i) => ({
              name: form.get(`line_items[${i}][price_data][product_data][name]`) ?? '',
              amountCents: Number(form.get(`line_items[${i}][price_data][unit_amount]`) ?? 0),
            })),
        }
        stripeSessions.push(session)
        return Response.json({ id: session.id, url: session.url })
      }
      return Response.json({ error: { message: 'not implemented' } }, { status: 400 })
    }

    // Resend: capture the outbox.
    if (url.hostname === 'api.resend.com') {
      const body = (await request.json()) as {
        from: string
        // sendEmail sends an array; the campaign sender sends a bare string.
        to: string[] | string
        subject: string
        html: string
        text?: string
        headers?: Record<string, string>
      }
      const recipient = Array.isArray(body.to) ? body.to[0] : body.to

      const targeted = emailBehavior.failFor === null
        || emailBehavior.failFor.includes(recipient)
      if (!emailBehavior.succeed && targeted) {
        return Response.json(
          { message: 'harness: simulated Resend outage' },
          { status: emailBehavior.status },
        )
      }
      emailOutbox.push({
        to: recipient,
        subject: body.subject,
        html: body.html,
        text: body.text,
        from: body.from,
        // Kept only when the request carried it, so every entry without one is as before.
        ...(body.headers ? { headers: body.headers } : {}),
        ...helpReplyTo(body.reply_to),
        via: 'resend',
      })
      if (emailBehavior.loseAnswer !== null && emailBehavior.loseAnswer > 0) {
        // The service has the message; the site never hears so.
        emailBehavior.loseAnswer--
        throw new Error('harness: the connection was lost before the answer came')
      }
      return Response.json({ id: `email_${emailOutbox.length}` })
    }

    // Amazon SES: SES's v2 SendEmail, in the site's region. Every request's Signature Version 4 header is held to its
    // form, and its signature worked out again from the request as it came, with node:crypto and the secret the pool
    // binds, apart from the signer under test, so a request signed for one body and sent with another is refused, as
    // Amazon would refuse it. The outbox entry is read into the form Resend's catch point writes, so every outbox suite
    // reads the same entry through either service.
    if (url.hostname === SES_HOST && url.pathname === SES_PATH) {
      if (emailBehavior.noAnswer !== null && emailBehavior.noAnswer > 0) {
        // No answer at all: from the site, the message may or may not have been taken.
        emailBehavior.noAnswer--
        throw new Error('harness: no answer came from Amazon SES')
      }
      const bytes = new Uint8Array(await request.arrayBuffer())
      const unsigned = sesSignatureRefusal(request, url, bytes)
      if (unsigned) return unsigned
      const body = JSON.parse(new TextDecoder().decode(bytes)) as SesRequestBody
      const recipient = body.Destination.ToAddresses[0]
      const targeted = emailBehavior.failFor === null || emailBehavior.failFor.includes(recipient)
      if (!emailBehavior.succeed && targeted) {
        return amazonRefusal(emailBehavior.status, emailBehavior.code ?? AMAZON_CODES[emailBehavior.status] ?? null, 'harness: simulated Amazon SES outage')
      }
      const simple = body.Content.Simple
      emailOutbox.push({
        to: recipient,
        subject: simple.Subject.Data,
        html: simple.Body.Html.Data,
        text: simple.Body.Text?.Data,
        from: body.FromEmailAddress,
        ...(simple.Headers ? { headers: Object.fromEntries(simple.Headers.map(({ Name, Value }) => [Name, Value])) } : {}),
        tags: Object.fromEntries(body.EmailTags.map(({ Name, Value }) => [Name, Value])),
        ...helpReplyTo(body.ReplyToAddresses?.[0]),
        via: 'ses',
      })
      if (emailBehavior.loseAnswer !== null && emailBehavior.loseAnswer > 0) {
        emailBehavior.loseAnswer--
        throw new Error('harness: the connection was lost before the answer came')
      }
      return Response.json({ MessageId: `ses-${emailOutbox.length}` })
    }

    // Amazon SNS, in the site's region: the certificate the receiver of Amazon's reports fetches to check a message's
    // signature, and the address a subscription is confirmed at. Anything else is a path SNS does not hold.
    if (url.hostname === SNS_HOST) {
      const isCert = request.method === 'GET' && url.pathname.endsWith('.pem')
      const isConfirm = request.method === 'GET' && url.searchParams.get('Action') === 'ConfirmSubscription'
      if (isCert) snsCertificateFetches.push(url.href)
      if (isConfirm) snsConfirmations.push(url.href)
      const redirectTo = isCert ? snsBehavior.redirects.certificate : isConfirm ? snsBehavior.redirects.confirmation : null
      if (redirectTo !== null) {
        if (request.redirect !== 'manual') return globalThis.fetch(redirectTo)
        return new Response(null, { status: 302, headers: { Location: redirectTo } })
      }
      if (isCert) {
        if (!snsBehavior.certReachable || snsBehavior.certificate === null) return new Response('harness: Amazon SNS is not answering', { status: 503 })
        return new Response(snsBehavior.certificate, { headers: { 'Content-Type': 'application/x-x509-ca-cert' } })
      }
      if (isConfirm) {
        return new Response('<ConfirmSubscriptionResponse><ConfirmSubscriptionResult/></ConfirmSubscriptionResponse>', { headers: { 'Content-Type': 'text/xml' } })
      }
      return new Response('harness: no such path on Amazon SNS', { status: 404 })
    }

    // The spam check's provider, at its siteverify address (WS09 step 25): a form-encoded POST of the secret and the
    // token, answered from spamCheckBehavior. 'none' waits until the caller gives up, as a provider that never answers;
    // a caller that passes no signal could never give up, so it is refused at once rather than left waiting (WS09 step 26).
    if (url.hostname === 'challenges.cloudflare.com' && url.pathname === '/turnstile/v0/siteverify') {
      spamCheckRequests.push(Object.fromEntries(new URLSearchParams(await request.text())))
      if (spamCheckBehavior.answer === 'none') {
        const signal = init?.signal
        // Thrown, not a returned rejection, as the scanner's catch point below explains.
        if (!signal || signal.aborted) throw new Error('harness: the spam check gave up waiting')
        return new Promise<Response>((_, reject) => {
          signal.addEventListener('abort', () => reject(new Error('harness: the spam check gave up waiting')))
        })
      }
      if (spamCheckBehavior.answer === 'fail') return Response.json({ success: false, 'error-codes': ['invalid-input-response'] })
      return Response.json({ success: true, 'error-codes': [], challenge_ts: new Date().toISOString(), hostname: 'example.org' })
    }

    // Anthropic: the scanner's vision model.
    if (url.hostname === 'api.anthropic.com' && url.pathname === '/v1/messages') {
      const body = (await request.json()) as {
        model: string
        messages: Array<{
          content: Array<
            | { type: 'image'; source: { media_type: string; data: string } }
            | { type: 'text'; text: string }
          >
        }>
      }
      const parts = body.messages[0]?.content ?? []
      const image = parts.find((p) => p.type === 'image') as
        | { source: { media_type: string; data: string } }
        | undefined
      const text = parts.find((p) => p.type === 'text') as { text: string } | undefined
      anthropicRequests.push({
        apiKey: request.headers.get('x-api-key'),
        model: body.model,
        mediaType: image?.source.media_type ?? '',
        imageBase64: image?.source.data ?? '',
        prompt: text?.text ?? '',
      })

      if (anthropicBehavior.throws) {
        // throw, not return Promise.reject(): the Workers runtime reports a
        // returned rejection as unhandled before the caller's catch adopts it.
        throw new Error('harness: simulated network failure')
      }
      if (anthropicBehavior.status !== 200) {
        return Response.json(
          { type: 'error', error: { type: 'harness', message: 'simulated failure' } },
          { status: anthropicBehavior.status },
        )
      }
      return Response.json({
        id: `msg_${anthropicRequests.length}`,
        type: 'message',
        role: 'assistant',
        content: [{ type: 'text', text: anthropicBehavior.reply ?? DEFAULT_SCAN_REPLY }],
        usage: { input_tokens: 1500, output_tokens: 300 },
      })
    }

    // Anything else (USCF lookups etc.): fail loudly so no test
    // silently depends on the live internet.
    throw new Error(`Unmocked external fetch in test: ${request.method} ${request.url}`)
  }) as typeof fetch
}

// ── Handler invocation ───────────────────────────────────────────

type Handler = (context: EventContext<Env, string, unknown>) => Response | Promise<Response>

export interface InvokeOptions {
  method?: string
  /** URL params for [id]-style segments, e.g. { id: 't1' } */
  params?: Record<string, string>
  /** JSON body (objects) or raw string body */
  body?: unknown
  /** member id to act as; omit for anonymous */
  as?: string
  /**
   * Assurance level baked into the token. Defaults to aal2 because that is
   * what a real admin session carries — requireAdmin rejects anything less.
   * Pass aal1 to exercise that rejection.
   */
  aal?: Aal
  path?: string
  headers?: Record<string, string>
  /** raw body string overrides `body` — used for webhook signature tests */
  rawBody?: string
  /** raw body bytes, sent as they are (an image upload); they override `body` and `rawBody` */
  bytes?: Uint8Array
  /**
   * Bindings laid over the pool's own for this call, such as a database
   * wrapped to count its statements. fetch is not a binding, so the
   * interceptor's knobs above still answer every outside call.
   */
  env?: Partial<Env>
}

export async function invoke(
  handler: Handler,
  options: InvokeOptions = {},
): Promise<{
  status: number
  json: <T = Record<string, unknown>>() => Promise<T>
  response: Response
}> {
  const {
    method = 'GET',
    params = {},
    body,
    as,
    aal = 'aal2',
    path = '/api/test',
    headers: given,
    rawBody,
    bytes,
    env: envOverride,
  } = options

  const headers = given ?? {}
  const requestHeaders = new Headers(headers)
  // Cloudflare sets the visitor's address on every request; a call that names none is a new place each time,
  // so counts made by place never build up across tests. A test that checks a count names its own address.
  // A test that hands in headers of its own is deciding what the request carries, and gets exactly that.
  if (given === undefined) requestHeaders.set('CF-Connecting-IP', `198.18.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}`)
  if (as) requestHeaders.set('Authorization', `Bearer ${accessToken(as, aal)}`)

  let requestBody: string | Uint8Array | undefined
  if (bytes !== undefined) {
    requestBody = bytes
  } else if (rawBody !== undefined) {
    requestBody = rawBody
  } else if (body !== undefined) {
    requestBody = JSON.stringify(body)
    if (!requestHeaders.has('Content-Type')) {
      requestHeaders.set('Content-Type', 'application/json')
    }
  }

  const request = new Request(`https://lca-website.pages.dev${path}`, {
    method,
    headers: requestHeaders,
    body: requestBody,
  })

  const context = {
    request,
    env: (envOverride ? { ...(env as unknown as Env), ...envOverride } : env) as unknown as Env,
    params,
    data: {},
    functionPath: path,
    waitUntil: (work: Promise<unknown>) => { backgroundWork.push(work) },
    passThroughOnException: () => {},
    next: async () => new Response(null, { status: 404 }),
  } as unknown as EventContext<Env, string, unknown>

  const response = await handler(context)
  return {
    status: response.status,
    json: () => response.clone().json(),
    response,
  }
}

// ── Contracts ────────────────────────────────────────────────────

/** Deep equality for JSON values; key order does not matter. */
function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const ka = Object.keys(a)
  const kb = Object.keys(b)
  if (ka.length !== kb.length) return false
  return ka.every((k) => Object.hasOwn(b, k) && sameJson((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
}

/**
 * Checks an endpoint's JSON answer against its contract (domain/contracts)
 * and returns the parsed body, typed by the schema.
 *
 * Strict: a missing or mistyped field fails with zod's issues printed, and
 * so does any field the schema does not name, even if the schema was written
 * as a loose object (the parsed copy must equal what the endpoint sent).
 */
export async function expectContract<S extends ZodType>(
  result: { status: number; json: <T>() => Promise<T> },
  schema: S,
): Promise<output<S>> {
  const body = await result.json<unknown>()
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    throw new Error(`Response (status ${result.status}) breaks its contract:\n${prettifyError(parsed.error)}`)
  }
  if (!sameJson(parsed.data, body)) {
    throw new Error(
      `Response (status ${result.status}) carries fields its contract does not name, or the schema changed a value:\n`
      + `sent:   ${JSON.stringify(body)}\nparsed: ${JSON.stringify(parsed.data)}`,
    )
  }
  return parsed.data
}

// ── Stripe webhook signing (REAL HMAC — exercises verifyStripeSignature) ──

/** Signs like Stripe does. The timestamp is injectable so a test can
 *  produce a stale-but-genuine signature — the replay case. */
export async function signStripePayload(
  payload: string,
  timestamp: number = Math.floor(Date.now() / 1000),
): Promise<string> {
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode('whsec_test_harness_secret'),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(`${timestamp}.${payload}`),
  )
  const hex = Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
  return `t=${timestamp},v1=${hex}`
}