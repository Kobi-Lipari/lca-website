// @vitest-environment jsdom
//
// The entry form on an event page: no section is chosen for the person, a
// refusal is said by the button and takes the focus, a missing US Chess ID
// is asked for in the form itself, and a paid entry says how to change its
// section. Every person and event is made up and no request leaves the test.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const api = vi.hoisted(() => ({
  getTournament: vi.fn(),
  getMyChildren: vi.fn(async (): Promise<unknown[]> => []),
  getTournamentReminderStatus: vi.fn(async () => ({ opted_in: false })),
  updateMe: vi.fn(),
  updateChild: vi.fn(),
  createRegistration: vi.fn(),
  createBatchRegistration: vi.fn(),
}))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { TournamentDetailPage } = await import('@/pages/TournamentDetailPage')

const section = (id: string, name: string) => ({ id, name, entryFee: 20, ratingMax: null, ratingMin: null, gradeMin: null, gradeMax: null, rulesSet: true, cap: null, fees: { early: 20, regular: 20, late: 20 } })

function event(over: Record<string, unknown> = {}) {
  return {
    id: 't1', name: 'Sample Open', location: 'Example City, LA', venue: 'Example Hall', date: '2099-12-12', end_date: null,
    entry_fee: 20, early_deadline: null, early_discount: 0, late_after: null, late_fee: 0,
    sections: [section('s1', 'Under 800'), section('s2', 'Open')], rounds: 1, max_players: null, status: 'upcoming', description: '',
    registration_deadline: null, registration_status: 'open', registration_opens_at: null, is_rated: 1, is_visible: 1,
    round_schedule: [], registration_closes_at: null, custom_details: [], time_control: null, is_state_championship: 0,
    requires_lca_membership: 0, waitlist_count: 0, ...over,
  }
}

const member = (over: Record<string, unknown> = {}) => ({
  id: 'm1', email: 'pat@example.org', full_name: 'Pat Sample', uscf_id: null, uscf_rating: null, membership_status: 'active', role: 'member', guardian_id: null, ...over,
})

function Where() {
  const location = useLocation()
  return <output data-testid="handed">{(location.state as { from?: string } | null)?.from ?? ''}</output>
}

function draw({ who = member() as ReturnType<typeof member> | null, at = '/tournaments/t1', reg = null as unknown } = {}) {
  api.getTournament.mockResolvedValue({ tournament: event(), roster: [], pairings: [], myRegistration: reg })
  const auth = { user: who ? { id: who.id } : null, member: who, loading: false, memberLoading: false, role: 'member', refreshMember: vi.fn(async () => {}) } as unknown as AuthContextValue
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[at]}>
        <Routes>
          <Route path="/tournaments/:id" element={<TournamentDetailPage />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  return auth
}

const press = () => fireEvent.click(screen.getByRole('button', { name: 'Register now' }))
const sectionBox = async () => (await screen.findByLabelText('Section')) as HTMLSelectElement

beforeEach(() => { vi.clearAllMocks(); api.getMyChildren.mockResolvedValue([]) })
afterEach(cleanup)

describe('the entry form', () => {
  it('starts at "Choose a section" and says so by the button when none is chosen', async () => {
    draw({ who: member({ uscf_id: '12345678' }) })
    const box = await sectionBox()
    expect(box.value).toBe('')
    expect(box.options[0].textContent).toBe('Choose a section')
    press()
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('Choose a section.')
    await waitFor(() => expect(document.activeElement).toBe(alert))
  })

  it('keeps the section through "Register now" for someone signed out', async () => {
    draw({ who: null })
    fireEvent.change(await sectionBox(), { target: { value: 'Open' } })
    press()
    expect(screen.getByTestId('handed').textContent).toBe('/tournaments/t1?section=Open')
  })

  it('chooses the section the address names', async () => {
    draw({ at: '/tournaments/t1?section=Open' })
    expect((await sectionBox()).value).toBe('Open')
  })

  it('says the US Chess ID requirement before the button, with a way to get one and a box for it', async () => {
    draw()
    await sectionBox()
    const need = screen.getByText('This event is US Chess rated. You need a US Chess ID to enter.')
    const button = screen.getByRole('button', { name: 'Register now' })
    expect(need.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Join US Chess' }).getAttribute('href')).toBe('https://new.uschess.org/join-us-chess')
    expect(screen.getByLabelText('US Chess ID')).toBeTruthy()
  })

  it('without an ID says so by the button and takes the focus there', async () => {
    draw()
    fireEvent.change(await sectionBox(), { target: { value: 'Open' } })
    press()
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('type all 8 digits in the box above')
    await waitFor(() => expect(document.activeElement).toBe(alert))
    expect(api.updateMe).not.toHaveBeenCalled()
  })

  it('saves a typed ID and goes on to the confirmation', async () => {
    api.updateMe.mockResolvedValue(member({ uscf_id: '12345678' }))
    const auth = draw()
    fireEvent.change(await sectionBox(), { target: { value: 'Open' } })
    fireEvent.change(screen.getByLabelText('US Chess ID'), { target: { value: '12345678' } })
    press()
    expect(await screen.findByRole('dialog')).toBeTruthy()
    expect(api.updateMe).toHaveBeenCalledWith({ uscfId: '12345678' })
    expect(auth.refreshMember).toHaveBeenCalled()
  })

  it('gives each child without an ID a box in the family list, and saves it with the entry', async () => {
    api.getMyChildren.mockResolvedValue([{ id: 'c1', full_name: 'Child One', uscf_id: null, uscf_rating: null, registration: null }])
    api.updateChild.mockResolvedValue([])
    api.createBatchRegistration.mockResolvedValue({ message: 'Entered.', paymentUrl: null })
    draw({ who: member({ uscf_id: '12345678' }) })
    fireEvent.click(await screen.findByRole('checkbox', { name: /Child One/ }))
    fireEvent.change(screen.getByLabelText('Section for Child One'), { target: { value: 'Open' } })
    const send = () => fireEvent.click(screen.getByRole('button', { name: /^Register Child One/ }))
    send()
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('US Chess ID')
    await waitFor(() => expect(document.activeElement).toBe(alert))
    expect(api.createBatchRegistration).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('US Chess ID for Child One'), { target: { value: '87654321' } })
    send()
    await waitFor(() => expect(api.createBatchRegistration).toHaveBeenCalled())
    expect(api.updateChild).toHaveBeenCalledWith('c1', { uscfId: '87654321' })
  })

  it('tells someone with a paid entry how to change section', async () => {
    draw({ who: member({ uscf_id: '12345678' }), reg: { id: 'r1', section: 'Open', payment_status: 'paid', bye_rounds: [], withdrawn_at: null, waitlisted_at: null } })
    const link = await screen.findByRole('link', { name: 'contact the organizers' })
    expect(link.getAttribute('href')).toBe('/contact')
  })
})
