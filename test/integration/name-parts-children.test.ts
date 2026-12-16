// test/integration/name-parts-children.test.ts
//
// A child's first and last name on the parent's reads, through the real
// handlers on the database built from the migrations: GET /api/me/children
// and the child's page, GET /api/me/children/[id], answer first_name and
// last_name as stored, null for a name not split, and the child's page keeps
// its contract. Every name and address here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { contracts } from '../../domain/contracts'
import { onRequestGet as childrenGet, onRequestPost as childrenPost } from '../../functions/api/me/children'
import { onRequestGet as childGet } from '../../functions/api/me/children/[id]'
import { seedMember } from './factories'
import { expectContract, invoke, resetHarness } from './harness'

beforeEach(resetHarness)

describe("a child's name in two parts on the parent's reads", () => {
  it('answers the parts as stored on the list and on the child\'s page, and null for a name not split', async () => {
    const parent = await seedMember({ fullName: 'Parent Sample', email: 'parent@example.org' })
    const added = await invoke(childrenPost, { method: 'POST', as: parent, body: { firstName: 'Child', lastName: 'de One' } })
    expect(added.status).toBe(201)
    const unsplit = await seedMember({ fullName: 'Child Two', email: 'parent@example.org' })
    await env.DB.prepare('UPDATE members SET guardian_id = ? WHERE id = ?').bind(parent, unsplit).run()

    const list = await invoke(childrenGet, { as: parent })
    const { children } = await list.json<{ children: Array<{ id: string; full_name: string; first_name: string | null; last_name: string | null; email?: string }> }>()
    expect(children.map((c) => [c.full_name, c.first_name, c.last_name])).toEqual([
      ['Child de One', 'Child', 'de One'],
      ['Child Two', null, null],
    ])
    // The whole row is read, and only the child's fields are answered.
    expect(children.every((c) => !('email' in c) && !('guardian_id' in c) && !('name_check' in c))).toBe(true)

    const first = children[0]
    const res = await invoke(childGet, { as: parent, params: { id: first.id } })
    expect(res.status).toBe(200)
    const page = await expectContract(res, contracts['me/children/[id]'].GET.response)
    expect(page.child).toMatchObject({ full_name: 'Child de One', first_name: 'Child', last_name: 'de One' })
    const other = await expectContract(await invoke(childGet, { as: parent, params: { id: unsplit } }), contracts['me/children/[id]'].GET.response)
    expect(other.child).toMatchObject({ full_name: 'Child Two', first_name: null, last_name: null })
  })
})
