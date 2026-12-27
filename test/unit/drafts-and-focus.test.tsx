// @vitest-environment jsdom
//
// Half-written words are still there after the person leaves and comes back
// (a contact message, a help ticket, a profile edit), the focus goes to the
// first field after Edit and Change password, "Change email" asks for the new
// address and password alone, and Email settings leads to the email choices.
// Every person is made up and no request leaves the test.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

vi.mock('@/lib/supabase', () => ({ supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'sample-token' } } }) } } }))

const { ContactPage } = await import('@/pages/ContactPage')
const { SupportPage } = await import('@/pages/SupportPage')
const { DashboardPage } = await import('@/pages/DashboardPage')

const person = {
  id: 'm-ava', email: 'ava@example.org', full_name: 'Ava Sample', uscf_id: null, uscf_rating: null, uscf_rating_updated_at: null,
  membership_status: 'active', membership_expiry: '2027-06-30', membership_type: 'adult', guardian_id: null, uscf_expiration: null,
  club_id: null, created_at: '2025-01-04 18:00:00', role: 'member', first_name: 'Ava', last_name: 'Sample', name_check: 'confirmed',
}

beforeEach(() => {
  sessionStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const path = url.split('?')[0]
    const answer = url === '/api/me?emailChoices=1' ? { token: 'made-up-token' } : path === '/api/me' ? { member: person, registrations: [], directedTournaments: [], children: [] }
      : path === '/api/support' ? { tickets: [] }
        : path === '/api/me/children' ? { children: [] }
            : path === '/api/board-seats' || path === '/api/governance/seats' ? { seats: [] }
              : null
    return answer ? new Response(JSON.stringify(answer), { status: 200 }) : new Response(JSON.stringify({ error: 'Not found' }), { status: 404 })
  }))
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

function Where() {
  return <output data-testid="where">{useLocation().pathname}</output>
}

function draw(at: string, page: React.ReactNode, signedIn = true) {
  const value = {
    user: signedIn ? { id: person.id, email: person.email } : null, member: signedIn ? person : null, session: null, role: 'member', loading: false, memberLoading: false,
    seats: [], managedClubs: [], isBoardMember: false, impersonating: null, directedTournaments: [], directedTournamentIds: [],
  } as unknown as AuthContextValue
  return render(
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={[at]}>
        <Where />
        <Routes>
          <Route path="/email/preferences/:token" element={<p>Email choices stand-in</p>} />
          <Route path="*" element={page} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const value = (label: string | RegExp) => (screen.getByLabelText(label) as HTMLInputElement).value

describe('half-written words', () => {
  it('a contact message is still there on coming back', () => {
    const first = draw('/contact', <ContactPage />, false)
    type('Subject', 'A question')
    type('Message', 'Half a message')
    first.unmount()
    draw('/contact', <ContactPage />, false)
    expect(value('Subject')).toBe('A question')
    expect(value('Message')).toBe('Half a message')
  })

  it('a help ticket is still there on coming back, with its form open', async () => {
    const first = draw('/support?new=1', <SupportPage />)
    type('Subject', 'Cannot pay')
    type('Describe your issue', 'Half a ticket')
    first.unmount()
    draw('/support', <SupportPage />)
    expect(value('Describe your issue')).toBe('Half a ticket')
    expect(value('Subject')).toBe('Cannot pay')
  })

  it('a profile edit is still there on coming back, until it is cancelled', async () => {
    const first = draw('/dashboard?tab=profile', <DashboardPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }))
    type('First name', 'Avery')
    first.unmount()
    const second = draw('/dashboard?tab=profile', <DashboardPage />)
    expect(((await screen.findByLabelText('First name')) as HTMLInputElement).value).toBe('Avery')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    second.unmount()
    draw('/dashboard?tab=profile', <DashboardPage />)
    await screen.findByRole('button', { name: 'Edit' })
    expect(screen.queryByLabelText('First name')).toBeNull()
  })
})

describe('the profile and security cards', () => {
  it('Edit puts the focus on the first field', async () => {
    draw('/dashboard?tab=profile', <DashboardPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('First name')))
  })

  it('Change password puts the focus on the current password, and a refusal takes it', async () => {
    draw('/dashboard?tab=security', <DashboardPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Change password' }))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Current Password')))
    type('Current Password', 'made-up-one')
    type('New Password', 'made-up-two')
    type('Confirm New Password', 'made-up-three')
    fireEvent.submit(screen.getByLabelText('Current Password').closest('form')!)
    const alert = await screen.findByRole('alert')
    await waitFor(() => expect(document.activeElement).toBe(alert))
  })

  it('Change email asks for the new address and the password alone', async () => {
    draw('/dashboard?tab=profile', <DashboardPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Change email' }))
    const box = screen.getByLabelText('New email')
    expect(screen.getByLabelText('Confirm your password to change your email')).toBeTruthy()
    expect(screen.queryByLabelText('First name')).toBeNull()
    expect(box.closest('form')!.querySelectorAll('input')).toHaveLength(2)
  })

  it('Email settings leads to the email choices', async () => {
    draw('/dashboard?tab=profile', <DashboardPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Email settings' }))
    expect(await screen.findByText('Email choices stand-in')).toBeTruthy()
    expect(screen.getByTestId('where').textContent).toBe('/email/preferences/made-up-token')
  })
})
