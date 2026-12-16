// The admin home's three calls (src/areas/admin/api.ts, WS08): each goes to its address with the signed-in person's
// token, Mark seen is a POST, and a refusal rejects with the server's own words.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase', () => ({ supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'tok-admin' } } }) } } }))

const { adminGetAutomations, adminGetQueue, adminMarkAutomationSeen } = await import('@/areas/admin/api')

let calls: { url: string; method: string; auth: string | undefined }[] = []
let status = 200
beforeEach(() => {
  calls = []
  status = 200
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, method: init?.method ?? 'GET', auth: (init?.headers as Record<string, string> | undefined)?.Authorization })
    return new Response(JSON.stringify(status === 200 ? { ok: true } : { error: 'Forbidden' }), { status })
  }))
})
afterEach(() => vi.unstubAllGlobals())

describe('the admin home calls', () => {
  it('read the queue and the automations signed in', async () => {
    await adminGetQueue()
    await adminGetAutomations()
    expect(calls).toEqual([
      { url: '/api/admin/queue', method: 'GET', auth: 'Bearer tok-admin' },
      { url: '/api/admin/automations', method: 'GET', auth: 'Bearer tok-admin' },
    ])
  })

  it('post Mark seen to the run\'s address', async () => {
    await adminMarkAutomationSeen(42)
    expect(calls).toEqual([{ url: '/api/admin/automations/42/seen', method: 'POST', auth: 'Bearer tok-admin' }])
  })

  it('reject with the server\'s words on a refusal', async () => {
    status = 403
    await expect(adminGetQueue()).rejects.toThrow('Forbidden')
  })
})
