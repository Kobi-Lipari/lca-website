// domain/teams/entries.ts
//
// Team and coach entries (Phase 5): a coach enters a team, each player's
// parent confirms by a signed link, and a player whose parent has not
// confirmed is not registered. Pure: no database, no clock of its own, no mail.
// The signed link is an HMAC over the entry, the player, the parent's address
// and an expiry, made with a secret the caller holds.

export type PaymentMode = 'parents' | 'school_invoice'

export type PlayerConfirmation = 'waiting' | 'confirmed' | 'declined'

export interface TeamPlayer {
  playerId: string
  section: string
  confirmation: PlayerConfirmation
}

export interface TeamRegistrationPlan {
  /** Players whose parent confirmed: these, and only these, are registered. */
  register: TeamPlayer[]
  /** Players still waiting on a parent. */
  waiting: TeamPlayer[]
  declined: TeamPlayer[]
  /** Who owes the entry fee for each registered player. */
  payer: 'parent' | 'school'
  /** True when every player has an answer. */
  settled: boolean
}

export function planTeamRegistration(players: readonly TeamPlayer[], mode: PaymentMode): TeamRegistrationPlan {
  const register = players.filter((p) => p.confirmation === 'confirmed')
  const waiting = players.filter((p) => p.confirmation === 'waiting')
  const declined = players.filter((p) => p.confirmation === 'declined')
  return { register, waiting, declined, payer: mode === 'school_invoice' ? 'school' : 'parent', settled: waiting.length === 0 }
}

/** The words a coach reads for one player's state. */
export function confirmationWords(c: PlayerConfirmation): string {
  if (c === 'confirmed') return 'Parent confirmed'
  if (c === 'declined') return 'Parent declined'
  return 'Waiting for a parent'
}

export interface ConfirmClaims {
  teamEntryId: number
  playerId: string
  /** Seconds since the epoch. */
  exp: number
}

const encoder = new TextEncoder()

function b64url(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  let bin = ''
  for (const b of arr) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromB64url(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) return null
  const pad = text.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(text.length / 4) * 4, '=')
  try {
    const bin = atob(pad)
    return Uint8Array.from(bin, (c) => c.charCodeAt(0))
  } catch { return null }
}

async function hmac(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
}

/** A link token: base64url(claims JSON) + '.' + base64url(HMAC-SHA-256). */
export async function signConfirmToken(claims: ConfirmClaims, secret: string): Promise<string> {
  const body = b64url(encoder.encode(JSON.stringify({ t: claims.teamEntryId, p: claims.playerId, e: claims.exp })))
  const sig = await crypto.subtle.sign('HMAC', await hmac(secret), encoder.encode(body))
  return `${body}.${b64url(sig)}`
}

export type TokenCheck = { ok: true; claims: ConfirmClaims } | { ok: false; reason: 'malformed' | 'signature' | 'expired' }

export async function verifyConfirmToken(token: string, secret: string, nowSeconds: number): Promise<TokenCheck> {
  const parts = token.split('.')
  if (parts.length !== 2 || !parts[0] || !parts[1]) return { ok: false, reason: 'malformed' }
  const sig = fromB64url(parts[1])
  if (!sig) return { ok: false, reason: 'malformed' }
  const good = await crypto.subtle.verify('HMAC', await hmac(secret), sig as BufferSource, encoder.encode(parts[0]))
  if (!good) return { ok: false, reason: 'signature' }
  const raw = fromB64url(parts[0])
  if (!raw) return { ok: false, reason: 'malformed' }
  let parsed: unknown
  try { parsed = JSON.parse(new TextDecoder().decode(raw)) } catch { return { ok: false, reason: 'malformed' } }
  const o = parsed as { t?: unknown; p?: unknown; e?: unknown }
  if (!Number.isInteger(o.t) || typeof o.p !== 'string' || !Number.isFinite(o.e)) return { ok: false, reason: 'malformed' }
  if ((o.e as number) <= nowSeconds) return { ok: false, reason: 'expired' }
  return { ok: true, claims: { teamEntryId: o.t as number, playerId: o.p, exp: o.e as number } }
}

/** Seven days from now, the life of a parent's link. */
export const CONFIRM_LINK_SECONDS = 7 * 24 * 60 * 60
