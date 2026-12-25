// test/unit/admin-new-club-region.test.tsx
// @vitest-environment jsdom
//
// The New club form on Admin's Clubs page asks for a region, as it asks for the name and the city. A club with no
// region is on no regional representative's list in My region and is in no region's monthly check, so the form no
// longer lets one be made by leaving the box alone. Every club and place is made up.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { AuthContext } from '@/contexts/auth-context'
import { REGIONS } from '@/lib/regions'

vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'sample-session-token' } } }) } },
}))
const api = vi.hoisted(() => ({ getClubs: vi.fn(), adminCreateClub: vi.fn() }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))
const { AdminPage } = await import('@/pages/AdminPage')

const admin = { role: 'lca_admin', seats: [], assuranceLevel: 'aal2', member: { id: 'admin-sample', email: 'admin@example.org' }, managedClubs: [] } as unknown as AuthContextValue

async function openForm() {
  await act(async () => {
    render(
      <AuthContext.Provider value={admin}>
        <MemoryRouter initialEntries={['/admin/clubs']}>
          <Routes>
            <Route path="/admin/:section" element={<AdminPage />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    )
  })
  fireEvent.click(await screen.findByRole('button', { name: /New club/ }))
}

beforeEach(() => {
  for (const mock of Object.values(api)) mock.mockReset()
  api.getClubs.mockResolvedValue([])
  api.adminCreateClub.mockResolvedValue({ id: 'example-chess-club' })
})
afterEach(() => cleanup())

describe('the New club form', () => {
  it('asks for a region, as for the name and the city, and offers every region', async () => {
    await openForm()
    const region = screen.getByLabelText('Region') as HTMLSelectElement
    expect(region.required).toBe(true)
    expect((screen.getByLabelText('Name') as HTMLInputElement).required).toBe(true)
    expect((screen.getByLabelText('City') as HTMLInputElement).required).toBe(true)
    expect([...region.options].map((o) => o.value)).toEqual(['', ...REGIONS])
    // With no region chosen the form is not valid, so the browser stops the send.
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Example Chess Club' } })
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Example City' } })
    expect(region.closest('form')!.checkValidity()).toBe(false)
  })

  it('creates the club with the region chosen', async () => {
    await openForm()
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Example Chess Club' } })
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Example City' } })
    const region = screen.getByLabelText('Region') as HTMLSelectElement
    fireEvent.change(region, { target: { value: REGIONS[0] } })
    expect(region.closest('form')!.checkValidity()).toBe(true)
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Create club' })) })
    expect(api.adminCreateClub).toHaveBeenCalledWith({ name: 'Example Chess Club', city: 'Example City', region: REGIONS[0] })
  })
})
