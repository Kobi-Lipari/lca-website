// src/lib/recovery.ts
//
// Remembers, for this tab, that the sign-in on it arrived through a password
// reset link, and for whom. The Reset password page asks before it offers a
// new password. Kept in sessionStorage so a reload of that page still works.

const KEY = 'lca-password-recovery'

/** How long after the link is opened the new password may still be chosen. */
export const RECOVERY_LASTS_MS = 60 * 60 * 1000

export function noteRecovery(userId: string): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ userId, at: Date.now() }))
  } catch {
    // Storage that cannot be written: the page still hears the event itself.
  }
}

export function arrivedByRecovery(userId: string): boolean {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as { userId?: unknown; at?: unknown } | null
    return !!kept && kept.userId === userId && typeof kept.at === 'number' && Date.now() - kept.at < RECOVERY_LASTS_MS
  } catch {
    return false
  }
}

export function forgetRecovery(): void {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    // Nothing to do.
  }
}
