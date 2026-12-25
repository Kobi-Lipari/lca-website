// @vitest-environment jsdom
//
// The wizard sends one create however often Save draft or Create tournament
// is pressed while the first is on its way: two creates would make two events
// of the same name. The buttons are off while it is sent, and a refused
// create turns them on again so the person can try once more.
import './holdLookOff'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { access_token: 'tok', user: { id: 'u-1', user_metadata: {} } } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
  },
}))

const { TournamentWizard } = await import('@/areas/admin/components/TournamentWizard')

const CREATE = '/api/admin/tournaments'
let creates = 0
let finish: (answer: { status: number; body: unknown }) => void = () => {}

beforeEach(() => {
  creates = 0
  vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) => {
    if ((init?.method ?? 'GET') !== 'POST' || url.split('?')[0] !== CREATE) {
      return Promise.resolve(new Response(JSON.stringify({ error: 'Not found' }), { status: 404 }))
    }
    creates += 1
    return new Promise<Response>((resolve) => {
      finish = (answer) => resolve(new Response(JSON.stringify(answer.body), { status: answer.status }))
    })
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function openWizard() {
  const auth = {
    user: { id: 'm-1' }, member: { id: 'm-1', role: 'club_rep', club_id: 'c-1', full_name: 'Sample Person' }, session: null, role: 'club_rep',
    loading: false, memberLoading: false, directedTournamentIds: [], directedTournaments: [], refreshMember: async () => {},
  } as unknown as AuthContextValue
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={['/workspace']}>
        <Routes>
          <Route path="/workspace" element={<TournamentWizard templates={[]} onCancel={() => {}} />} />
          <Route path="/admin/tournaments/:id" element={<p>Manage page</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

async function fillBasics() {
  fireEvent.click(await screen.findByRole('button', { name: /Continue/ }))
  fireEvent.change(screen.getByLabelText('Tournament name'), { target: { value: 'Sample Spring Quads' } })
  fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2027-03-06' } })
  fireEvent.change(screen.getByLabelText('Location'), { target: { value: 'Lafayette, LA' } })
}

describe('the wizard sends one create', () => {
  it('sends one create when Save draft is pressed twice in a row, and turns the button off while it is sent', async () => {
    openWizard()
    await fillBasics()
    const draft = screen.getByRole('button', { name: 'Save draft' })
    fireEvent.click(draft)
    fireEvent.click(draft)
    await waitFor(() => expect(creates).toBe(1))
    await waitFor(() => expect((screen.getByRole('button', { name: 'Save draft' }) as HTMLButtonElement).disabled).toBe(true))
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    expect(creates).toBe(1)
    finish({ status: 201, body: { tournament: { id: 't-new' } } })
    await screen.findByText('Manage page')
    expect(creates).toBe(1)
  })

  it('sends one create when Save draft is pressed on a later step while the first is on its way', async () => {
    openWizard()
    await fillBasics()
    fireEvent.click(screen.getByRole('button', { name: /Next: Sections/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    const draft = screen.getByRole('button', { name: 'Save draft' })
    fireEvent.click(draft)
    fireEvent.click(draft)
    await waitFor(() => expect((screen.getByRole('button', { name: 'Save draft' }) as HTMLButtonElement).disabled).toBe(true))
    expect(creates).toBe(1)
    finish({ status: 201, body: { tournament: { id: 't-new' } } })
    await screen.findByText('Manage page')
  })

  it('lets the person try again after the server refuses the create', async () => {
    openWizard()
    await fillBasics()
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    await waitFor(() => expect(creates).toBe(1))
    finish({ status: 500, body: { error: 'That did not save. Try again.' } })
    await screen.findByText('That did not save. Try again.')
    const again = screen.getByRole('button', { name: 'Save draft' }) as HTMLButtonElement
    expect(again.disabled).toBe(false)
    fireEvent.click(again)
    await waitFor(() => expect(creates).toBe(2))
  })
})
