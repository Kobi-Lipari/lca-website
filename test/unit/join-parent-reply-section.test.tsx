// @vitest-environment jsdom
//
// The first question of the join path says whose name it asks and that a
// student under 13 needs a parent to join first, a ticket reply half written
// is kept, and a parent is told how to change the section of a child's paid
// entry. Every person and event is made up and no request leaves the test.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import type { ApiTournamentDetail } from '@/lib/api'

const api = vi.hoisted(() => ({
  getMyTickets: vi.fn(async () => ({ tickets: [] })),
  getTicket: vi.fn(async () => ({ ticket: { id: 'tk1', subject: 'Cannot pay', status: 'answered' }, messages: [] })),
  getMyChildren: vi.fn(async (): Promise<unknown[]> => []),
}))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { JoinPage } = await import('@/pages/JoinPathPage')
const { SupportPage } = await import('@/pages/SupportPage')
const { FamilyRegistrationPanel } = await import('@/areas/households/components/FamilyRegistrationPanel')

const signedIn = { user: { id: 'm1' }, member: null, loading: false, memberLoading: false } as unknown as AuthContextValue
const signedOut = { user: null, member: null, loading: false, memberLoading: false } as unknown as AuthContextValue

function draw(at: string, page: React.ReactNode, auth: AuthContextValue) {
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[at]}>
        <Routes><Route path="*" element={page} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

beforeEach(() => sessionStorage.clear())
afterEach(cleanup)

describe('joining as a parent', () => {
  it('says on the first question whose name is asked, and that a student under 13 needs a parent first', () => {
    draw('/join?tier=scholastic&step=about', <JoinPage />, signedOut)
    expect(screen.getByText('Enter the name of the person joining, the one who will log in.')).toBeTruthy()
    expect(screen.getByText('A student under 13 needs a parent or guardian to join first, in their own name, and then add the student.')).toBeTruthy()
  })
})

describe('a ticket reply half written', () => {
  it('is still there on coming back to the ticket', async () => {
    const first = draw('/support?ticket=tk1', <SupportPage />, signedIn)
    fireEvent.change(await screen.findByLabelText('Add a reply'), { target: { value: 'Half a reply' } })
    first.unmount()
    draw('/support?ticket=tk1', <SupportPage />, signedIn)
    expect(((await screen.findByLabelText('Add a reply')) as HTMLTextAreaElement).value).toBe('Half a reply')
  })
})

describe('a child with a paid entry', () => {
  it('says how to change its section', async () => {
    api.getMyChildren.mockResolvedValue([{ id: 'c1', full_name: 'Child One', uscf_id: '12345678', uscf_rating: null, registration: { id: 'r1', section: 'Open', payment_status: 'paid', withdrawn_at: null, waitlisted_at: null } }])
    const tournament = { id: 't1', rounds: 1, is_rated: 0, status: 'upcoming', sections: [{ name: 'Open', entryFee: 10 }, { name: 'Under 800', entryFee: 10 }] } as unknown as ApiTournamentDetail
    draw('/', <FamilyRegistrationPanel tournament={tournament} selfName="Pat Sample" selfUscfId={null} selfRegistered />, signedIn)
    expect((await screen.findByRole('link', { name: 'contact the organizers' })).getAttribute('href')).toBe('/contact')
  })
})
