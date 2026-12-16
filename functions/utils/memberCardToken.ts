// functions/utils/memberCardToken.ts
//
// The signed member card's token: signToken (functions/utils/tokens.ts) under
// its own purpose, 'member-card'. The claim is the member's id and nothing
// else (no name, no email, no status); the expiry is the token's own, 24
// hours from issue. Anyone who holds the token reads the id, so it is an
// identifier, not a credential: it opens nothing alone. Only a signed-in
// tournament manager's check-in accepts it, and what that returns is a name
// and a membership status for a person already entered in that manager's
// event.
import type { Env } from '../types'
import { readToken, signToken, type TokenSecrets } from './tokens'

export const MEMBER_CARD_PURPOSE = 'member-card'
/** A card's life: 24 hours, in seconds. The page asks for a fresh one whenever it opens. */
export const MEMBER_CARD_TTL_SECONDS = 24 * 60 * 60

type CardKeys = Pick<Env, 'SIGNING_SECRET' | 'SIGNING_SECRET_PREVIOUS'>

export async function issueMemberCardToken(env: CardKeys, memberId: string, now: Date): Promise<{ token: string; expiresAt: string }> {
  const token = await signToken(env.SIGNING_SECRET, MEMBER_CARD_PURPOSE, { m: memberId }, MEMBER_CARD_TTL_SECONDS, now)
  return { token, expiresAt: new Date((Math.floor(now.getTime() / 1000) + MEMBER_CARD_TTL_SECONDS) * 1000).toISOString() }
}

export type MemberCardRead = { ok: true; memberId: string } | { ok: false; reason: 'invalid' | 'expired' | 'key_missing' }

/** The member a card names, or why not. A token that is not ours, changed or made for another purpose is one 'invalid'. */
export async function readMemberCardToken(env: CardKeys, raw: string, now: Date): Promise<MemberCardRead> {
  const secrets: TokenSecrets = { current: env.SIGNING_SECRET, previous: env.SIGNING_SECRET_PREVIOUS }
  const read = await readToken(secrets, MEMBER_CARD_PURPOSE, raw, now)
  if (!read.ok) return { ok: false, reason: read.reason === 'expired' ? 'expired' : read.reason === 'key_missing' ? 'key_missing' : 'invalid' }
  const id = read.claim.m
  if (typeof id !== 'string' || id.length === 0 || Object.keys(read.claim).length !== 1) return { ok: false, reason: 'invalid' }
  return { ok: true, memberId: id }
}
