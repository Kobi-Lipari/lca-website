// test/integration/invite-rollback.test.ts
// POST /api/admin/members/invite when something fails after the sign-in user is made: the user is deleted (best
// effort), no member row is left, nothing logged names the address, and a retry starts clean. The sign-in service's
// calls are answered here; no outside service is called.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestPost as invitePost } from '../../functions/api/admin/members/invite'
import { seedAdmin } from './factories'
import { invoke, resetHarness } from './harness'

const flags = vi.hoisted(() => ({ failRow: true }))
vi.mock('../../functions/utils/admin/members', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/admin/members')>()
  return {
    ...real,
    upsertMemberFromAuth: (...args: Parameters<typeof real.upsertMemberFromAuth>) => {
      if (flags.failRow) throw new Error('the row could not be made')
      return real.upsertMemberFromAuth(...args)
    },
  }
})

const KEYED = { SIGNING_SECRET: 'example-made-up-signing-key-for-invite-rollback' }
let underneath: typeof fetch
let deleted: string[] = []
let made: string[] = []
beforeEach(() => {
  resetHarness()
  flags.failRow = true
  deleted = []
  made = []
  underneath = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input as RequestInfo, init)
    const url = new URL(request.url)
    if (url.origin === 'https://test-supabase.local') {
      if (request.method === 'DELETE' && url.pathname.startsWith('/auth/v1/admin/users/')) { deleted.push(url.pathname.split('/').at(-1) ?? ''); return Response.json({}) }
      if (request.method === 'POST' && url.pathname === '/auth/v1/admin/users') {
        const body = (await request.json()) as { email: string }
        const id = crypto.randomUUID()
        made.push(id)
        return Response.json({ id, aud: 'authenticated', email: body.email, user_metadata: {}, app_metadata: {} })
      }
      if (request.method === 'POST' && url.pathname === '/auth/v1/admin/generate_link') {
        return Response.json({ action_link: 'https://test-supabase.local/auth/v1/verify?token=made-up', email_otp: '1', hashed_token: 'h', verification_type: 'magiclink', redirect_to: '' })
      }
    }
    return underneath(input, init)
  }) as typeof fetch
})
afterEach(() => { globalThis.fetch = underneath; vi.restoreAllMocks() })

describe('invite rollback', () => {
  it('deletes the sign-in user when the member row fails, logs no address, and a retry then makes the member', async () => {
    const admin = await seedAdmin()
    const address = `rollback-${crypto.randomUUID().slice(0, 8)}@example.org`
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const first = await invoke(invitePost, { method: 'POST', as: admin, env: KEYED, body: { fullName: 'Rae Rollback', email: address } })
    expect(first.status).toBe(502)
    expect(deleted).toEqual(made)
    expect(made).toHaveLength(1)
    expect(await env.DB.prepare('SELECT 1 FROM members WHERE lower(email) = ?').bind(address).first()).toBeNull()
    expect(JSON.stringify(warn.mock.calls)).not.toContain(address)

    flags.failRow = false
    const retry = await invoke(invitePost, { method: 'POST', as: admin, env: KEYED, body: { fullName: 'Rae Rollback', email: address } })
    expect(retry.status).toBe(201)
    expect(await env.DB.prepare('SELECT 1 FROM members WHERE lower(email) = ?').bind(address).first()).not.toBeNull()
  })
})
