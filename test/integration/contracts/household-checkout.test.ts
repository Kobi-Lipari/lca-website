// test/integration/contracts/household-checkout.test.ts
// POST /api/registrations/household and GET /api/registrations/household/[orderId] keep their contracts
// (domain/contracts/registration.ts), with HOUSEHOLD_CHECKOUT_ON held on for the file.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts } from '../../../domain/contracts'
import { onRequestPost as householdPost } from '../../../functions/api/registrations/household'
import { onRequestGet as householdGet } from '../../../functions/api/registrations/household/[orderId]'
import { seedMember, seedTournament } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

vi.mock('../../../functions/utils/registration/checkout', () => ({ HOUSEHOLD_CHECKOUT_ON: true }))
beforeEach(resetHarness)

const checkout = contracts['registrations/household'].POST
const order = contracts['registrations/household/[orderId]'].GET

describe('household checkout contracts', () => {
  it('takes the request the picker sends and refuses one with no key or no players', () => {
    const ok = { tournamentId: 't-1', idempotencyKey: 'abcdefgh-1', players: [{ section: 'Open', senior: false }] }
    expect(checkout.request.safeParse(ok).success).toBe(true)
    expect(checkout.request.safeParse({ ...ok, idempotencyKey: 'short' }).success).toBe(false)
    expect(checkout.request.safeParse({ ...ok, players: undefined }).success).toBe(false)
    expect(checkout.request.safeParse({ ...ok, prefer: 'cheapest' }).success).toBe(false)
  })

  it('answers a checkout and an order read as their contracts say', async () => {
    const payer = await seedMember({ membershipStatus: 'active' })
    const t = await seedTournament({ sections: [{ name: 'Open', entryFee: 30 }] })
    const res = await invoke(householdPost, {
      method: 'POST', as: payer, body: { tournamentId: t, idempotencyKey: 'contract-key-1', players: [{ section: 'Open' }] },
    })
    expect(res.status).toBe(201)
    const made = await expectContract(res, checkout.response)
    const read = await invoke(householdGet, { params: { orderId: made.orderId }, as: payer })
    const body = await expectContract(read, order.response)
    expect(body.lines.map((l) => l.kind)).toEqual(['entry'])
  })
})
