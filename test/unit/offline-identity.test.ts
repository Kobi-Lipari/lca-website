// Who the page runs as when the sign-in library has no session to give (src/contexts/offlineIdentity.ts): only the
// person whose session the library still holds in this browser, from the profile that person last loaded; nobody else,
// and never after sign-out.
import { describe, expect, it } from 'vitest'
import { forgetOfflineIdentity, keepOfflineIdentity, OFFLINE_IDENTITY_KEY, OFFLINE_IDENTITY_MAX_AGE_MS, removeStoredSessions, restoreOfflineIdentity, storedSessionUser, type OfflineProfile } from '@/contexts/offlineIdentity'

function storage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k),
    key: (i: number) => [...data.keys()][i] ?? null, get length() { return data.size }, data,
  }
}
const profile = { member: { id: 'm1', full_name: 'Dana' }, seats: [], managedClubs: [], directedTournaments: [{ id: 'e1' }] } as unknown as OfflineProfile
const session = (id: string, refresh = 'r') => JSON.stringify({ user: { id }, refresh_token: refresh, access_token: 'expired' })

describe('the stored session', () => {
  it('is found under the sign-in library\'s own key, and only with a refresh token', () => {
    expect(storedSessionUser(storage({ 'sb-abc-auth-token': session('u1') }))?.id).toBe('u1')
    expect(storedSessionUser(storage({ 'sb-abc-auth-token': session('u1', '') }))).toBeNull()
    expect(storedSessionUser(storage({ other: session('u1') }))).toBeNull()
    expect(storedSessionUser(storage({ 'sb-abc-auth-token': 'not json' }))).toBeNull()
    expect(storedSessionUser(null)).toBeNull()
  })
})

describe('running as the person offline', () => {
  it('restores the profile for the person whose session is stored', () => {
    const s = storage({ 'sb-abc-auth-token': session('u1') })
    const saved = new Date()
    keepOfflineIdentity('u1', profile, s, saved)
    const got = restoreOfflineIdentity(s)
    expect(got?.user.id).toBe('u1')
    expect(got?.profile.member).toMatchObject({ full_name: 'Dana' })
    expect(got?.savedAt).toBe(saved.toISOString())
  })
  it('never restores another person\'s profile, or one with no stored session', () => {
    const s = storage({ 'sb-abc-auth-token': session('u2') })
    keepOfflineIdentity('u1', profile, s)
    expect(restoreOfflineIdentity(s)).toBeNull()
    const none = storage()
    keepOfflineIdentity('u1', profile, none)
    expect(restoreOfflineIdentity(none)).toBeNull()
  })
  it('is gone after sign-out, and a refused write is not an error', () => {
    const s = storage({ 'sb-abc-auth-token': session('u1') })
    keepOfflineIdentity('u1', profile, s)
    forgetOfflineIdentity(s)
    expect(s.data.has(OFFLINE_IDENTITY_KEY)).toBe(false)
    expect(restoreOfflineIdentity(s)).toBeNull()
    const refusing = { ...storage(), setItem: () => { throw new Error('full') } }
    expect(() => keepOfflineIdentity('u1', profile, refusing)).not.toThrow()
  })
})

describe('how old a kept profile may be', () => {
  it('is restored within 36 hours and never after, and a profile too old is dropped', () => {
    const s = storage({ 'sb-abc-auth-token': session('u1') })
    const t0 = new Date('2026-10-24T12:00:00Z')
    keepOfflineIdentity('u1', profile, s, t0)
    expect(restoreOfflineIdentity(s, new Date(t0.getTime() + OFFLINE_IDENTITY_MAX_AGE_MS - 1000))).not.toBeNull()
    expect(restoreOfflineIdentity(s, new Date(t0.getTime() + OFFLINE_IDENTITY_MAX_AGE_MS + 1000))).toBeNull()
    expect(s.data.has(OFFLINE_IDENTITY_KEY)).toBe(false)
  })
  it('is replaced, with a new time, when a renewed profile arrives', () => {
    const s = storage({ 'sb-abc-auth-token': session('u1') })
    keepOfflineIdentity('u1', profile, s, new Date('2026-10-24T00:00:00Z'))
    keepOfflineIdentity('u1', profile, s, new Date('2026-10-25T08:00:00Z'))
    expect(restoreOfflineIdentity(s, new Date('2026-10-26T00:00:00Z'))?.savedAt).toBe('2026-10-25T08:00:00.000Z')
  })
})

describe('removing the library\'s stored session', () => {
  it('removes every sb-*-auth-token key and its companions, and nothing else', () => {
    const s = storage({ 'sb-abc-auth-token': 'x', 'sb-abc-auth-token-user': 'x', 'sb-abc-auth-token-code-verifier': 'x', 'outbox:u1:e1:result:g1': 'x', 'lca.other': 'x' })
    removeStoredSessions(s)
    expect([...s.data.keys()].sort()).toEqual(['lca.other', 'outbox:u1:e1:result:g1'])
  })
})
