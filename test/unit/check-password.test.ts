// Checking a password leaves the page's own sign-in as it is: the check runs on a client of its own that keeps nothing.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const fx = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
  createClient: vi.fn(),
  pageSignIn: vi.fn(),
}))
vi.mock('@supabase/supabase-js', () => ({ createClient: fx.createClient }))
vi.mock('@/lib/supabase', () => ({ supabase: { auth: { signInWithPassword: fx.pageSignIn } } }))

const { passwordIsRight } = await import('@/lib/checkPassword')

beforeEach(() => {
  fx.signInWithPassword.mockReset().mockResolvedValue({ error: null })
  fx.signOut.mockReset().mockResolvedValue({ error: null })
  fx.pageSignIn.mockReset()
  fx.createClient.mockReset().mockImplementation(() => ({ auth: { signInWithPassword: fx.signInWithPassword, signOut: fx.signOut } }))
})

describe('checking the current password', () => {
  it('uses a client that keeps no session, and closes what it opened', async () => {
    expect(await passwordIsRight('ava@example.org', 'made-up-password')).toBe(true)
    expect(fx.createClient.mock.calls[0][2].auth).toMatchObject({ persistSession: false, autoRefreshToken: false, detectSessionInUrl: false })
    expect(fx.signInWithPassword).toHaveBeenCalledWith({ email: 'ava@example.org', password: 'made-up-password' })
    expect(fx.signOut).toHaveBeenCalledWith({ scope: 'local' })
    expect(fx.pageSignIn).not.toHaveBeenCalled()
  })

  it('says no for a wrong password', async () => {
    fx.signInWithPassword.mockResolvedValue({ error: { message: 'Invalid login credentials' } })
    expect(await passwordIsRight('ava@example.org', 'not-it')).toBe(false)
    expect(fx.signOut).not.toHaveBeenCalled()
  })
})
