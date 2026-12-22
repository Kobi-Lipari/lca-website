// test/integration/contracts/admin-queue-recipients.test.ts
// Who gets the morning Needs attention email (functions/api/admin/queue/recipients.ts), each answer to its contract through the real
// handler. The rules of who is let in, what is refused and what is logged are in test/integration/needs-attention-email.test.ts.
// Everything here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { contracts, errorBodySchema } from '../../../domain/contracts'
import { onRequestGet, onRequestPut } from '../../../functions/api/admin/queue/recipients'
import { seedAdmin, seedMember, seedSeat } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

beforeEach(async () => {
  resetHarness()
  await env.DB.prepare(`DELETE FROM site_settings WHERE key LIKE 'notice.needs_attention.%'`).run()
  await env.DB.prepare(`DELETE FROM board_seat_assignments WHERE seat_id IN (SELECT id FROM board_members WHERE slug LIKE 'cq-%')`).run()
  await env.DB.prepare(`DELETE FROM board_members WHERE slug LIKE 'cq-%'`).run()
})

describe('GET /api/admin/queue/recipients', () => {
  it('answers the page to its contract, and a refusal to the error body', async () => {
    const admin = await seedAdmin()
    const body = await expectContract(await invoke(onRequestGet, { as: admin }), contracts['admin/queue/recipients'].GET.response)
    expect(body.roles).toEqual([])
    expect(body.options.roles.map((r) => r.value)).toEqual(['lca_officer', 'lca_observer'])
    const refused = await invoke(onRequestGet, { as: await seedMember({ role: 'lca_observer' }) })
    expect(refused.status).toBe(403)
    await expectContract(refused, errorBodySchema)
  })
})

describe('PUT /api/admin/queue/recipients', () => {
  it('answers the page again to its contract, and a bad choice to the error body', async () => {
    const admin = await seedAdmin()
    await seedSeat({ slug: 'cq-seat', role: 'Contract seat' })
    const person = await seedMember({ fullName: 'Contract Person' })
    const body = await expectContract(
      await invoke(onRequestPut, { method: 'PUT', as: admin, body: { roles: ['lca_officer'], seats: ['cq-seat'], members: [person] } }),
      contracts['admin/queue/recipients'].PUT.response,
    )
    expect(body).toMatchObject({ roles: [{ value: 'lca_officer' }], seats: [{ slug: 'cq-seat' }], members: [{ id: person, name: 'Contract Person' }] })
    const bad = await invoke(onRequestPut, { method: 'PUT', as: admin, body: { roles: ['lca_admin'], seats: [], members: [] } })
    expect(bad.status).toBe(400)
    await expectContract(bad, errorBodySchema)
  })
})
