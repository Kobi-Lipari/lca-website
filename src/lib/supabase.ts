import { createClient } from '@supabase/supabase-js'
import { clientCreated } from '@/lib/authClient'
import { forgetRecovery, noteRecovery } from '@/lib/recovery'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn(
    'Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY. Auth will not work until environment variables are set.',
  )
}

export const supabase = createClient(
  supabaseUrl ?? 'https://placeholder.supabase.co',
  supabaseAnonKey ?? 'placeholder-anon-key',
)

// The first listener, so a reset link is noted however early its event comes.
supabase.auth.onAuthStateChange((event, session) => {
  if (event === 'PASSWORD_RECOVERY' && session) noteRecovery(session.user.id)
  else if (event === 'SIGNED_OUT') forgetRecovery()
})

// Tells src/lib/authClient.ts, in the same turn, so a listener waiting for the
// client is registered before the library finishes starting up.
clientCreated(supabase)
