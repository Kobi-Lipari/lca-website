// test/integration/view-as-record.test.ts — no view of a member starts without its line in the activity log. Every
// person here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { invoke, resetHarness } from './harness'
import { seedAdmin, seedMember } from './factories'
import { onRequestPost as impersonate } from '../../functions/api/admin/impersonate/[memberId]'
import * as audit from '../../functions/utils/admin/audit'

// The sign-in service's two calls that make the viewed session, which the harness does not play.
const closed = vi.hoisted(() => [] as string[])
// The account the sign-in service says the viewed session is for; a test names it.
const viewed = vi.hoisted(() => ({ id: '' }))
vi.mock('@supabase/supabase-js', async (importOriginal) => {
  const real = await importOriginal<typeof import('@supabase/supabase-js')>()
  return {
    ...real,
    createClient: (...args: Parameters<typeof real.createClient>) => {
      const client = real.createClient(...args)
      Object.assign(client.auth.admin, {
        generateLink: async () => ({ data: { properties: { hashed_token: 'hash' } }, error: null }),
        signOut: async (token: string) => { closed.push(token); return { data: null, error: null } },
      })
      Object.assign(client.auth, {
        verifyOtp: async () => ({ data: { user: { id: viewed.id }, session: { access_token: 'tok-viewed', refresh_token: 'refresh' } }, error: null }),
      })
      return client
    },
  }
})

beforeEach(resetHarness)

const starts = async () =>
  (await env.DB.prepare("SELECT COUNT(*) AS n FROM admin_audit_log WHERE action = 'impersonation_start'").first<{ n: number }>())?.n ?? 0

describe('starting a view of a member', () => {
  it('hands out no session when the start cannot be recorded', async () => {
    const admin = await seedAdmin()
    const target = await seedMember()
    viewed.id = target
    const go = () => invoke(impersonate, { method: 'POST', as: admin, params: { memberId: target } })
    const failing = vi.spyOn(audit, 'writeAdminAction').mockRejectedValueOnce(new Error('no log'))
    const quiet = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const refused = await go()
    expect(refused.status).toBe(500)
    expect(await refused.json()).toEqual({ error: 'The view could not be recorded, so it was not started. Try again.' })
    expect(await starts()).toBe(0)
    expect(closed).toEqual(['tok-viewed'])
    failing.mockRestore()
    quiet.mockRestore()
    expect((await go()).status).toBe(200)
    expect(await starts()).toBe(1)
  })

  it('hands out no session when the sign-in service made it for another account', async () => {
    closed.length = 0
    const before = await starts()
    const admin = await seedAdmin()
    const target = await seedMember()
    // The member's address here is held by a different account at the sign-in service.
    viewed.id = await seedMember()
    const quiet = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const refused = await invoke(impersonate, { method: 'POST', as: admin, params: { memberId: target } })
    quiet.mockRestore()
    expect(refused.status).toBe(409)
    expect(JSON.stringify(await refused.json())).not.toContain('tok-viewed')
    expect(closed).toEqual(['tok-viewed'])
    expect(await starts()).toBe(before)
  })
})
