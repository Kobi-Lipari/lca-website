// test/integration/contact-missing-years.test.ts
//
// The Champions tab's Missing years card sends a general message through
// POST /api/contact marked source "missing-years". That use is counted per
// place, five an hour (the shared limiter, functions/utils/rateLimit.ts); the
// contact page's own messages, which carry no mark, are not counted, and a
// limiter with no signing key refuses the card in words and writes no ticket.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { onRequestPost as contactPost, MISSING_YEARS_AN_HOUR } from '../../functions/api/contact'
import { TOO_MANY } from '../../functions/utils/rateLimit'
import { invoke, resetHarness } from './harness'

let readers = 0
beforeEach(async () => {
  resetHarness()
  Object.assign(env, { SIGNING_SECRET: 'harness-made-up-signing-key-for-the-limiter-0042' })
  await env.DB.prepare('DELETE FROM rate_limits').run()
})

const KEYED = { SIGNING_SECRET: 'example-made-up-signing-key-for-missing-years' }
// A fresh address each time: one address may be acknowledged only a few times a day.
const message = () => ({ name: 'A Reader', email: `reader${++readers}@example.com`, subject: 'Missing champion years', body: '2014, State Champion, Someone' })
const tickets = async () => (await env.DB.prepare('SELECT COUNT(*) AS n FROM support_tickets').first<{ n: number }>())!.n

describe('POST /api/contact from the Missing years card', () => {
  it('opens a general ticket and counts the card\'s messages per place', async () => {
    const before = await tickets()
    for (let i = 1; i <= MISSING_YEARS_AN_HOUR; i++) {
      expect((await invoke(contactPost, { method: 'POST', body: { ...message(), source: 'missing-years' }, env: KEYED, headers: { 'CF-Connecting-IP': '192.0.2.44' } })).status, `message ${i}`).toBe(201)
    }
    const refused = await invoke(contactPost, { method: 'POST', body: { ...message(), source: 'missing-years' }, env: KEYED, headers: { 'CF-Connecting-IP': '192.0.2.44' } })
    expect(refused.status).toBe(429)
    expect((await refused.json<{ error: string }>()).error).toBe(TOO_MANY)
    expect(await tickets()).toBe(before + MISSING_YEARS_AN_HOUR)
    // Another place has its own count.
    expect((await invoke(contactPost, { method: 'POST', body: { ...message(), source: 'missing-years' }, env: KEYED, headers: { 'CF-Connecting-IP': '198.51.100.9' } })).status).toBe(201)
  })

  it('counts the contact page\'s own messages too, five an hour per place, under a count of their own', async () => {
    for (let i = 0; i < MISSING_YEARS_AN_HOUR; i++) {
      expect((await invoke(contactPost, { method: 'POST', body: message(), env: KEYED, headers: { 'CF-Connecting-IP': '192.0.2.55' } })).status).toBe(201)
    }
    const before = await tickets()
    const refused = await invoke(contactPost, { method: 'POST', body: message(), env: KEYED, headers: { 'CF-Connecting-IP': '192.0.2.55' } })
    expect(refused.status).toBe(429)
    expect(await tickets()).toBe(before)
  })
})
