// src/components/auth/profileStep.ts
//
// The one check ProtectedRoute and RoleProtectedRoute share for "Finish your
// profile" (decision 103): whether a signed-in person must give their name
// before any protected page, wait for their record first, or go on. Narrow
// on purpose, since it stands in front of every protected page: memberImport
// on, a member in hand who still carries the placeholder name, role member,
// no guardian, and nobody impersonating. With the switch off the answer is
// always 'go on', so the routes are as before.
import { needsProfile } from '@domain/members/pastMember'
import { FEATURES } from '@/lib/features'

/** The address of the step. */
export const FINISH_PROFILE_PATH = '/finish-profile'

/**
 * The key src/contexts/AuthContext.tsx writes an impersonation's target under, before the session changes hands. Read
 * here so that the draws between the new session and `impersonating` being set, in which the member in hand is
 * already the target, never send the admin to the step.
 */
const IMPERSONATION_TARGET_KEY = 'lca_impersonation_target'

/** True while an impersonation is starting or under way, as the stash says. */
function impersonationStash(): boolean {
  try {
    return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(IMPERSONATION_TARGET_KEY) !== null
  } catch {
    return false
  }
}

/** What a route does: wait for the record, send the person to the step, or draw the page. */
export type ProfileStep = 'wait' | 'finish' | 'go-on'

export function profileStep(state: {
  member: { full_name: string; role: string; guardian_id?: string | null } | null
  memberLoading: boolean
  impersonating: unknown
}): ProfileStep {
  if (!FEATURES.memberImport) return 'go-on'
  if (state.impersonating || impersonationStash()) return 'go-on'
  // The record is still on its way: decide only once it is here, so nobody is sent away on a guess. A record already
  // in hand while it is read again is decided on as it stands.
  if (!state.member) return state.memberLoading ? 'wait' : 'go-on'
  if (state.member.role !== 'member' || state.member.guardian_id) return 'go-on'
  return needsProfile(state.member) ? 'finish' : 'go-on'
}

/**
 * The page to return to after the step: `from` when it is a path on this site, never the step itself, and the
 * dashboard otherwise.
 */
export function returnPath(from: unknown): string {
  if (typeof from !== 'string') return '/dashboard'
  if (!from.startsWith('/') || from.startsWith('//') || from.startsWith('/\\')) return '/dashboard'
  if (from === FINISH_PROFILE_PATH || from.startsWith(`${FINISH_PROFILE_PATH}?`) || from.startsWith(`${FINISH_PROFILE_PATH}/`)) return '/dashboard'
  return from
}

/** Where someone who had to confirm their address was going, kept in this browser until they sign in. */
const PLACE_KEY = 'lca_after_confirm'
/** How long a kept place is used for. */
const PLACE_MS = 7 * 24 * 60 * 60 * 1000

/** Keeps the page a new account was on its way to, under its email address. */
export function keepPlace(path: string, email: string): void {
  try {
    localStorage.setItem(PLACE_KEY, JSON.stringify({ path, email: email.trim().toLowerCase(), at: Date.now() }))
  } catch {
    // Refused storage: only the way back is lost.
  }
}

/** The kept page for this email address, or null when there is none or it is old. */
export function keptPlace(email: string | null | undefined): string | null {
  try {
    const kept = JSON.parse(localStorage.getItem(PLACE_KEY) ?? 'null') as { path?: unknown; email?: unknown; at?: unknown } | null
    if (!kept || !email || kept.email !== email.trim().toLowerCase()) return null
    if (typeof kept.at !== 'number' || Date.now() - kept.at > PLACE_MS) return null
    const path = returnPath(kept.path)
    return path === '/dashboard' ? null : path
  } catch {
    return null
  }
}

/** The membership picked before the confirmation, when the kept page is the join page. */
export function keptTier(email: string | null | undefined): string | null {
  const path = keptPlace(email)
  return path?.startsWith('/join?') ? new URLSearchParams(path.slice(path.indexOf('?'))).get('tier') : null
}

export function forgetPlace(): void {
  try {
    localStorage.removeItem(PLACE_KEY)
  } catch {
    // Nothing kept, nothing to forget.
  }
}
