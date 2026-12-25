// test/integration/donations-checkout.test.ts
//
// POST /api/donations/checkout and where Stripe sends the donor back to
// (WS12). With no returnTo, or any value but 'give', the addresses are
// today's: /donate/success once paid, the home page on a cancel. Only the
// Give page sends returnTo 'give', and then they are /give/thanks and /give
// with the amount kept. The amount rules are today's either way. Stripe is
// the harness's stand-in; no outside service is called.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { invoke, resetHarness, stripeSessions } from './harness'
import { CHECKOUTS_AN_HOUR, TOO_MANY_CHECKOUTS, onRequestPost as donationPost } from '../../functions/api/donations/checkout'

const flags = vi.hoisted(() => ({ on: false }))
vi.mock('../../functions/utils/membershipSwitch', () => ({
  get NEW_MEMBERSHIP_ON() {
    return flags.on
  },
}))

beforeEach(() => {
  flags.on = false
  return resetHarness()
})

const SITE = 'https://lca-website.pages.dev'

describe('where a donor comes back to', () => {
  it.each([undefined, 'donate', 'elsewhere', ''])('keeps today\'s addresses for returnTo %j', async (returnTo) => {
    const res = await invoke(donationPost, { method: 'POST', body: { amount: 25, ...(returnTo === undefined ? {} : { returnTo }) } })
    expect(res.status).toBe(200)
    const { paymentId } = await res.json<{ paymentId: string }>()
    const [session] = stripeSessions
    expect(session.successUrl).toBe(`${SITE}/donate/success?paymentId=${paymentId}`)
    expect(session.cancelUrl).toBe(`${SITE}/`)
  })

  it('ignores returnTo give while the server switch is off', async () => {
    const res = await invoke(donationPost, { method: 'POST', body: { amount: 37, returnTo: 'give' } })
    const { paymentId } = await res.json<{ paymentId: string }>()
    const [session] = stripeSessions
    expect(session.successUrl).toBe(`${SITE}/donate/success?paymentId=${paymentId}`)
    expect(session.cancelUrl).toBe(`${SITE}/`)
  })

  it('sends a donor from the Give page to /give/thanks once paid, and back to /give with the amount on a cancel', async () => {
    flags.on = true
    const res = await invoke(donationPost, { method: 'POST', body: { amount: 37, returnTo: 'give' } })
    expect(res.status).toBe(200)
    const { paymentId } = await res.json<{ paymentId: string }>()
    const [session] = stripeSessions
    expect(session.successUrl).toBe(`${SITE}/give/thanks?paymentId=${paymentId}`)
    expect(session.cancelUrl).toBe(`${SITE}/give?cancelled=1&amount=37`)
  })

  it('refuses an amount under $1 or over $10,000 the same way whatever the return', async () => {
    for (const returnTo of [undefined, 'give']) {
      for (const amount of [0, 0.5, -3, 10001]) {
        const res = await invoke(donationPost, { method: 'POST', body: { amount, ...(returnTo ? { returnTo } : {}) } })
        expect(res.status).toBe(400)
      }
    }
    expect(stripeSessions).toHaveLength(0)
  })

  it('refuses a part of a cent with a plain 400, and still takes whole dollars and cents', async () => {
    const bad = await invoke(donationPost, { method: 'POST', body: { amount: 10.505 } })
    expect(bad.status).toBe(400)
    expect(await bad.json()).toMatchObject({ error: 'Donation amount must be in dollars and cents, such as 25 or 12.50' })
    expect(stripeSessions).toHaveLength(0)
    for (const amount of [25, 12.5, 1.01]) {
      const ok = await invoke(donationPost, { method: 'POST', body: { amount } })
      expect(ok.status).toBe(200)
      expect(Object.keys(await ok.json()).sort()).toEqual(['paymentId', 'paymentUrl'])
    }
  })
})

describe('how many payment pages one place may open', () => {
  const env = { SIGNING_SECRET: 'harness-made-up-signing-key-for-the-limiter-0042' }
  const give = (address: string, amount = 25, extra: Record<string, unknown> = env) =>
    invoke(donationPost, { method: 'POST', body: { amount }, env: extra, headers: { 'CF-Connecting-IP': address } })

  it('answers 429 past the hour\'s count, opens nothing more, and leaves another place alone', async () => {
    for (let i = 0; i < CHECKOUTS_AN_HOUR; i += 1) expect((await give('192.0.2.10')).status).toBe(200)
    const opened = stripeSessions.length
    const refused = await give('192.0.2.10')
    expect(refused.status).toBe(429)
    expect(await refused.json()).toEqual({ error: TOO_MANY_CHECKOUTS })
    expect(stripeSessions.length).toBe(opened)
    expect((await give('192.0.2.11')).status).toBe(200)
  })

  it('never stops a gift when the count cannot be kept', async () => {
    expect((await give('192.0.2.12', 25, { SIGNING_SECRET: '' })).status).toBe(200)
  })
})

describe('guests\' donation checkouts are counted for the whole site too', () => {
  it('past the hour\'s count for every guest together, a guest from a new address is refused and nothing is started; a signed-in member is not counted there', async () => {
    const { GUEST_CHECKOUTS_AN_HOUR_SITE_WIDE, TOO_MANY_CHECKOUTS } = await import('../../functions/api/donations/checkout')
    const { bucketFor, hourStart } = await import('../../functions/utils/rateLimit')
    const { env } = await import('cloudflare:test')
    const secret = (env as unknown as { SIGNING_SECRET: string }).SIGNING_SECRET
    const hour = hourStart(new Date())
    // The whole site's count stands at its limit, as after that many guests from as many addresses.
    await env.DB.prepare('INSERT OR REPLACE INTO rate_limits (bucket, hits, window_start) VALUES (?, ?, ?)')
      .bind(await bucketFor(secret, 'donations/checkout:all', 'member:every-guest', hour), GUEST_CHECKOUTS_AN_HOUR_SITE_WIDE, hour).run()
    const before = stripeSessions.length
    const refused = await invoke(donationPost, { method: 'POST', body: { amount: 1 }, headers: { 'CF-Connecting-IP': '203.0.113.77', 'Content-Type': 'application/json' } })
    expect(refused.status).toBe(429)
    expect(await refused.json()).toEqual({ error: TOO_MANY_CHECKOUTS })
    expect(stripeSessions.length).toBe(before)
    const { seedMember } = await import('./factories')
    const member = await seedMember()
    expect((await invoke(donationPost, { method: 'POST', as: member, body: { amount: 5 } })).status).toBe(200)
    await env.DB.prepare('DELETE FROM rate_limits').run()
  })
})
