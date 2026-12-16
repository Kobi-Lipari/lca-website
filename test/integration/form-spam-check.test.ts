// test/integration/form-spam-check.test.ts
//
// The spam check on the two public ticket endpoints, POST /api/contact and POST /api/support. It is off until the
// site key (VITE_TURNSTILE_SITE_KEY) is set: then nothing is asked of the sender and the provider is never called.
// With the site key set the token is required and checked with TURNSTILE_SECRET_KEY before a count is kept or a
// ticket opened; any failure answers 400 in the same plain words, and a missing secret fails closed with a line in
// the server log that the browser never sees. The provider is the harness's catch point; every address and key is
// made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestPost as contactPost } from '../../functions/api/contact'
import { onRequestPost as supportPost } from '../../functions/api/support'
import { SPAM_CHECK_FAILED } from '../../functions/utils/spamCheck'
import { invoke, resetHarness, spamCheckBehavior, spamCheckRequests } from './harness'

let senders = 0
beforeEach(async () => {
  resetHarness()
  Object.assign(env, { SIGNING_SECRET: 'harness-made-up-signing-key-for-the-limiter-0042' })
  await env.DB.prepare('DELETE FROM rate_limits').run()
})
afterEach(() => vi.restoreAllMocks())

const ON = { VITE_TURNSTILE_SITE_KEY: 'example-made-up-site-key', TURNSTILE_SECRET_KEY: 'example-made-up-secret-key' }
const message = (token?: unknown) => ({ name: 'A Reader', email: `reader${++senders}@example.com`, subject: 'A question', body: 'A question about the league.', ...(token === undefined ? {} : { token }) })
const tickets = async () => (await env.DB.prepare('SELECT COUNT(*) AS n FROM support_tickets').first<{ n: number }>())!.n

const FORMS = [['/api/contact', contactPost], ['/api/support', supportPost]] as const

describe.each(FORMS)('POST %s and the spam check', (_name, post) => {
  it('does nothing while the site key is unset or empty, with or without a token', async () => {
    for (const keys of [{}, { VITE_TURNSTILE_SITE_KEY: '' }, { VITE_TURNSTILE_SITE_KEY: '   ', TURNSTILE_SECRET_KEY: 'example-made-up-secret-key' }]) {
      const before = await tickets()
      expect((await invoke(post, { method: 'POST', body: message(), env: keys })).status).toBe(201)
      expect((await invoke(post, { method: 'POST', body: message('left-over-token'), env: keys })).status).toBe(201)
      expect(await tickets()).toBe(before + 2)
    }
    expect(spamCheckRequests).toHaveLength(0)
  })

  it('opens the ticket when the site key is set and the token is good, asking the provider with the secret', async () => {
    const before = await tickets()
    const response = await invoke(post, { method: 'POST', body: message('a-good-token'), env: ON })
    expect(response.status).toBe(201)
    expect(await tickets()).toBe(before + 1)
    expect(spamCheckRequests).toEqual([{ secret: 'example-made-up-secret-key', response: 'a-good-token' }])
  })

  it('answers 400 in plain words with no ticket when the token is missing, and does not ask the provider', async () => {
    const before = await tickets()
    for (const token of [undefined, '', '   ', 42]) {
      const response = await invoke(post, { method: 'POST', body: message(token), env: ON })
      expect(response.status).toBe(400)
      expect((await response.json<{ error: string }>()).error).toBe(SPAM_CHECK_FAILED)
    }
    expect(await tickets()).toBe(before)
    expect(spamCheckRequests).toHaveLength(0)
  })

  it('answers 400 in the same words with no ticket when the provider says the token is no good', async () => {
    spamCheckBehavior.answer = 'fail'
    const before = await tickets()
    const response = await invoke(post, { method: 'POST', body: message('a-bad-token'), env: ON })
    expect(response.status).toBe(400)
    expect((await response.json<{ error: string }>()).error).toBe(SPAM_CHECK_FAILED)
    expect(await tickets()).toBe(before)
    expect(spamCheckRequests).toHaveLength(1)
  })

  it('fails closed when the secret is missing, says why only in the server log, and never to the browser', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const before = await tickets()
    for (const secret of [undefined, '', '  ']) {
      const response = await invoke(post, { method: 'POST', body: message('a-good-token'), env: { VITE_TURNSTILE_SITE_KEY: 'example-made-up-site-key', TURNSTILE_SECRET_KEY: secret } })
      expect(response.status).toBe(400)
      const answer = await response.json<{ error: string }>()
      expect(answer.error).toBe(SPAM_CHECK_FAILED)
      expect(JSON.stringify(answer)).not.toMatch(/secret|TURNSTILE|key/i)
    }
    expect(log).toHaveBeenCalledTimes(3)
    expect(String(log.mock.calls[0][0])).toContain('TURNSTILE_SECRET_KEY is not set')
    expect(await tickets()).toBe(before)
    expect(spamCheckRequests).toHaveLength(0)
  })

  it('still asks for the other required fields first, as it always did', async () => {
    const response = await invoke(post, { method: 'POST', body: { name: 'A Reader' }, env: ON })
    expect(response.status).toBe(400)
    expect((await response.json<{ error: string }>()).error).toBe('All fields are required')
  })
})
