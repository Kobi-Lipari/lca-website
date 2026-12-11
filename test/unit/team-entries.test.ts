// Team and coach entries (Phase 5): who is registered, who pays, and the parent's signed link. The secret is made up.
import { describe, expect, it } from 'vitest'
import { CONFIRM_LINK_SECONDS, confirmationWords, planTeamRegistration, signConfirmToken, verifyConfirmToken, type TeamPlayer } from '@domain/teams/entries'

const player = (playerId: string, confirmation: TeamPlayer['confirmation']): TeamPlayer => ({ playerId, section: 'K-5', confirmation })

describe('planTeamRegistration', () => {
  const players = [player('a', 'confirmed'), player('b', 'waiting'), player('c', 'declined'), player('d', 'confirmed')]
  it('registers only players whose parent confirmed', () => {
    const plan = planTeamRegistration(players, 'parents')
    expect(plan.register.map((p) => p.playerId)).toEqual(['a', 'd'])
    expect(plan.waiting.map((p) => p.playerId)).toEqual(['b'])
    expect(plan.declined.map((p) => p.playerId)).toEqual(['c'])
    expect(plan.settled).toBe(false)
  })
  it('names who pays by the entry\'s mode', () => {
    expect(planTeamRegistration(players, 'parents').payer).toBe('parent')
    expect(planTeamRegistration(players, 'school_invoice').payer).toBe('school')
  })
  it('is settled once nobody waits, and an empty team registers nobody', () => {
    expect(planTeamRegistration([player('a', 'confirmed'), player('c', 'declined')], 'parents').settled).toBe(true)
    expect(planTeamRegistration([], 'parents')).toMatchObject({ register: [], settled: true })
  })
  it('says each state in words', () => {
    expect(confirmationWords('waiting')).toBe('Waiting for a parent')
    expect(confirmationWords('confirmed')).toBe('Parent confirmed')
    expect(confirmationWords('declined')).toBe('Parent declined')
  })
})

describe('the confirmation link', () => {
  const secret = 'sample-secret-for-tests-only'
  const now = 1_800_000_000
  const claims = { teamEntryId: 7, playerId: 'm-1', exp: now + CONFIRM_LINK_SECONDS }

  it('round-trips and keeps its claims', async () => {
    const token = await signConfirmToken(claims, secret)
    expect(await verifyConfirmToken(token, secret, now)).toEqual({ ok: true, claims })
    expect(token).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/)
  })
  it('refuses a token signed with another secret', async () => {
    const token = await signConfirmToken(claims, 'another-secret')
    expect(await verifyConfirmToken(token, secret, now)).toEqual({ ok: false, reason: 'signature' })
  })
  it('refuses a token whose claims were changed', async () => {
    const token = await signConfirmToken(claims, secret)
    const [, sig] = token.split('.')
    const forged = `${btoa(JSON.stringify({ t: 8, p: 'm-1', e: claims.exp })).replace(/=+$/, '')}.${sig}`
    expect(await verifyConfirmToken(forged, secret, now)).toEqual({ ok: false, reason: 'signature' })
  })
  it('refuses an expired token, at the second it ends and after', async () => {
    const token = await signConfirmToken(claims, secret)
    expect((await verifyConfirmToken(token, secret, claims.exp)).ok).toBe(false)
    expect(await verifyConfirmToken(token, secret, claims.exp + 1)).toEqual({ ok: false, reason: 'expired' })
  })
  it('refuses nonsense without throwing', async () => {
    for (const bad of ['', 'abc', 'a.b.c', '.', 'a.', '.b', '%%%.%%%']) {
      const r = await verifyConfirmToken(bad, secret, now)
      expect(r.ok).toBe(false)
    }
  })
})
