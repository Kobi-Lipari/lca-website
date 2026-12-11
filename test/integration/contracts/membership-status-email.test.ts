// test/integration/contracts/membership-status-email.test.ts
//
// POST /api/membership/status-email keeps its contract
// (domain/contracts/membershipStatus.ts): the body as the registry gives it,
// the one answer checked through expectContract (which fails a field the
// schema does not name), and its refusals in the shape every error takes.
// The mail service is the harness's stand-in.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts, errorBodySchema } from '../../../domain/contracts'
import { onRequestPost } from '../../../functions/api/membership/status-email'
import { expectContract, flushWaitUntil, invoke, resetHarness } from '../harness'

vi.mock('../../../functions/utils/membershipSwitch', () => ({ NEW_MEMBERSHIP_ON: true }))

const KEYED = { SIGNING_SECRET: 'example-made-up-signing-key-for-the-contract-01' }
let place = 0
beforeEach(() => {
  resetHarness()
  place += 1
})

const contract = contracts['membership/status-email'].POST
const ask = (email: unknown) => invoke(onRequestPost as never, { method: 'POST', body: { email }, headers: { 'CF-Connecting-IP': `192.0.2.${place}` }, env: KEYED })

describe('POST /api/membership/status-email contract', () => {
  it('reads an address, and lets a field it does not read pass', () => {
    expect(contract.request.safeParse({ email: 'a@example.org' }).success).toBe(true)
    expect(contract.request.safeParse({ email: 'a@example.org', member: 'x' }).success).toBe(true)
    expect(contract.request.safeParse({ email: 5 }).success).toBe(false)
  })

  it('answers one message and nothing else', async () => {
    const res = await ask(`contract.${place}@example.org`)
    expect(res.status).toBe(200)
    await expectContract(res, contract.response)
    await flushWaitUntil()
    expect(contract.response.safeParse({ message: 'x', member: true }).success).toBe(false)
  })

  it('answers 400 and 429 in the shared error shape', async () => {
    const bad = await ask('not an address')
    expect(bad.status).toBe(400)
    await expectContract(bad, errorBodySchema)
    for (let i = 0; i < 10; i++) await ask(`contract.${place}.${i}@example.org`)
    await flushWaitUntil()
    const limited = await ask(`contract.${place}.x@example.org`)
    expect(limited.status).toBe(429)
    await expectContract(limited, errorBodySchema)
  })
})
