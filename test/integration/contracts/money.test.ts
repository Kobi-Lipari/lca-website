// test/integration/contracts/money.test.ts
// GET /api/admin/money keeps its contract (domain/contracts/money.ts): the
// real handler, rows from the factories. Refusals keep the plain { error } body.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { contracts, errorBodySchema } from '../../../domain/contracts'
import { onRequestGet as moneyGet } from '../../../functions/api/admin/money'
import { seedAdmin, seedMember } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

beforeEach(resetHarness)

const money = contracts['admin/money'].GET

describe('GET admin/money', () => {
  it('answers the totals and each payment with every field', async () => {
    const admin = await seedAdmin()
    const member = await seedMember({ fullName: 'Player One' })
    await env.DB.prepare(
      `INSERT INTO payments (id, member_id, amount, type, reference_id, status) VALUES ('pay-contract-money', ?, 30, 'membership', 'adult', 'completed')`,
    ).bind(member).run()
    const result = await invoke(moneyGet, { as: admin, path: '/api/admin/money?month=all' })
    expect(result.status).toBe(200)
    const body = await expectContract(result, money.response)
    expect(body.payments.find((p) => p.id === 'pay-contract-money')).toMatchObject({ who: 'Player One', amountCents: 3000, status: 'paid' })
  })

  it('refuses a member with the plain error body', async () => {
    const result = await invoke(moneyGet, { as: await seedMember(), path: '/api/admin/money' })
    expect(result.status).toBe(403)
    await expectContract(result, errorBodySchema)
  })
})
