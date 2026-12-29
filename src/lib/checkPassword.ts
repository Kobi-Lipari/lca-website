// src/lib/checkPassword.ts
//
// Asks the sign-in service whether a password is the account's own, without
// touching the session the page is using. The check runs on a throwaway client
// that keeps nothing, so the signed-in session stays as it is, second sign-in
// step included. The session the check itself opens is closed at once.
import { createClient } from '@supabase/supabase-js'

export async function passwordIsRight(email: string, password: string): Promise<boolean> {
  const client = createClient(
    import.meta.env.VITE_SUPABASE_URL ?? 'https://placeholder.supabase.co',
    import.meta.env.VITE_SUPABASE_ANON_KEY ?? 'placeholder-anon-key',
    { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'lca-password-check' } },
  )
  const { error } = await client.auth.signInWithPassword({ email, password })
  if (error) return false
  // Best effort: a failed close leaves a session nothing holds, which runs out by itself.
  await client.auth.signOut({ scope: 'local' }).catch(() => undefined)
  return true
}
