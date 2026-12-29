// test/integration/message-email-shape.test.ts — both public message forms take one email address, and nothing is kept
// or mailed otherwise. Every person here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { onRequestPost as contact } from '../../functions/api/contact'
import { onRequestPost as support } from '../../functions/api/support'
import { MESSAGE_EMAIL_WORDS } from '../../functions/utils/formLimits'
import { emailOutbox, invoke, resetHarness } from './harness'

beforeEach(resetHarness)

describe('the email on a public message', () => {
  it.each([['contact', contact], ['support', support]])('is checked by %s before anything is kept', async (_name, handler) => {
    const res = await invoke(handler, { method: 'POST', body: { name: 'Ava Sample', email: 'ava@example.org, ben@example.org', subject: 'Hello', body: 'A question.' } })
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: MESSAGE_EMAIL_WORDS })
    expect(emailOutbox).toHaveLength(0)
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM support_tickets').first<{ n: number }>())?.n).toBe(0)
  })
})
