// src/contexts/offlineIdentity.ts
//
// Who is signed in, when the sign-in service cannot be reached. The sign-in
// library keeps its session in this browser, but an access token lasts about an
// hour, and with no signal it cannot be renewed: the library then answers "no
// session" to the page that reloads, though the session is still stored and
// renews when the signal returns. The console would send a director away to
// the sign-in page, out of their own results. With consoleOutbox on, the page
// keeps the signed-in person's profile as it last loaded, and when the library
// answers no session while its stored session is there for the same person, the
// page runs as that person (offline) until the library renews the session.
// Nothing here can sign anyone in: with no session the server still answers
// 401 and the outbox waits ("Sign in again to upload"). The profile is kept
// under one key, replaced each time a profile loads, dropped after 36 hours and
// removed at sign-out. The outbox is never touched by any of this.
import type { User } from '@supabase/supabase-js'
import type { ApiDirectedTournament, ApiMember } from '@/areas/membership/api'
import type { ApiManagedClub, ApiMySeat } from '@/areas/governance/api'

export const OFFLINE_IDENTITY_KEY = 'lca.auth.offlineIdentity'

/** A kept profile older than this is never restored: a role changed since could be one the person no longer holds. */
export const OFFLINE_IDENTITY_MAX_AGE_MS = 36 * 60 * 60 * 1000

export interface OfflineProfile {
  member: ApiMember
  seats: ApiMySeat[]
  managedClubs: ApiManagedClub[]
  directedTournaments: ApiDirectedTournament[]
}

interface Kept { userId: string; savedAt: string; profile: OfflineProfile }

type Reader = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>

const local = (): Reader | null => {
  try { return typeof window === 'undefined' ? null : window.localStorage } catch { return null }
}

export function keepOfflineIdentity(userId: string, profile: OfflineProfile, storage: Reader | null = local(), now = new Date()): void {
  try { storage?.setItem(OFFLINE_IDENTITY_KEY, JSON.stringify({ userId, savedAt: now.toISOString(), profile } satisfies Kept)) } catch { /* full or refused */ }
}

export function forgetOfflineIdentity(storage: Reader | null = local()): void {
  try { storage?.removeItem(OFFLINE_IDENTITY_KEY) } catch { /* refused */ }
}

/** The user the sign-in library still has stored (its own key, `sb-<project>-auth-token`), or null. */
export function storedSessionUser(storage: Reader | null = local()): User | null {
  try {
    if (!storage) return null
    for (let i = 0; i < storage.length; i += 1) {
      const k = storage.key(i)
      if (!k || !/^sb-.+-auth-token$/.test(k)) continue
      const v = JSON.parse(storage.getItem(k) ?? 'null') as { user?: User; refresh_token?: string } | null
      if (v?.user?.id && v.refresh_token) return v.user
    }
  } catch { /* unreadable */ }
  return null
}

/** The person and profile to run as while offline, only for the person whose session is still stored. */
export function restoreOfflineIdentity(storage: Reader | null = local(), now = new Date()): { user: User; profile: OfflineProfile; savedAt: string } | null {
  try {
    const stored = storedSessionUser(storage)
    if (!stored || !storage) return null
    const kept = JSON.parse(storage.getItem(OFFLINE_IDENTITY_KEY) ?? 'null') as Kept | null
    if (!kept || kept.userId !== stored.id || !kept.profile?.member) return null
    const age = now.getTime() - Date.parse(kept.savedAt)
    if (!Number.isFinite(age) || age > OFFLINE_IDENTITY_MAX_AGE_MS || age < -OFFLINE_IDENTITY_MAX_AGE_MS) {
      forgetOfflineIdentity(storage)
      return null
    }
    return { user: stored, profile: kept.profile, savedAt: kept.savedAt }
  } catch {
    return null
  }
}

/** Removes the sign-in library's own stored session (every `sb-<project>-auth-token` key and its companions) from this browser. */
export function removeStoredSessions(storage: Reader | null = local()): void {
  try {
    if (!storage) return
    const keys: string[] = []
    for (let i = 0; i < storage.length; i += 1) {
      const k = storage.key(i)
      if (k && /^sb-.+-auth-token(-user|-code-verifier)?$/.test(k)) keys.push(k)
    }
    for (const k of keys) storage.removeItem(k)
  } catch { /* refused */ }
}
