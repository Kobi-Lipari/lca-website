// @vitest-environment jsdom
//
// The words on the sign-up, log-in and Forgot password pages that change
// only with memberImport on (decision 103), for people whose account was
// made ahead by Admin's "Add past members" and who set a first password
// through Forgot password. With the switch off each page says what it said
// before. The sign-in service and the session are stood in for; every
// address here is made up.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const flags = vi.hoisted(() => ({ memberImport: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (key === 'memberImport' ? flags.memberImport : Reflect.get(target, key)),
    }),
  }
})

const fx = vi.hoisted(() => ({
  signUp: vi.fn(),
  signIn: vi.fn(),
  syncMember: vi.fn(),
  resetPasswordForEmail: vi.fn(),
}))
vi.mock('@/lib/supabase', () => ({ supabase: { auth: { resetPasswordForEmail: fx.resetPasswordForEmail } } }))
vi.mock('@/lib/mfa', () => ({
  needsChallenge: async () => false,
  listTotpFactors: async () => [],
  verifyTotpCode: async () => {},
}))
vi.mock('@/contexts/auth-context', () => ({
  useAuth: () => ({
    user: null,
    loading: false,
    signUp: fx.signUp,
    signIn: fx.signIn,
    syncMember: fx.syncMember,
    refreshAssurance: async () => {},
  }),
}))
vi.mock('@/areas/membership/components/UscfSearchInput', () => ({ default: () => null }))

const { RegisterPage } = await import('@/pages/RegisterPage')
const { LoginPage } = await import('@/pages/LoginPage')
const { ForgotPasswordPage } = await import('@/pages/ForgotPasswordPage')

const ADDRESS = 'player-one@example.org'

beforeEach(() => {
  flags.memberImport = true
  fx.signUp.mockReset()
  fx.signIn.mockReset()
  fx.syncMember.mockReset().mockResolvedValue(undefined)
  fx.resetPasswordForEmail.mockReset()
})
afterEach(() => {
  cleanup()
})

function field(id: string, value: string) {
  fireEvent.change(document.getElementById(id) as HTMLInputElement, { target: { value } })
}

describe('RegisterPage, an address that already has an account', () => {
  async function registerAlready() {
    fx.signUp.mockResolvedValue({ error: null, needsEmailConfirmation: false, alreadyRegistered: true })
    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>,
    )
    // With nameParts on, the page asks for the name in two parts.
    field('firstName', 'Player')
    field('lastName', 'One')
    field('email', ADDRESS)
    field('password', 'a-long-made-up-password')
    field('confirmPassword', 'a-long-made-up-password')
    fireEvent.click(document.getElementById('ofAge') as HTMLInputElement)
    fireEvent.submit(document.querySelector('form') as HTMLFormElement)
    // The notice's first line: with the switch on the address's own words, said once; off, the old heading.
    const first = flags.memberImport ? 'This address already has an account.' : 'You already have an account'
    return (await screen.findByText(first)).parentElement as HTMLElement
  }

  it('with the switch on says to use Forgot password and that a link is sent', async () => {
    const notice = await registerAlready()
    // Two lines: the first says the address has an account, the second what to do.
    const lines = [...notice.querySelectorAll('p')].map((p) => p.textContent?.replace(/\s+/g, ' ').trim()).join(' ')
    expect(lines).toBe('This address already has an account. To set your password, use Forgot password. A link is sent to this address.')
  })

  it('with the switch on links to Forgot password and to Log in', async () => {
    const notice = await registerAlready()
    const forgot = within(notice).getByRole('link', { name: 'Forgot password' })
    expect(forgot.getAttribute('href')).toBe('/forgot-password')
    const login = within(notice).getByRole('link', { name: 'Log in' })
    expect(login.getAttribute('href')).toBe('/login')
    expect(within(notice).queryByRole('link', { name: 'Reset password' })).toBeNull()
  })

  it('with the switch on says it has an account once, not twice', async () => {
    const notice = await registerAlready()
    expect(notice.textContent?.match(/already ha(s|ve) an account/g)).toHaveLength(1)
    expect(notice.textContent).not.toContain('You already have an account')
  })

  it('with the switch on gives both buttons a 44 pixel target', async () => {
    const notice = await registerAlready()
    for (const name of ['Forgot password', 'Log in']) expect(within(notice).getByRole('link', { name }).className).toContain('h-11')
  })

  it('with the switch on does not echo the address back', async () => {
    const notice = await registerAlready()
    expect(notice.textContent).not.toContain(ADDRESS)
    expect(notice.textContent).not.toContain('Log in with your existing password')
  })

  it('with the switch off keeps the old words and buttons', async () => {
    flags.memberImport = false
    const notice = await registerAlready()
    expect(notice.textContent).toContain('Log in with your existing password')
    expect(notice.textContent).toContain(ADDRESS)
    expect(notice.textContent).not.toContain('To set your password, use Forgot password')
    expect(within(notice).getByRole('link', { name: 'Log in' }).getAttribute('href')).toBe('/login')
    expect(within(notice).getByRole('link', { name: 'Reset password' }).getAttribute('href')).toBe('/forgot-password')
  })
})

describe('LoginPage, a refused sign-in', () => {
  async function refuse() {
    fx.signIn.mockResolvedValue({ error: 'Invalid login credentials' })
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    )
    field('email', ADDRESS)
    field('password', 'not-the-password')
    fireEvent.submit(document.querySelector('form') as HTMLFormElement)
    await screen.findByText('Invalid login credentials')
  }

  it('with the switch on says "No password yet? Use Forgot password to set one."', async () => {
    await refuse()
    expect(screen.getByText('No password yet? Use Forgot password to set one.')).toBeTruthy()
  })

  it('with the switch on puts the refusal and the line in one alert, read out together', async () => {
    await refuse()
    const alerts = screen.getAllByRole('alert')
    expect(alerts).toHaveLength(1)
    expect(alerts[0].textContent).toBe('Invalid login credentialsNo password yet? Use Forgot password to set one.')
  })

  it('with the switch off does not', async () => {
    flags.memberImport = false
    await refuse()
    expect(screen.queryByText(/No password yet/)).toBeNull()
  })

  it('says nothing of it before a sign-in is refused', () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    )
    expect(screen.queryByText(/No password yet/)).toBeNull()
  })

  it('takes the line away when the next try starts', async () => {
    await refuse()
    let finish!: (value: { error: string | null }) => void
    fx.signIn.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve }))
    fireEvent.submit(document.querySelector('form') as HTMLFormElement)
    await waitFor(() => expect(screen.queryByText(/No password yet/)).toBeNull())
    finish({ error: 'Invalid login credentials' })
    await screen.findByText('No password yet? Use Forgot password to set one.')
  })
})

describe('ForgotPasswordPage, a refused reset email', () => {
  async function ask(error: Record<string, unknown>) {
    fx.resetPasswordForEmail.mockResolvedValue({ error })
    render(
      <MemoryRouter>
        <ForgotPasswordPage />
      </MemoryRouter>,
    )
    field('email', ADDRESS)
    fireEvent.submit(document.querySelector('form') as HTMLFormElement)
    await waitFor(() => expect(fx.resetPasswordForEmail).toHaveBeenCalled())
  }

  it('with the switch on says a 429 in plain words', async () => {
    await ask({ status: 429, message: 'email rate limit exceeded' })
    await waitFor(() => expect(screen.getByText('Too many requests just now. Try again later.')).toBeTruthy())
    expect(screen.queryByText('email rate limit exceeded')).toBeNull()
  })

  it('with the switch on says a rate-limit code in plain words too', async () => {
    await ask({ code: 'over_email_send_rate_limit', message: 'raw words' })
    await waitFor(() => expect(screen.getByText('Too many requests just now. Try again later.')).toBeTruthy())
  })

  it('with the switch off shows the service\'s own message', async () => {
    flags.memberImport = false
    await ask({ status: 429, message: 'email rate limit exceeded' })
    await waitFor(() => expect(screen.getByText('email rate limit exceeded')).toBeTruthy())
    expect(screen.queryByText('Too many requests just now. Try again later.')).toBeNull()
  })

  it('with the switch on names no time, since the same refusal comes for a short wait as for the hourly cap', async () => {
    await ask({ status: 429, message: 'email rate limit exceeded' })
    await waitFor(() => expect(screen.getByText('Too many requests just now. Try again later.')).toBeTruthy())
    expect(document.body.textContent).not.toMatch(/hour|minute/)
  })

  it('with the switch on shows the service\'s own message for any other refusal', async () => {
    await ask({ status: 500, message: 'Something broke' })
    await waitFor(() => expect(screen.getByText('Something broke')).toBeTruthy())
    expect(screen.queryByText('Too many requests just now. Try again later.')).toBeNull()
  })
})

describe('ForgotPasswordPage, its own words', () => {
  function draw() {
    render(
      <MemoryRouter>
        <ForgotPasswordPage />
      </MemoryRouter>,
    )
  }

  it('with the switch on never says "we", and says a link to set or reset the password is sent', () => {
    draw()
    expect(document.body.textContent).not.toMatch(/\bwe\b|we'll/i)
    expect(document.body.textContent).toContain('Enter your email. A link to set or reset your password is sent to it.')
    expect(document.body.textContent).toContain('A reset link is sent to your email address.')
  })

  it('with the switch off says what it said before', () => {
    flags.memberImport = false
    draw()
    expect(document.body.textContent).toContain("Enter your email and we'll send you a link to reset your password.")
    expect(document.body.textContent).toContain("We'll send a reset link to your email address.")
  })
})
