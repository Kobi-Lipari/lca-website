// test/integration/contracts/uscf-names.test.ts
// The two methods of /api/admin/members/uscf-names answer to their contracts. What they do is held by
// test/integration/uscf-names.test.ts. Every name and ID is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { contracts, errorBodySchema, fieldErrorBodySchema } from '../../../domain/contracts'
import { onRequestGet, onRequestPost } from '../../../functions/api/admin/members/uscf-names'
import { seedAdmin, seedMember } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

const list = contracts['admin/members/uscf-names'].GET
const mark = contracts['admin/members/uscf-names'].POST

beforeEach(resetHarness)

describe('/api/admin/members/uscf-names', () => {
  it('answers the list, then a mark, to their contracts', async () => {
    const admin = await seedAdmin()
    const member = await seedMember({ fullName: 'Ava Sample', uscfId: '79999991' })
    await env.DB.prepare("INSERT INTO uscf_name_checks (member_id, uscf_id, uscf_name, state) VALUES (?, '79999991', 'Robert Testwood', 'differs')").bind(member).run()
    const answer = await expectContract(await invoke(onRequestGet, { as: admin }), list.response)
    expect(answer.members.find((m) => m.id === member)?.uscfName).toBe('Robert Testwood')
    const body = { memberId: member, uscfId: '79999991' }
    expect(mark.request.safeParse(body).success).toBe(true)
    expect(await expectContract(await invoke(onRequestPost, { as: admin, method: 'POST', body }), mark.response)).toEqual({ ok: true })
    const again = await invoke(onRequestPost, { as: admin, method: 'POST', body })
    expect(again.status).toBe(404)
    await expectContract(again, errorBodySchema)
    const bad = await invoke(onRequestPost, { as: admin, method: 'POST', body: {} })
    expect(bad.status).toBe(400)
    await expectContract(bad, fieldErrorBodySchema)
  })
})
