// test/integration/contracts/donations-checkout.test.ts
//
// POST /api/donations/checkout keeps its contract (domain/contracts/donations.ts):
// its body as the registry gives it, its answer checked through
// expectContract (which fails a field the schema does not name as well as one
// it lacks), and its refusals in the shape every error takes (errorBodySchema).
// Stripe is the harness's stand-in; no outside service is called.
import { beforeEach, describe, expect, it } from 'vitest'
import { contracts, errorBodySchema } from '../../../domain/contracts'
import { onRequestPost } from '../../../functions/api/donations/checkout'
import { expectContract, invoke, resetHarness } from '../harness'

beforeEach(resetHarness)

const contract = contracts['donations/checkout'].POST
const ask = (body: unknown) => invoke(onRequestPost as never, { method: 'POST', body })

describe('POST /api/donations/checkout contract', () => {
  it('reads the amount and the Give return, and lets a field it does not read pass', () => {
    expect(contract.request.safeParse({ amount: 25 }).success).toBe(true)
    expect(contract.request.safeParse({ amount: 25, returnTo: 'give' }).success).toBe(true)
    expect(contract.request.safeParse({ amount: 25, memberId: 'someone' }).success).toBe(true)
    expect(contract.request.safeParse({ amount: '25' }).success).toBe(false)
  })

  it('answers the payment id and the checkout address, and nothing else', async () => {
    for (const body of [{ amount: 25 }, { amount: 12.5 }, { amount: 25, returnTo: 'give' }]) {
      const res = await ask(body)
      expect(res.status).toBe(200)
      await expectContract(res, contract.response)
    }
  })

  it('refuses a field it does not name and a missing address', () => {
    expect(contract.response.safeParse({ paymentId: 'p', paymentUrl: 'https://checkout.example/s', memberId: 'm' }).success).toBe(false)
    expect(contract.response.safeParse({ paymentId: 'p' }).success).toBe(false)
  })

  it('answers 400 in the shared error shape for an amount under $1, over $10,000, or with a part of a cent', async () => {
    for (const amount of [0, 0.5, 10001, 10.505]) {
      const res = await ask({ amount })
      expect(res.status).toBe(400)
      await expectContract(res, errorBodySchema)
    }
    expect((await ask({})).status).toBe(400)
  })
})
