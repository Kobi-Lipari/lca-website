// test/integration/contracts/member-import.test.ts
// Admin's "Add past members" keeps its contract (domain/contracts/members.ts,
// decision 103): POST /api/admin/members/import. The real handler, with
// MEMBER_IMPORT_ON set through a getter on a mock of its module and the sign-in
// service's admin call for making a user answered here. The request
// importPastMembers in src/areas/admin/api.ts sends passes its request
// contract, a key the contract does not name is dropped before the handler
// reads the body, the answer is strict, and every refusal is the plain error
// body or the field error body. Every address is made up.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts, errorBodySchema, fieldErrorBodySchema } from '../../../domain/contracts'
import { onRequestPost as importPost } from '../../../functions/api/admin/members/import'
import { seedMember } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

const flags = vi.hoisted(() => ({ importOn: false }))
vi.mock('../../../functions/utils/admin/switches', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../functions/utils/admin/switches')>()
  return {
    ...real,
    get MEMBER_IMPORT_ON() {
      return flags.importOn
    },
  }
})

let underneath: typeof fetch
beforeEach(() => {
  resetHarness()
  flags.importOn = true
  underneath = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input as RequestInfo, init)
    const url = new URL(request.url)
    if (url.origin === 'https://test-supabase.local' && url.pathname === '/auth/v1/admin/users' && request.method === 'POST') {
      const body = (await request.json()) as { email: string }
      return Response.json({ id: crypto.randomUUID(), aud: 'authenticated', email: body.email, user_metadata: {}, app_metadata: {} })
    }
    return underneath(input, init)
  }) as typeof fetch
})
afterEach(() => {
  globalThis.fetch = underneath
  flags.importOn = false
})

const contract = contracts['admin/members/import'].POST
const made = () => `player-${crypto.randomUUID().slice(0, 8)}@example.org`

describe('POST /api/admin/members/import keeps its contract', () => {
  it('takes the request the page sends and answers six counts, strict', async () => {
    const admin = await seedMember({ role: 'lca_admin' })
    const body = { runId: crypto.randomUUID(), addresses: [made(), 'not one', made()] }
    expect(contract.request!.safeParse(body).success).toBe(true)
    const res = await invoke(importPost, { method: 'POST', as: admin, body: { ...body, extra: 'dropped' } })
    expect(res.status).toBe(200)
    const answer = await expectContract(res, contract.response)
    expect(answer).toEqual({ added: 2, already: 0, signInOnly: 0, doNotSend: 0, notAddress: 1, failed: 0 })
  })

  it('refuses with the plain error body or the field error body', async () => {
    const admin = await seedMember({ role: 'lca_admin' })
    const bad = await invoke(importPost, { method: 'POST', as: admin, body: { runId: 'x', addresses: [] } })
    expect(bad.status).toBe(400)
    expect(fieldErrorBodySchema.safeParse(await bad.json()).success).toBe(true)

    const member = await seedMember()
    const refused = await invoke(importPost, { method: 'POST', as: member, body: { runId: crypto.randomUUID(), addresses: [made()] } })
    expect(refused.status).toBe(403)
    expect(errorBodySchema.safeParse(await refused.json()).success).toBe(true)

    flags.importOn = false
    const closed = await invoke(importPost, { method: 'POST', as: admin, body: { runId: crypto.randomUUID(), addresses: [made()] } })
    expect(closed.status).toBe(404)
    expect(errorBodySchema.safeParse(await closed.json()).success).toBe(true)
  })
})
