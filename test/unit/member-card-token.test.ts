// test/unit/member-card-token.test.ts
//
// The member card's token (functions/utils/memberCardToken.ts, memberCardQr): signed under the
// purpose 'member-card', the member's id its whole claim, good for 24 hours. Signing, expiry, a
// changed token, another purpose, another key, and a token that is nothing without its signature.
// The key and the ids are made up.
import { describe, expect, it } from 'vitest'
import { MEMBER_CARD_PURPOSE, MEMBER_CARD_TTL_SECONDS, issueMemberCardToken, readMemberCardToken } from '../../functions/utils/memberCardToken'
import { signToken, TokenKeyMissing } from '../../functions/utils/tokens'

const KEY = 'example-made-up-member-card-signing-key-0001'
const OTHER = 'example-made-up-member-card-signing-key-0002'
const NOW = new Date('2026-12-11T15:00:00Z')
const env = { SIGNING_SECRET: KEY }
const b64 = (text: string) => btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

describe('the member card token', () => {
  it('names the member and nothing else, for 24 hours', async () => {
    const { token, expiresAt } = await issueMemberCardToken(env, 'mem-1', NOW)
    expect(MEMBER_CARD_PURPOSE).toBe('member-card')
    expect(MEMBER_CARD_TTL_SECONDS).toBe(86_400)
    expect(expiresAt).toBe('2026-12-12T15:00:00.000Z')
    const payload = JSON.parse(atob(token.split('.')[2].replace(/-/g, '+').replace(/_/g, '/'))) as { p: string; c: Record<string, unknown>; e: number }
    expect(payload).toEqual({ p: 'member-card', c: { m: 'mem-1' }, e: Math.floor(NOW.getTime() / 1000) + 86_400 })
    expect(await readMemberCardToken(env, token, NOW)).toEqual({ ok: true, memberId: 'mem-1' })
  })

  it('is good until its second and not after', async () => {
    const { token } = await issueMemberCardToken(env, 'mem-1', NOW)
    const last = new Date(NOW.getTime() + 86_399_000)
    const first = new Date(NOW.getTime() + 86_400_000)
    expect((await readMemberCardToken(env, token, last)).ok).toBe(true)
    expect(await readMemberCardToken(env, token, first)).toEqual({ ok: false, reason: 'expired' })
  })

  it('refuses a token with any part changed, as invalid', async () => {
    const { token } = await issueMemberCardToken(env, 'mem-1', NOW)
    const [v, s, payload, mac] = token.split('.')
    const forgedClaim = b64(JSON.stringify({ p: 'member-card', c: { m: 'mem-2' }, e: Math.floor(NOW.getTime() / 1000) + 86_400 }))
    const longer = b64(JSON.stringify({ p: 'member-card', c: { m: 'mem-1' }, e: Math.floor(NOW.getTime() / 1000) + 9_999_999 }))
    for (const changed of [`${v}.${s}.${forgedClaim}.${mac}`, `${v}.${s}.${longer}.${mac}`, `${v}.${s}.${payload}.${mac.slice(1)}A`, `${v}.${s}.${payload}`, `${v}.${s}.${payload}.`, token.toUpperCase(), '', 'v1.s..', 'x']) {
      expect(await readMemberCardToken(env, changed, NOW), changed).toEqual({ ok: false, reason: 'invalid' })
    }
  })

  it('is nothing without its signature: the payload alone, or one signed by another key, opens nothing', async () => {
    const { token } = await issueMemberCardToken(env, 'mem-1', NOW)
    const payloadOnly = token.split('.').slice(0, 3).join('.')
    expect(await readMemberCardToken(env, payloadOnly, NOW)).toEqual({ ok: false, reason: 'invalid' })
    const foreign = await signToken(OTHER, MEMBER_CARD_PURPOSE, { m: 'mem-1' }, 3600, NOW)
    expect(await readMemberCardToken(env, foreign, NOW)).toEqual({ ok: false, reason: 'invalid' })
  })

  it('refuses a token signed for another purpose, as invalid, even with the right key and claim', async () => {
    const other = await signToken(KEY, 'club_confirm', { m: 'mem-1' }, 3600, NOW)
    expect(await readMemberCardToken(env, other, NOW)).toEqual({ ok: false, reason: 'invalid' })
  })

  it('refuses a validly signed token whose claim is not exactly one member id', async () => {
    for (const claim of [{ m: 5 }, { m: '' }, { x: 'mem-1' }, { m: 'mem-1', extra: 'a' }]) {
      const token = await signToken(KEY, MEMBER_CARD_PURPOSE, claim, 3600, NOW)
      expect(await readMemberCardToken(env, token, NOW), JSON.stringify(claim)).toEqual({ ok: false, reason: 'invalid' })
    }
  })

  it('reading twice gives the same answer, and costs the card nothing (replay is harmless)', async () => {
    const { token } = await issueMemberCardToken(env, 'mem-1', NOW)
    expect(await readMemberCardToken(env, token, NOW)).toEqual(await readMemberCardToken(env, token, NOW))
  })

  it('reads a token made under the earlier key while the key is being changed', async () => {
    const { token } = await issueMemberCardToken({ SIGNING_SECRET: OTHER }, 'mem-1', NOW)
    expect(await readMemberCardToken({ SIGNING_SECRET: KEY, SIGNING_SECRET_PREVIOUS: OTHER }, token, NOW)).toEqual({ ok: true, memberId: 'mem-1' })
  })

  it('makes and reads nothing while the key is missing or too short', async () => {
    await expect(issueMemberCardToken({}, 'mem-1', NOW)).rejects.toBeInstanceOf(TokenKeyMissing)
    await expect(issueMemberCardToken({ SIGNING_SECRET: 'short' }, 'mem-1', NOW)).rejects.toBeInstanceOf(TokenKeyMissing)
    const { token } = await issueMemberCardToken(env, 'mem-1', NOW)
    expect(await readMemberCardToken({}, token, NOW)).toEqual({ ok: false, reason: 'key_missing' })
  })
})
