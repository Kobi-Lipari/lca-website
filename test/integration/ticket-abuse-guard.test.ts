// test/integration/ticket-abuse-guard.test.ts
//
// POST /api/support and POST /api/contact open a ticket and mail an
// acknowledgement to the typed address. Both are guarded: a few tickets an hour
// from one place (a signed-in member counts by their own id), and a few a day to
// one address. A refused request opens no ticket and sends no mail; an ordinary
// one is answered as before.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { onRequestPost as contactPost } from '../../functions/api/contact'
import { onRequestPost as supportPost } from '../../functions/api/support'
import { ADDRESS_BUSY, TICKETS_A_DAY_PER_ADDRESS, TICKETS_AN_HOUR } from '../../functions/utils/ticketAbuseGuard'
import { TOO_MANY } from '../../functions/utils/rateLimit'
import { seedMember } from './factories'
import { emailOutbox, invoke, resetHarness } from './harness'

beforeEach(async () => {
  resetHarness()
  Object.assign(env, { SIGNING_SECRET: 'harness-made-up-signing-key-for-the-limiter-0042' })
  await env.DB.prepare('DELETE FROM rate_limits').run()
  await env.DB.prepare('DELETE FROM support_messages').run()
  await env.DB.prepare('DELETE FROM support_tickets').run()
})

const forms = [
  { name: 'support', handler: supportPost },
  { name: 'contact', handler: contactPost },
] as const

const message = (email: string) => ({ name: 'A Reader', email, subject: 'A question', body: 'Hello there.' })
const from = (ip: string) => ({ 'CF-Connecting-IP': ip })
const tickets = async () => (await env.DB.prepare('SELECT COUNT(*) AS n FROM support_tickets').first<{ n: number }>())!.n

describe.each(forms)('POST /api/$name guard', ({ handler }) => {
  it('lets an ordinary request through with the same answer as before', async () => {
    const res = await invoke(handler, { method: 'POST', body: message('reader@example.com'), headers: from('192.0.2.1') })
    expect(res.status).toBe(201)
    const json = await res.json<{ success: boolean; ticketId: string; routedTo: string | null }>()
    expect(Object.keys(json).sort()).toEqual(['routedTo', 'success', 'ticketId'])
    expect(json.success).toBe(true)
    expect(await tickets()).toBe(1)
    expect(emailOutbox.some((e) => e.to === 'reader@example.com')).toBe(true)
  })

  it('refuses a place past its hour with a 429, no ticket and no mail', async () => {
    for (let i = 0; i < TICKETS_AN_HOUR; i++) {
      expect((await invoke(handler, { method: 'POST', body: message(`r${i}@example.com`), headers: from('192.0.2.2') })).status).toBe(201)
    }
    const sent = emailOutbox.length
    const refused = await invoke(handler, { method: 'POST', body: message('another@example.com'), headers: from('192.0.2.2') })
    expect(refused.status).toBe(429)
    expect((await refused.json<{ error: string }>()).error).toBe(TOO_MANY)
    expect(await tickets()).toBe(TICKETS_AN_HOUR)
    expect(emailOutbox.length).toBe(sent)
    expect(emailOutbox.some((e) => e.to === 'another@example.com')).toBe(false)
    // Another place has its own count.
    expect((await invoke(handler, { method: 'POST', body: message('another@example.com'), headers: from('198.51.100.7') })).status).toBe(201)
  })

  it('caps one address at its day however many places ask', async () => {
    for (let i = 0; i < TICKETS_A_DAY_PER_ADDRESS; i++) {
      expect((await invoke(handler, { method: 'POST', body: message('Victim@Example.com'), headers: from(`203.0.113.${10 + i}`) })).status).toBe(201)
    }
    const sent = emailOutbox.filter((e) => e.to === 'victim@example.com' || e.to === 'Victim@Example.com').length
    const refused = await invoke(handler, { method: 'POST', body: message(' victim@example.com '), headers: from('203.0.113.99') })
    expect(refused.status).toBe(429)
    expect((await refused.json<{ error: string }>()).error).toBe(ADDRESS_BUSY)
    expect(await tickets()).toBe(TICKETS_A_DAY_PER_ADDRESS)
    expect(emailOutbox.filter((e) => /victim@example\.com/i.test(e.to)).length).toBe(sent)
    // Another address from the same place is unaffected.
    expect((await invoke(handler, { method: 'POST', body: message('other@example.com'), headers: from('203.0.113.99') })).status).toBe(201)
  })

  it('does not count a day\'s old tickets against an address', async () => {
    for (let i = 0; i < TICKETS_A_DAY_PER_ADDRESS; i++) {
      expect((await invoke(handler, { method: 'POST', body: message('old@example.com'), headers: from(`203.0.113.${20 + i}`) })).status).toBe(201)
    }
    await env.DB.prepare("UPDATE support_tickets SET created_at = datetime('now', '-2 days')").run()
    expect((await invoke(handler, { method: 'POST', body: message('old@example.com'), headers: from('203.0.113.30') })).status).toBe(201)
  })

  it('counts a signed-in member by their own id, not by the shared address', async () => {
    const a = await seedMember({ email: 'm-a@example.com' })
    const b = await seedMember({ email: 'm-b@example.com' })
    for (let i = 0; i < TICKETS_AN_HOUR; i++) {
      expect((await invoke(handler, { method: 'POST', as: a, body: message(`a${i}@example.com`), headers: from('192.0.2.50') })).status).toBe(201)
    }
    expect((await invoke(handler, { method: 'POST', as: a, body: message('a-more@example.com'), headers: from('192.0.2.50') })).status).toBe(429)
    // A second member behind the same address still works.
    expect((await invoke(handler, { method: 'POST', as: b, body: message('b0@example.com'), headers: from('192.0.2.50') })).status).toBe(201)
  })

  it('still answers 400 for a missing field, before any count', async () => {
    const res = await invoke(handler, { method: 'POST', body: { name: 'x', email: 'x@example.com' }, headers: from('192.0.2.60') })
    expect(res.status).toBe(400)
  })

  it('refuses, writing nothing, when the limiter has no signing key', async () => {
    const res = await invoke(handler, { method: 'POST', body: message('nokey@example.com'), env: { SIGNING_SECRET: '' }, headers: from('192.0.2.70') })
    expect(res.status).toBe(503)
    expect(await tickets()).toBe(0)
    expect(emailOutbox.length).toBe(0)
  })
})
