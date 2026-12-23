// The sign-in a caller's role takes: an LCA admin's role counts only with the second step (functions/utils/auth.ts
// adminStepMissing), and nobody else is asked for it. A test about something else signs each caller in as they really would be.
import { env } from 'cloudflare:test'
import type { Aal } from './harness'

export async function aalFor(memberId?: string): Promise<Aal> {
  if (!memberId) return 'aal1'
  const row = await env.DB.prepare('SELECT role FROM members WHERE id = ?').bind(memberId).first<{ role: string }>()
  return row?.role === 'lca_admin' ? 'aal2' : 'aal1'
}
