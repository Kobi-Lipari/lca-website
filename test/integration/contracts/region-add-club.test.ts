// POST /api/workspace/region keeps its contract (domain/contracts/clubs.ts),
// through the real handler. Every region and person here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { contracts, errorBodySchema } from '../../../domain/contracts'
import { onRequestPost as addPost } from '../../../functions/api/workspace/region'
import { seedMember } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

beforeEach(resetHarness)

describe('POST /api/workspace/region keeps its contract', () => {
  it('takes and answers within it, and refuses as an error body', async () => {
    const region = `Example Region ${crypto.randomUUID().slice(0, 8)}`
    const holder = await seedMember({ fullName: 'Player One' })
    const seat = `seat-${crypto.randomUUID().slice(0, 8)}`
    await env.DB.prepare(
      `INSERT INTO board_members (id, role, name, sort_order, slug, category, is_active) VALUES (?, 'Example Region Representative', '', 99, ?, 'regional_rep', 1)`,
    ).bind(seat, seat).run()
    await env.DB.prepare('INSERT INTO seat_regions (seat_id, region) VALUES (?, ?)').bind(seat, region).run()
    await env.DB.prepare('INSERT INTO board_seat_assignments (seat_id, member_id) VALUES (?, ?)').bind(seat, holder).run()

    const contract = contracts['workspace/region'].POST
    const sent = { name: `Example ${crypto.randomUUID().slice(0, 8)} Club`, city: 'Example Added Town', region }
    expect(contract.request.safeParse(sent).success).toBe(true)
    await expectContract(await invoke(addPost, { method: 'POST', as: holder, aal: 'aal1', body: sent }), contract.response)
    const refused = await invoke(addPost, { method: 'POST', as: await seedMember(), aal: 'aal1', body: sent })
    expect(refused.status).toBe(403)
    await expectContract(refused, errorBodySchema)
  })
})
