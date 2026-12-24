// test/integration/retired-seat.test.ts — a retired board seat gives nobody access. Every person here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { invoke, resetHarness } from './harness'
import { seedAdmin, seedMember } from './factories'
import { onRequestGet as seatTickets } from '../../functions/api/board/tickets'
import { onRequestPost as assign } from '../../functions/api/admin/board-seats'
import { getActiveSeatIds } from '../../functions/utils/auth'

beforeEach(resetHarness)

async function retiredSeat(): Promise<string> {
  await env.DB.prepare(
    "INSERT OR IGNORE INTO board_members (id, role, name, sort_order, slug, is_active) VALUES ('seat-gone', 'Old Office', 'TBD', 99, 'old-office', 0)",
  ).run()
  return 'seat-gone'
}

describe('a retired board seat', () => {
  it('opens nothing for a term left unended on it', async () => {
    const seat = await retiredSeat()
    const holder = await seedMember()
    await env.DB.prepare('INSERT INTO board_seat_assignments (seat_id, member_id) VALUES (?, ?)').bind(seat, holder).run()
    expect(await getActiveSeatIds(env.DB, holder)).toEqual([])
    expect((await invoke(seatTickets, { as: holder, path: '/api/board/tickets' })).status).toBe(403)
  })

  it('takes no new holder until it is brought back', async () => {
    const seat = await retiredSeat()
    const admin = await seedAdmin()
    const member = await seedMember()
    const add = () => invoke(assign, { method: 'POST', as: admin, body: { seatId: seat, memberId: member } })
    const refused = await add()
    expect(refused.status).toBe(409)
    expect(await refused.json()).toEqual({ error: 'This seat is retired. Bring it back before adding someone to it.' })
    expect((await invoke(assign, { method: 'POST', as: admin, body: { seatId: seat, reactivate: true } })).status).toBe(200)
    expect((await add()).status).toBe(200)
  })
})
