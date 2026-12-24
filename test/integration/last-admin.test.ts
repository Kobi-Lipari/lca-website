// test/integration/last-admin.test.ts — the site is never left with no LCA admin. Every person here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { invoke, resetHarness } from './harness'
import { seedAdmin, seedMember } from './factories'
import { onRequestPatch as rolePatch } from '../../functions/api/admin/members/[id]/role'
import { LAST_ADMIN_WORDS, ONLY_ADMIN_SQL } from '../../functions/utils/admin/members'

const setRole = (as: string, id: string, role: string) => invoke(rolePatch, { method: 'PATCH', as, params: { id }, body: { role } })
const roleOf = async (id: string) => (await env.DB.prepare('SELECT role FROM members WHERE id = ?').bind(id).first<{ role: string }>())?.role
const onlyAdmin = async (id: string) => (await env.DB.prepare(`SELECT ${ONLY_ADMIN_SQL} AS only`).bind(id).first<{ only: number }>())?.only

beforeEach(resetHarness)

describe('the last LCA admin', () => {
  it('cannot give up the role, in plain words, until someone else holds it', async () => {
    const admin = await seedAdmin()
    const res = await setRole(admin, admin, 'member')
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: LAST_ADMIN_WORDS })
    expect(await roleOf(admin)).toBe('lca_admin')
    expect((await setRole(admin, admin, 'lca_admin')).status).toBe(200)

    const other = await seedMember()
    expect((await setRole(admin, other, 'lca_admin')).status).toBe(200)
    expect((await setRole(admin, admin, 'member')).status).toBe(200)
    expect(await roleOf(admin)).toBe('member')
  })

  it('does not count a child\'s profile, which has no login, as another admin', async () => {
    await env.DB.prepare("UPDATE members SET role = 'member' WHERE role = 'lca_admin'").run()
    const admin = await seedAdmin()
    const child = await seedMember({ role: 'lca_admin' })
    await env.DB.prepare('UPDATE members SET guardian_id = ? WHERE id = ?').bind(admin, child).run()
    expect((await setRole(admin, admin, 'member')).status).toBe(409)
    expect(await onlyAdmin(admin)).toBe(1)
    expect(await onlyAdmin(child)).toBe(0)
  })
})
