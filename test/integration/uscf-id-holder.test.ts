// test/integration/uscf-id-holder.test.ts — one account to a US Chess ID, as far as a member can set it: the profile
// save and the first sign-in. Every person here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { invoke, resetHarness } from './harness'
import { seedMember } from './factories'
import { onRequestPatch as mePatch } from '../../functions/api/me'
import { upsertMemberFromAuth } from '../../functions/utils/admin/members'

const ID = '12345678'
const save = (as: string, body: unknown) => invoke(mePatch, { method: 'PATCH', path: '/api/me', as, body })
const idOf = async (id: string) =>
  (await env.DB.prepare('SELECT uscf_id FROM members WHERE id = ?').bind(id).first<{ uscf_id: string | null }>())?.uscf_id ?? null

beforeEach(resetHarness)

describe('a US Chess ID another account holds', () => {
  it('is refused on the profile save in plain words, and nothing is written', async () => {
    await seedMember({ uscfId: ID })
    const me = await seedMember({ fullName: 'Player One' })
    const res = await save(me, { fullName: 'Player Changed', uscfId: ` ${ID} ` })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: 'That US Chess ID already belongs to another LCA account. Contact us if it should be moved to yours.' })
    expect(await idOf(me)).toBeNull()
    expect((await env.DB.prepare('SELECT full_name FROM members WHERE id = ?').bind(me).first<{ full_name: string }>())?.full_name).toBe('Player One')
  })

  it('leaves alone an account saving the ID it already has, and lets one take a walk-in guest\'s', async () => {
    await seedMember({ uscfId: ID })
    const already = await seedMember({ uscfId: ID })
    expect((await save(already, { fullName: 'Player Two', uscfId: ID })).status).toBe(200)
    await seedMember({ uscfId: '87654321', role: 'guest' })
    const me = await seedMember()
    expect((await save(me, { uscfId: '87654321' })).status).toBe(200)
    expect(await idOf(me)).toBe('87654321')
  })

  it('is not taken from a sign-up\'s own record, though an admin\'s invite keeps what the admin typed', async () => {
    await seedMember({ uscfId: ID })
    const signed = await upsertMemberFromAuth(env.DB, { id: 'new-signup', email: 'one@test.lca', user_metadata: { uscf_id: ID } })
    expect(signed.uscf_id).toBeNull()
    const invited = await upsertMemberFromAuth(env.DB, { id: 'new-invite', email: 'two@test.lca', user_metadata: { uscf_id: ID } }, undefined, true)
    expect(invited.uscf_id).toBe(ID)
  })
})
