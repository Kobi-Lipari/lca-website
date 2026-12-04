// test/integration/contracts/name-checks.test.ts
// Admin's "Names to check" keeps its contract (domain/contracts/members.ts,
// nameParts): GET and POST /api/admin/members/names. The real handlers, with
// NAME_PARTS_ON set through a getter on a mock of its module. The request
// adminSplitNames in src/areas/admin/api.ts sends passes its request
// contract, a key the contract does not name is dropped before the handler
// reads the body, both answers are strict, and every refusal is the plain
// error body or the field error body. Every name and address is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts, errorBodySchema, fieldErrorBodySchema } from '../../../domain/contracts'
import { onRequestGet as namesGet, onRequestPost as namesPost } from '../../../functions/api/admin/members/names'
import { seedMember } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

const flags = vi.hoisted(() => ({ namesOn: false }))
vi.mock('../../../functions/utils/admin/switches', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../functions/utils/admin/switches')>()
  return {
    ...real,
    get NAME_PARTS_ON() {
      return flags.namesOn
    },
  }
})

beforeEach(() => {
  resetHarness()
  flags.namesOn = true
})
afterEach(() => {
  flags.namesOn = false
})

const list = contracts['admin/members/names'].GET
const split = contracts['admin/members/names'].POST

describe('GET /api/admin/members/names keeps its contract', () => {
  it('answers the counts and the names to check, strict', async () => {
    const admin = await seedMember({ role: 'lca_admin' })
    const ava = await seedMember({ fullName: 'Ava Marie Sample', email: 'ava@example.org' })
    await env.DB.prepare("UPDATE members SET first_name = 'Ava Marie', last_name = 'Sample', name_check = 'check' WHERE id = ?").bind(ava).run()
    const res = await invoke(namesGet, { as: admin })
    expect(res.status).toBe(200)
    const answer = await expectContract(res, list.response)
    expect(answer.members).toContainEqual({ id: ava, fullName: 'Ava Marie Sample', firstName: 'Ava Marie', lastName: 'Sample', email: 'ava@example.org', walkIn: false, doubts: ['manyWords'] })
  })

  it('refuses with the plain error body', async () => {
    const member = await seedMember()
    const refused = await invoke(namesGet, { as: member })
    expect(refused.status).toBe(403)
    expect(errorBodySchema.safeParse(await refused.json()).success).toBe(true)
    flags.namesOn = false
    const admin = await seedMember({ role: 'lca_admin' })
    const closed = await invoke(namesGet, { as: admin })
    expect(closed.status).toBe(404)
    expect(errorBodySchema.safeParse(await closed.json()).success).toBe(true)
  })
})

describe('POST /api/admin/members/names keeps its contract', () => {
  it('takes the request the page sends and answers its counts and where the next starts, strict', async () => {
    const admin = await seedMember({ role: 'lca_admin' })
    await seedMember({ fullName: 'Sample, Ben' })
    const body = { runId: crypto.randomUUID() }
    expect(split.request!.safeParse(body).success).toBe(true)
    expect(split.request!.safeParse({ ...body, after: 'mem-1' }).success).toBe(true)
    const res = await invoke(namesPost, { method: 'POST', as: admin, body: { ...body, extra: 'dropped' } })
    expect(res.status).toBe(200)
    const answer = await expectContract(res, split.response)
    expect(answer.sure).toBeGreaterThan(0)
  })

  it('refuses with the plain error body or the field error body', async () => {
    const admin = await seedMember({ role: 'lca_admin' })
    const bad = await invoke(namesPost, { method: 'POST', as: admin, body: { runId: 'x' } })
    expect(bad.status).toBe(400)
    expect(fieldErrorBodySchema.safeParse(await bad.json()).success).toBe(true)

    const member = await seedMember()
    const refused = await invoke(namesPost, { method: 'POST', as: member, body: { runId: crypto.randomUUID() } })
    expect(refused.status).toBe(403)
    expect(errorBodySchema.safeParse(await refused.json()).success).toBe(true)

    flags.namesOn = false
    const closed = await invoke(namesPost, { method: 'POST', as: admin, body: { runId: crypto.randomUUID() } })
    expect(closed.status).toBe(404)
    expect(errorBodySchema.safeParse(await closed.json()).success).toBe(true)
  })
})
