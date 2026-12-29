// @vitest-environment jsdom
//
// The guided join and renew path at /join and /renew (src/pages/JoinPathPage.tsx
// and its model, src/areas/membership/joinPath.ts), behind joinPath, which is on.
// This file holds:
//
// - the model: the tier read from the address, the tier a renewal starts on, the
//   order of the questions and the first one still to answer, the addresses the
//   path builds, and the answers kept in the tab with no password among them;
// - signed out, one question per screen from Start to Check your answers, with the
//   tier picked on the Membership page kept the whole way, errors listed and tied
//   to their fields, Back keeping what was typed, a question opened too early
//   sent back to the first one still to answer, and the Membership page's own
//   checkout started for that tier once the account is made;
// - an address that already has an account told to sign in, with the tier kept;
// - signed out on /renew, straight to Log in and back here once signed in;
// - signed in, one check page that renews on the tier held last, with the box to
//   tick for Scholastic and Senior, and the same checkout.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import type { ApiMember } from '@/lib/api'
import { MEMBERSHIP_TIER_PRICES } from '@domain/membership/tiers'
import {
  ANSWERS_KEY,
  EMPTY_ANSWERS,
  checkAbout,
  checkPassword,
  firstUnanswered,
  idEnding,
  nextStep,
  pathTo,
  previousStep,
  readAnswers,
  renewalTier,
  stepNumber,
  tierFrom,
  writeAnswers,
} from '@/areas/membership/joinPath'

const api = vi.hoisted(() => ({ createMembershipCheckout: vi.fn(), getMyChildren: vi.fn(async (): Promise<unknown[]> => []) }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { JoinPage, RenewPage } = await import('@/pages/JoinPathPage')

const P = MEMBERSHIP_TIER_PRICES
const KEY = 'lca_pending_payment_id'

function member(status: ApiMember['membership_status'], type: string | null, extra: Partial<ApiMember> = {}): ApiMember {
  return {
    id: 'fx-join-1',
    email: 'join@example.com',
    full_name: 'Riley Fixture',
    uscf_id: null,
    uscf_rating: null,
    uscf_rating_updated_at: null,
    membership_status: status,
    membership_expiry: status === 'none' ? null : '2026-11-30',
    membership_type: type,
    guardian_id: null,
    role: 'member',
    club_id: null,
    created_at: '2025-10-24 12:00:00',
    ...extra,
  }
}

/** The page the path sends a person to for Log in, showing where it would send them back. */
function LoginStandIn() {
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? ''
  return <p>Log in stand-in, back to {from}</p>
}

interface Auth {
  readonly who?: ApiMember | null
  readonly signUp?: AuthContextValue['signUp']
  readonly syncMember?: AuthContextValue['syncMember']
}

function renderAt(path: string, { who = null, signUp = vi.fn(), syncMember = vi.fn(async () => {}) }: Auth = {}) {
  const auth = {
    user: who ? { id: who.id } : null,
    member: who,
    session: null,
    role: who?.role ?? null,
    loading: false,
    memberLoading: false,
    signUp,
    syncMember,
  } as unknown as AuthContextValue
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/join" element={<JoinPage />} />
          <Route path="/renew" element={<RenewPage />} />
          <Route path="/login" element={<LoginStandIn />} />
          <Route path="/membership" element={<p>Membership page stand-in</p>} />
          <Route path="/dashboard" element={<p>My LCA stand-in</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

/** The checkout's address, made a place in this very page, so a move to it is one jsdom carries out. */
const inThisPage = (place: string) => `${window.location.href.split('#')[0]}#${place}`

const heading = () => screen.getByRole('heading', { level: 1 })
const continueButton = () => screen.getByRole('button', { name: /^Continue/ })

/** US Chess's search, answered with these players. */
function usChessAnswers(players: { uscfId: string; fullName: string; state: string | null }[], ok = true) {
  const fetchMock = vi.fn(async () => ({
    ok,
    json: async () => (ok ? { players, upstreamUnavailable: false } : { upstreamUnavailable: true }),
  }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

beforeEach(() => {
  sessionStorage.clear()
  api.createMembershipCheckout.mockReset()
  vi.stubGlobal('scrollTo', vi.fn())
  window.location.hash = ''
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the model', () => {
  it('reads a tier from the address only when it is one of the four', () => {
    expect(tierFrom('family')).toBe('family')
    expect(tierFrom('senior')).toBe('senior')
    expect(tierFrom('Family')).toBeNull()
    expect(tierFrom('gold')).toBeNull()
    expect(tierFrom(null)).toBeNull()
  })

  it('renews on the tier held last, Scholastic for a covered child, and Adult otherwise', () => {
    expect(renewalTier(null)).toBe('adult')
    expect(renewalTier(member('expired', 'family'))).toBe('family')
    expect(renewalTier(member('active', 'senior'))).toBe('senior')
    expect(renewalTier(member('none', 'senior'))).toBe('adult')
    expect(renewalTier(member('expired', 'single_event'))).toBe('adult')
    expect(renewalTier(member('active', 'family', { guardian_id: 'fx-guardian' }))).toBe('scholastic')
  })

  it('numbers the three questions and walks them in order', () => {
    expect([stepNumber('about'), stepNumber('uschess'), stepNumber('password'), stepNumber('check')]).toEqual([1, 2, 3, null])
    expect(nextStep('start')).toBe('about')
    expect(nextStep('about')).toBe('uschess')
    expect(nextStep('password')).toBe('check')
    expect(previousStep('about')).toBe('start')
    expect(previousStep('check')).toBe('password')
  })

  it('finds the first question still to answer', () => {
    expect(firstUnanswered(EMPTY_ANSWERS, false)).toBe('about')
    const about = { ...EMPTY_ANSWERS, firstName: 'Avery', lastName: 'Fixture', email: 'avery@example.com' }
    expect(firstUnanswered(about, false)).toBe('uschess')
    expect(firstUnanswered({ ...about, usChess: { kind: 'none' } }, false)).toBe('password')
    expect(firstUnanswered({ ...about, usChess: { kind: 'none' } }, true)).toBeNull()
  })

  it('says what is missing in each field', () => {
    expect(checkAbout({ firstName: ' ', lastName: '', email: 'nope' })).toEqual({
      firstName: 'Enter your first name.',
      lastName: 'Enter your last name.',
      email: 'Enter an email address like name@example.com.',
    })
    expect(checkPassword('12345')).toHaveProperty('password')
    expect(checkPassword('123456')).toEqual({})
  })

  it('builds the path\'s addresses with the tier in each', () => {
    expect(pathTo('join', 'about', 'senior')).toBe('/join?tier=senior&step=about')
    expect(pathTo('join', 'about', 'senior', 'check')).toBe('/join?tier=senior&step=about&from=check')
    expect(pathTo('renew', null, 'family')).toBe('/renew?tier=family')
    expect(pathTo('renew', null, null)).toBe('/renew')
    expect(idEnding('12345678')).toBe('5678')
  })

  it('keeps the answers in the tab, never a password, and drops anything it does not know', () => {
    const store = new Map<string, string>()
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) }
    writeAnswers(storage, { firstName: 'Avery', lastName: 'Fixture', email: 'avery@example.com', usChess: { kind: 'notMe' } })
    expect(store.get(ANSWERS_KEY)).not.toMatch(/password/i)
    expect(readAnswers(storage)).toEqual({ firstName: 'Avery', lastName: 'Fixture', email: 'avery@example.com', usChess: { kind: 'notMe' } })
    store.set(ANSWERS_KEY, JSON.stringify({ firstName: 7, password: 'secret', usChess: { kind: 'player' } }))
    expect(readAnswers(storage)).toEqual(EMPTY_ANSWERS)
    store.set(ANSWERS_KEY, '{not json')
    expect(readAnswers(storage)).toEqual(EMPTY_ANSWERS)
  })
})

describe('signed out, joining', () => {
  it('opens on the first question for the tier picked on the Membership page, with its price (membershipChooser on: the start page is gone)', () => {
    renderAt('/join?tier=senior')
    expect(heading().textContent).toBe('About you')
    expect(document.body.textContent).toContain('Senior')
    expect(document.body.textContent).toContain(`$${P.senior} a year`)
    expect(screen.queryByRole('link', { name: 'Start' })).toBeNull()
  })

  it('asks which membership when the address names none', () => {
    renderAt('/join')
    expect(heading().textContent).toBe('Which membership?')
    expect(screen.getAllByRole('radio')).toHaveLength(4)
  })

  it('walks one question per screen, keeps the tier, and starts the checkout for it', async () => {
    const fetchMock = usChessAnswers([
      { uscfId: '30000001', fullName: 'Avery Fixture', state: 'TX' },
      { uscfId: '30000002', fullName: 'Avery Fixture', state: 'LA' },
    ])
    const signUp = vi.fn(async () => ({ error: null }))
    const syncMember = vi.fn(async () => {})
    api.createMembershipCheckout.mockResolvedValue({ paymentUrl: inThisPage('pay'), paymentId: 'pay_fixture_1' })
    renderAt('/join?tier=senior&step=about', { signUp: signUp as unknown as AuthContextValue['signUp'], syncMember })

    // Step 1: About you. Errors are listed, announced and tied to their fields.
    expect(heading().textContent).toBe('About you')
    expect(screen.getByText('Step 1 of 3')).toBeTruthy()
    expect(document.body.textContent).toContain(`Senior membership, $${P.senior} a year`)
    fireEvent.click(continueButton())
    const alert = screen.getAllByRole('alert').find((a) => a.textContent?.includes('There is a problem'))!
    expect(within(alert).getByText('First name: Enter your first name.')).toBeTruthy()
    const first = screen.getByLabelText('First name')
    expect(first.getAttribute('aria-invalid')).toBe('true')
    expect(document.getElementById(first.getAttribute('aria-describedby')!.split(' ').at(-1)!)?.textContent).toBe('Enter your first name.')
    expect(document.activeElement).toBe(first)

    fireEvent.change(first, { target: { value: 'Avery' } })
    fireEvent.change(screen.getByLabelText('Last name'), { target: { value: 'Fixture' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'avery@example.com' } })
    fireEvent.click(continueButton())

    // Step 2: US Chess ID, Louisiana first.
    await waitFor(() => expect(heading().textContent).toBe('Your US Chess ID'))
    expect(fetchMock).toHaveBeenCalledWith('/api/uscf/search?lastName=Fixture&firstName=Avery', expect.anything())
    await waitFor(() => expect(screen.getAllByRole('radio')).toHaveLength(4))
    const radios = screen.getAllByRole('radio') as HTMLInputElement[]
    expect(radios[0].value).toBe('30000002')
    fireEvent.click(continueButton())
    expect(screen.getAllByRole('alert').some((a) => a.textContent?.includes('There is a problem'))).toBe(true)
    fireEvent.click(radios[0])
    fireEvent.click(continueButton())

    // Step 3: a password, shown and hidden on request.
    await waitFor(() => expect(heading().textContent).toBe('Make a password'))
    const password = screen.getByLabelText('Password') as HTMLInputElement
    expect(password.type).toBe('password')
    fireEvent.click(screen.getByRole('button', { name: /^Show\s?password$/ }))
    expect(password.type).toBe('text')
    fireEvent.change(password, { target: { value: 'chessclub' } })
    fireEvent.click(continueButton())

    // Check your answers, with the tier still Senior and its box to tick.
    await waitFor(() => expect(heading().textContent).toBe('Check your answers'))
    const rows = document.querySelector('dl')!
    expect(rows.textContent).toContain(`Senior, $${P.senior} a year`)
    expect(rows.textContent).toContain('Avery Fixture')
    expect(rows.textContent).toContain('avery@example.com')
    expect(rows.textContent).toContain('ID ending 0002')
    expect(rows.textContent).not.toContain('chessclub')
    expect(sessionStorage.getItem(ANSWERS_KEY)).not.toContain('chessclub')

    fireEvent.click(continueButton())
    expect(signUp).not.toHaveBeenCalled()
    expect(screen.getByText('Tick the box to say this membership fits you.')).toBeTruthy()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Only for ages 65 and up. That is me.' }))
    fireEvent.click(continueButton())
    // The tier's box alone is not enough: the age box is its own.
    expect(signUp).not.toHaveBeenCalled()
    expect(screen.getByText('Tick the box to say you are 13 or older.')).toBeTruthy()
    expect(screen.getByText(/A parent or guardian creates their own account and adds the child/)).toBeTruthy()
    fireEvent.click(screen.getByRole('checkbox', { name: 'I am 13 or older.' }))
    fireEvent.click(continueButton())

    await waitFor(() => expect(window.location.hash).toBe('#pay'))
    expect(signUp).toHaveBeenCalledWith('avery@example.com', 'chessclub', expect.objectContaining({ fullName: 'Avery Fixture', uscfId: '30000002' }))
    expect(syncMember).toHaveBeenCalled()
    expect(api.createMembershipCheckout).toHaveBeenCalledWith('senior', { confirmed: true })
    expect(sessionStorage.getItem(KEY)).toBe('pay_fixture_1')
    expect(sessionStorage.getItem(ANSWERS_KEY)).toBeNull()
  })

  it('keeps what was typed when Back is pressed', async () => {
    usChessAnswers([])
    renderAt('/join?tier=adult&step=about')
    fireEvent.change(screen.getByLabelText('First name'), { target: { value: 'Avery' } })
    fireEvent.change(screen.getByLabelText('Last name'), { target: { value: 'Fixture' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'avery@example.com' } })
    fireEvent.click(continueButton())
    await waitFor(() => expect(heading().textContent).toBe('Your US Chess ID'))
    await waitFor(() => expect(screen.getByLabelText('I have one, but it isn\'t listed')).toBeTruthy())
    fireEvent.click(screen.getByRole('link', { name: /Back/ }))
    await waitFor(() => expect(heading().textContent).toBe('About you'))
    expect((screen.getByLabelText('First name') as HTMLInputElement).value).toBe('Avery')
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('avery@example.com')
  })

  it('sends a question opened too early back to the first one still to answer', async () => {
    renderAt('/join?tier=family&step=password')
    await waitFor(() => expect(heading().textContent).toBe('About you'))
  })

  it('tells an address that already has an account to sign in, keeping the tier', async () => {
    sessionStorage.setItem(ANSWERS_KEY, JSON.stringify({ firstName: 'Avery', lastName: 'Fixture', email: 'avery@example.com', usChess: { kind: 'none' } }))
    usChessAnswers([])
    const signUp = vi.fn(async () => ({ error: null, alreadyRegistered: true }))
    renderAt('/join?tier=adult&step=password', { signUp: signUp as unknown as AuthContextValue['signUp'] })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'chessclub' } })
    fireEvent.click(continueButton())
    await waitFor(() => expect(heading().textContent).toBe('Check your answers'))
    fireEvent.click(screen.getByRole('checkbox', { name: 'I am 13 or older.' }))
    fireEvent.click(continueButton())
    await waitFor(() => expect(screen.getByText('avery@example.com already has an account.')).toBeTruthy())
    expect(api.createMembershipCheckout).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('link', { name: 'Sign in' }))
    expect(screen.getByText('Log in stand-in, back to /join?tier=adult')).toBeTruthy()
  })

  it('asks for the emailed link when the account needs its address confirmed', async () => {
    sessionStorage.setItem(ANSWERS_KEY, JSON.stringify({ firstName: 'Avery', lastName: 'Fixture', email: 'avery@example.com', usChess: { kind: 'none' } }))
    const signUp = vi.fn(async () => ({ error: null, needsEmailConfirmation: true }))
    renderAt('/join?tier=scholastic&step=password', { signUp: signUp as unknown as AuthContextValue['signUp'] })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'chessclub' } })
    fireEvent.click(continueButton())
    await waitFor(() => expect(heading().textContent).toBe('Check your answers'))
    for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box)
    fireEvent.click(continueButton())
    await waitFor(() => expect(heading().textContent).toBe('Check your email'))
    expect(api.createMembershipCheckout).not.toHaveBeenCalled()
    // The emailed link opens the home page, so the way to payment is this page's own Sign in.
    expect(screen.getByText(/come back to this page and press Sign in to pay/)).toBeTruthy()
  })
})

describe('a signed-in parent on the Scholastic path', () => {
  const kid = { id: 'c1', full_name: 'Child One', membership_status: 'none', membership_expiry: null, membership_type: null }

  it('can buy for a child on the account, apart from their own membership', async () => {
    api.getMyChildren.mockResolvedValue([kid])
    api.createMembershipCheckout.mockResolvedValue({ paymentUrl: inThisPage('child'), paymentId: 'pay_fixture_4' })
    renderAt('/join?tier=scholastic', { who: member('none', null) })
    fireEvent.click(await screen.findByRole('button', { name: 'Buy Scholastic membership, $5 for Child One' }))
    fireEvent.click(screen.getByRole('checkbox', { name: /That is my child\.$/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Continue to payment, $5' }))
    await waitFor(() => expect(api.createMembershipCheckout).toHaveBeenCalledWith('scholastic', { childId: 'c1', confirmed: true }))
  })

  it('says where to add a child when the account has none', async () => {
    api.getMyChildren.mockResolvedValue([])
    renderAt('/join?tier=scholastic', { who: member('none', null) })
    const link = await screen.findByRole('link', { name: 'Add your child in My LCA' })
    expect(link.getAttribute('href')).toBe('/dashboard?tab=profile#family')
  })
})

describe('renewing', () => {
  it('sends a visitor who is signed out to Log in, and back here after', () => {
    renderAt('/renew?tier=family')
    expect(screen.getByText('Log in stand-in, back to /renew?tier=family')).toBeTruthy()
  })

  it('renews a signed-in member on the tier held last, in one check page', async () => {
    api.createMembershipCheckout.mockResolvedValue({ paymentUrl: inThisPage('renewed'), paymentId: 'pay_fixture_2' })
    renderAt('/renew', { who: member('expired', 'family', { uscf_id: '12345678' }) })
    expect(heading().textContent).toBe('Renew your membership')
    const rows = document.querySelector('dl')!
    expect(rows.textContent).toContain(`Family, $${P.family} a year`)
    expect(rows.textContent).toContain('Ending 5678')
    expect(screen.queryByRole('checkbox')).toBeNull()
    fireEvent.click(continueButton())
    await waitFor(() => expect(window.location.hash).toBe('#renewed'))
    expect(api.createMembershipCheckout).toHaveBeenCalledWith('family')
    expect(sessionStorage.getItem(KEY)).toBe('pay_fixture_2')
  })

  it('keeps a tier named in the address over the one held last, and asks for the box', async () => {
    api.createMembershipCheckout.mockResolvedValue({ paymentUrl: inThisPage('renewed'), paymentId: 'pay_fixture_3' })
    renderAt('/renew?tier=senior', { who: member('active', 'adult') })
    expect(document.querySelector('dl')!.textContent).toContain(`Senior, $${P.senior} a year`)
    fireEvent.click(continueButton())
    expect(api.createMembershipCheckout).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Only for ages 65 and up. That is me.' }))
    fireEvent.click(continueButton())
    await waitFor(() => expect(api.createMembershipCheckout).toHaveBeenCalledWith('senior', { confirmed: true }))
  })

  it('says why when the payment cannot start', async () => {
    api.createMembershipCheckout.mockRejectedValue(new Error('The payment service is busy.'))
    renderAt('/renew?tier=adult', { who: member('expired', 'adult') })
    fireEvent.click(continueButton())
    await waitFor(() => expect(screen.getByText('The payment service is busy.')).toBeTruthy())
    expect(sessionStorage.getItem(KEY)).toBeNull()
  })
})
