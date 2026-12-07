// test/integration/contracts/mail-people.test.ts
// GET /api/admin/mail/people-search keeps its contract (domain/contracts/mailPeople.ts) through the real handler,
// with matches and with none, and its refusals keep the error body's. The contract is strict, so an answer that held an
// email, any key but id, name and hint, or a hint not ending in its mark or holding an @, would be refused. Every name
// here is made up.
import { describe, expect, it, beforeEach } from 'vitest'
import { contracts, errorBodySchema } from '../../../domain/contracts'
import { SAME_EMAIL_HINT } from '../../../domain/mail/sameNameHints'
import { onRequestGet as search } from '../../../functions/api/admin/mail/people-search'
import { seedAdmin, seedMember } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

beforeEach(() => {
  resetHarness()
})

const path = (q: string) => `/api/admin/mail/people-search?q=${encodeURIComponent(q)}`

describe('the letter pickers\' member search keeps its contract', () => {
  it('answers matches, and no matches, in the contract', async () => {
    const admin = await seedAdmin()
    await seedMember({ fullName: 'Contract Sample Player', email: 'contract.one@example.org' })
    await seedMember({ fullName: 'Contract Sample Player', email: 'contract.two@example.org' })
    await seedMember({ fullName: 'Contract Sample Alone' })
    const found = await expectContract(await invoke(search, { as: admin, path: path('Contract Sample') }), contracts['admin/mail/people-search'].GET.response)
    expect(found.people.length).toBe(3)
    expect(found.people.map((p) => p.hint ?? null).sort()).toEqual(['contract.o•••', 'contract.t•••', null].sort())
    const none = await expectContract(await invoke(search, { as: admin, path: path('Nobody by this name') }), contracts['admin/mail/people-search'].GET.response)
    expect(none).toEqual({ people: [], more: false })
  })

  it('answers a refusal with the error body', async () => {
    await expectContract(await invoke(search, { as: await seedMember(), path: path('Contract Sample') }), errorBodySchema)
    await expectContract(await invoke(search, { path: path('Contract Sample') }), errorBodySchema)
  })

  it('the contract is strict: an email, any key but id, name and hint, or a hint with no mark, is refused', () => {
    const answer = contracts['admin/mail/people-search'].GET.response
    const person = { id: 'member-sample', name: 'Player Two' }
    expect(answer.safeParse({ people: [person], more: false }).success).toBe(true)
    expect(answer.safeParse({ people: [{ ...person, hint: 'pat.le•••' }], more: false }).success).toBe(true)
    expect(answer.safeParse({ people: [{ ...person, hint: 'player.two@example.org' }], more: false }).success).toBe(false)
    expect(answer.safeParse({ people: [{ ...person, hint: '•••' }], more: false }).success).toBe(false)
    // A hint never holds the @ or what follows it; members who share one address get plain words.
    expect(answer.safeParse({ people: [{ ...person, hint: 'jo@example.o•••' }], more: false }).success).toBe(false)
    expect(answer.safeParse({ people: [{ ...person, hint: SAME_EMAIL_HINT }], more: false }).success).toBe(true)
    expect(answer.safeParse({ people: [{ ...person, club: 'Example Chess Club' }], more: false }).success).toBe(false)
    expect(answer.safeParse({ people: [{ ...person, city: 'Sample City' }], more: false }).success).toBe(false)
    expect(answer.safeParse({ people: [{ ...person, email: 'player.two@example.org' }], more: false }).success).toBe(false)
    expect(answer.safeParse({ people: [{ ...person, full_name: 'Player Two' }], more: false }).success).toBe(false)
    expect(answer.safeParse({ people: [person], more: false, total: 1 }).success).toBe(false)
  })
})
