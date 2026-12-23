// functions/utils/admin/adminHolders.ts
//
// Who holds admin (controlRoom): the people whose role opens Admin, each with whether their sign-in has the second
// sign-in step set up. For an LCA admin alone: the list names people. Read only. The roles come from the members
// table; the second step is asked of the sign-in service, one person at a time, with the site's own key, which is never
// sent to the page. An answer that cannot be read is "not known" (null), never "not set up".
import type { AdminHolderShape } from '../../../domain/contracts/controlRoom'
import type { Env } from '../../types'
import { OBSERVER_ROLES } from './observerRoles'

/** The most people listed. */
export const HOLDERS_LIMIT = 50

/** How long the sign-in service is given to answer for one person. */
export const SECOND_STEP_WAIT_MS = 4000

export const HOLDER_ROLE_WORDS: Readonly<Record<string, string>> = {
  lca_admin: 'Admin',
  lca_observer: 'Observer (looks only)',
  lca_officer: 'Officer (looks only)',
}

/** Whether a sign-in has a second step set up: true, false, or null when it could not be read. */
export type SecondStepReader = (memberId: string) => Promise<boolean | null>

/** Asks the sign-in service whether one person has a verified second step. */
export function secondStepReader(env: Pick<Env, 'SUPABASE_URL' | 'SUPABASE_SERVICE_ROLE_KEY'>): SecondStepReader {
  return async (memberId) => {
    try {
      const response = await fetch(new URL(`/auth/v1/admin/users/${encodeURIComponent(memberId)}`, env.SUPABASE_URL), {
        headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` },
        signal: AbortSignal.timeout(SECOND_STEP_WAIT_MS),
      })
      if (!response.ok) return null
      const user = (await response.json()) as { id?: unknown; factors?: unknown }
      if (user.id !== memberId) return null
      // The service leaves the list out when the person has set up no second step.
      const factors = Array.isArray(user.factors) ? user.factors : []
      return factors.some((f) => typeof f === 'object' && f !== null && (f as { status?: unknown }).status === 'verified')
    } catch {
      return null
    }
  }
}

/** The holders, admins first, then by name. */
export async function loadAdminHolders(db: D1Database, read: SecondStepReader): Promise<AdminHolderShape[]> {
  const roles = ['lca_admin', ...OBSERVER_ROLES]
  const found = await db
    .prepare(`SELECT id, full_name, role FROM members WHERE role IN (${roles.map(() => '?').join(', ')}) ORDER BY CASE role WHEN 'lca_admin' THEN 0 ELSE 1 END, full_name, id LIMIT ${HOLDERS_LIMIT}`)
    .bind(...roles)
    .all<{ id: string; full_name: string | null; role: string }>()
  return Promise.all(
    found.results.map(async (m) => ({
      id: m.id,
      name: (m.full_name ?? '').trim() || 'No name',
      role: HOLDER_ROLE_WORDS[m.role] ?? m.role,
      canChange: m.role === 'lca_admin',
      secondStep: await read(m.id),
    })),
  )
}
