// @vitest-environment jsdom
//
// The sign-in library's reset link event is noted as the client is built, so the Reset password page finds it
// however late the page is drawn.
import { describe, expect, it, vi } from 'vitest'

const fx = vi.hoisted(() => ({ listeners: [] as Array<(event: string, session: { user: { id: string } } | null) => void> }))
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ auth: { onAuthStateChange: (f: (typeof fx.listeners)[number]) => { fx.listeners.push(f) } } }),
}))

await import('@/lib/supabase')
const { arrivedByRecovery, RECOVERY_LASTS_MS } = await import('@/lib/recovery')
const raise = (event: string, id: string | null) => fx.listeners.forEach((f) => f(event, id ? { user: { id } } : null))

describe('a password reset link', () => {
  it('is noted for its own account, lasts an hour, and goes at sign out', () => {
    raise('SIGNED_IN', 'fx-m-one')
    expect(arrivedByRecovery('fx-m-one')).toBe(false)
    raise('PASSWORD_RECOVERY', 'fx-m-one')
    expect(arrivedByRecovery('fx-m-one')).toBe(true)
    expect(arrivedByRecovery('fx-m-two')).toBe(false)
    vi.useFakeTimers({ now: Date.now() + RECOVERY_LASTS_MS + 1 })
    expect(arrivedByRecovery('fx-m-one')).toBe(false)
    vi.useRealTimers()
    raise('SIGNED_OUT', null)
    expect(arrivedByRecovery('fx-m-one')).toBe(false)
  })
})
