// test/integration/contracts/follows.test.ts
//
// GET, POST and DELETE /api/me/follows keep their contract (domain/contracts/follows.ts): the list answer, checked
// through expectContract, which fails a field the schema does not name as well as one it lacks; the registry's entry;
// and the refusals in the shape every error takes (errorBodySchema).
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { contracts, errorBodySchema } from '../../../domain/contracts'
import { followBodySchema, followListResponseSchema } from '../../../domain/contracts/follows'
import { onRequestDelete, onRequestGet, onRequestPost } from '../../../functions/api/me/follows'
import { seedMember } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

const KEY = { SIGNING_SECRET: 'example-made-up-signing-key-for-follows-contract' }

beforeEach(async () => {
  resetHarness()
  await env.DB.prepare('DELETE FROM follows').run()
  await env.DB.prepare('DELETE FROM rate_limits').run()
})

describe('/api/me/follows contract', () => {
  it('is in the registry: the list answers all three, and POST and DELETE take the loose body', () => {
    expect(contracts['me/follows'].GET.response).toBe(followListResponseSchema)
    expect(contracts['me/follows'].POST.request).toBe(followBodySchema)
    expect(contracts['me/follows'].POST.response).toBe(followListResponseSchema)
    expect(contracts['me/follows'].DELETE.request).toBe(followBodySchema)
    expect(contracts['me/follows'].DELETE.response).toBe(followListResponseSchema)
  })

  it('holds for an empty list, a follow, and a leave', async () => {
    const me = await seedMember()
    expect((await expectContract(await invoke(onRequestGet, { as: me }), contracts['me/follows'].GET.response)).follows).toEqual([])
    const added = await invoke(onRequestPost, { method: 'POST', as: me, body: { kind: 'player', key: '30000001' }, env: KEY })
    expect((await expectContract(added, contracts['me/follows'].POST.response)).follows).toMatchObject([{ kind: 'player', key: '30000001' }])
    const left = await invoke(onRequestDelete, { method: 'DELETE', as: me, body: { kind: 'player', key: '30000001' }, env: KEY })
    expect((await expectContract(left, contracts['me/follows'].DELETE.response)).follows).toEqual([])
  })

  it('answers every refusal as { error }', async () => {
    const me = await seedMember()
    for (const res of [
      await invoke(onRequestGet, {}),
      await invoke(onRequestPost, { method: 'POST', as: me, body: { kind: 'player', key: 'x' }, env: KEY }),
      await invoke(onRequestPost, { method: 'POST', as: me, body: { kind: 'club', key: 'no-such-club' }, env: KEY }),
    ]) {
      expect(res.status).toBeGreaterThanOrEqual(400)
      await expectContract(res, errorBodySchema)
    }
  })
})
