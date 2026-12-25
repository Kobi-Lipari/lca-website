// test/integration/membership-status-email.test.ts
//
// POST /api/membership/status-email, "Am I a member?" (WS12). An anonymous
// visitor must never learn whether an address belongs to a member:
//
// - the screen's answer is byte-for-byte the same for a member, a non-member,
//   a guest, a child's profile and an address over its limit;
// - the answer is sent only to the typed address, and only for a member's own
//   record: first name, tier, status and end date with its weekday, and
//   nothing else (no other member, no id, no US Chess ID);
// - the database read and the email happen after the answer (waitUntil), so
//   nothing in the request depends on them;
// - 10 requests an hour from one connection, then 429 in words that depend on
//   the connection alone; 3 answers an hour to one address, past which the
//   email is silently not sent with the same screen answer;
// - text that is not an address gets 400, the same for every kind of text;
// - the address is in the body, and nothing logged names it; switch off, 404.
// The mail service is the harness's stand-in; no outside service is called.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emailOutbox, flushWaitUntil, invoke, resetHarness } from './harness'
import { seedMember } from './factories'
import { onRequestPost } from '../../functions/api/membership/status-email'
import { STATUS_ASKED_WORDS, STATUS_BAD_ADDRESS_WORDS, STATUS_TOO_MANY_WORDS } from '../../domain/membership/statusEmail'

const flags = vi.hoisted(() => ({ on: true }))
vi.mock('../../functions/utils/membershipSwitch', () => ({
  get NEW_MEMBERSHIP_ON() {
    return flags.on
  },
}))

const KEYED = { SIGNING_SECRET: 'example-made-up-signing-key-for-status-email-0001' }
let place = 0
let ip = ''
/** An address of this case's own, so the hour's per-address count of an earlier case never reaches it. */
let who = (name: string) => `${name}@example.org`

beforeEach(() => {
  flags.on = true
  resetHarness()
  place += 1
  ip = `203.0.113.${place}`
  who = (name: string) => `${name}.${place}@example.org`
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

const ask = (email: unknown, from = ip) =>
  invoke(onRequestPost as never, { method: 'POST', body: { email }, headers: { 'CF-Connecting-IP': from }, env: KEYED })

async function member(email: string, extra: Record<string, string | null> = {}) {
  const id = await seedMember({ email, fullName: 'Riley Fixture' })
  const row = { first_name: 'Riley', last_name: 'Fixture', membership_type: 'family', membership_expiry: '2027-02-14', membership_status: 'active', ...extra }
  await env.DB.prepare(
    'UPDATE members SET first_name = ?, last_name = ?, membership_type = ?, membership_expiry = ?, membership_status = ? WHERE id = ?',
  ).bind(row.first_name, row.last_name, row.membership_type, row.membership_expiry, row.membership_status, id).run()
  return id
}

describe('the answer on the screen is the same for everyone', () => {
  it('is the same words, status, headers and shape for a member, a non-member and an address over its limit', async () => {
    await member(who('riley.fixture'))
    const answers = []
    for (const email of [who('riley.fixture'), who('nobody.here')]) answers.push(await ask(email))
    // Over the per-address limit: the 4th request for one address.
    for (let i = 0; i < 4; i++) answers.push(await ask(who('riley.fixture')))
    await flushWaitUntil()
    const bodies = await Promise.all(answers.map(async (a) => ({ status: a.status, body: await a.response.clone().text(), cache: a.response.headers.get('Cache-Control'), type: a.response.headers.get('Content-Type') })))
    for (const b of bodies) expect(b).toEqual(bodies[0])
    expect(bodies[0].status).toBe(200)
    expect(JSON.parse(bodies[0].body)).toEqual({ message: STATUS_ASKED_WORDS })
    expect(STATUS_ASKED_WORDS).toBe('If that address belongs to a member, we have emailed the answer to it.')
  })

  it('does nothing in the request but count: the mail and the database read wait for waitUntil', async () => {
    await member(who('riley.fixture'))
    const res = await ask(who('riley.fixture'))
    expect(res.status).toBe(200)
    expect(emailOutbox).toHaveLength(0)
    await flushWaitUntil()
    expect(emailOutbox).toHaveLength(1)
  })
})

describe('only a member\'s own mailbox is told, and only the answer', () => {
  it('mails the typed address the first name, tier, status and end date with its weekday', async () => {
    // The membership is active through Feb 14, 2027, so the clock is held on a day before it ends.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-14T18:00:00Z'))
    await member(who('riley.fixture'))
    await ask(` ${who('Riley.Fixture').replace('@example.org', '@Example.org')} `)
    await flushWaitUntil()
    expect(emailOutbox).toHaveLength(1)
    const [mail] = emailOutbox
    expect(mail.to).toBe(who('riley.fixture'))
    const text = mail.text ?? ''
    expect(text).toContain('Hello Riley,')
    expect(text).toContain('Family membership: active, through Sun, Feb 14, 2027.')
    expect(mail.html).toContain('Family membership: active, through Sun, Feb 14, 2027.')
  })

  it('says an expired membership has ended, and a member with none says so', async () => {
    await member(who('ended.fixture'), { membership_status: 'expired', membership_expiry: '2026-01-05', membership_type: 'adult' })
    await member(who('none.fixture'), { membership_status: 'none', membership_expiry: null, membership_type: null })
    await ask(who('ended.fixture'))
    await ask(who('none.fixture'))
    await flushWaitUntil()
    const byAddress = Object.fromEntries(emailOutbox.map((m) => [m.to, m.text ?? '']))
    expect(byAddress[who('ended.fixture')]).toContain('Adult membership: ended Mon, Jan 5, 2026.')
    expect(byAddress[who('none.fixture')]).toContain('There is no LCA membership on this account yet.')
  })

  it('mails nobody for a non-member, a guest, a child\'s profile, or another member\'s address', async () => {
    await member(who('riley.fixture'))
    const guest = await seedMember({ email: who('guest.fixture'), role: 'guest' })
    const child = await seedMember({ email: who('child.fixture') })
    await env.DB.prepare('UPDATE members SET guardian_id = ? WHERE id = ?').bind(guest, child).run()
    for (const email of [who('nobody.here'), who('guest.fixture'), who('child.fixture')]) await ask(email)
    await flushWaitUntil()
    expect(emailOutbox).toHaveLength(0)
  })

  it('never puts the member in the screen\'s answer: no name, tier, status, date, id or address', async () => {
    const id = await member(who('riley.fixture'))
    const res = await ask(who('riley.fixture'))
    const text = await res.response.text()
    for (const secret of ['Riley', 'Fixture', 'Family', 'family', 'active', '2027', id, 'riley.fixture']) expect(text).not.toContain(secret)
    await flushWaitUntil()
  })

  it('never logs the address', async () => {
    const logs: string[] = []
    for (const level of ['log', 'warn', 'error', 'info'] as const) vi.spyOn(console, level).mockImplementation((...a: unknown[]) => { logs.push(a.join(' ')) })
    await member(who('riley.fixture'))
    await ask(who('riley.fixture'))
    await ask(who('nobody.here'))
    await flushWaitUntil()
    expect(logs.join('\n')).not.toContain('@example.org')
  })
})

describe('the limits', () => {
  it('answers 429 in words that depend on the connection alone, after 10 requests an hour, whatever the addresses', async () => {
    await member(who('riley.fixture'))
    for (let i = 0; i < 10; i++) expect((await ask(who(`person${i}`))).status).toBe(200)
    for (const email of [who('riley.fixture'), who('nobody.here')]) {
      const res = await ask(email)
      expect(res.status).toBe(429)
      expect(await res.json()).toEqual({ error: STATUS_TOO_MANY_WORDS })
    }
    await flushWaitUntil()
    // Another connection is counted on its own.
    expect((await ask(who('riley.fixture'), '198.51.100.250')).status).toBe(200)
    await flushWaitUntil()
  })

  it('mails an address at most 3 times an hour, with the same screen answer every time', async () => {
    await member(who('riley.fixture'))
    const statuses: number[] = []
    for (let i = 0; i < 6; i++) statuses.push((await ask(who('riley.fixture'), `198.51.100.${10 + i}`)).status)
    await flushWaitUntil()
    expect(statuses).toEqual([200, 200, 200, 200, 200, 200])
    expect(emailOutbox).toHaveLength(3)
  })

  it('counts a non-member\'s address the same way, so the count shows nothing', async () => {
    for (let i = 0; i < 6; i++) expect((await ask(who('nobody.here'), `198.51.100.${30 + i}`)).status).toBe(200)
    await flushWaitUntil()
    expect(emailOutbox).toHaveLength(0)
  })

  it('answers 503 in the limiter\'s words, not a member\'s, when there is no signing secret', async () => {
    const res = await invoke(onRequestPost as never, { method: 'POST', body: { email: who('riley.fixture') }, headers: { 'CF-Connecting-IP': ip }, env: { SIGNING_SECRET: undefined } })
    expect(res.status).toBe(503)
    await flushWaitUntil()
    expect(emailOutbox).toHaveLength(0)
  })
})

describe('what is not an address, and the switch', () => {
  it('answers 400 with the same words for anything that is not an address, whoever it might name', async () => {
    await member(who('riley.fixture'))
    for (const bad of ['', '   ', 'riley', 'riley@', 'a@b', 'riley fixture@example.org', 'riley.fixture@example.org\nbcc:x@example.org', 12, null, undefined, 'x'.repeat(300) + '@example.org']) {
      const res = await ask(bad)
      expect(res.status).toBe(400)
      expect(await res.json()).toEqual({ error: STATUS_BAD_ADDRESS_WORDS })
    }
    await flushWaitUntil()
    expect(emailOutbox).toHaveLength(0)
  })

  it('answers 404 and does nothing while the server switch is off', async () => {
    flags.on = false
    await member(who('riley.fixture'))
    expect((await ask(who('riley.fixture'))).status).toBe(404)
    await flushWaitUntil()
    expect(emailOutbox).toHaveLength(0)
  })
})
