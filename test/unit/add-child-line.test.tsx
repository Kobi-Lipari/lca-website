// @vitest-environment jsdom
//
// A parent with no child on the account yet is told, on an event with grade sections, where to add one.
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ApiTournamentDetail } from '@/lib/api'

const api = vi.hoisted(() => ({ getMyChildren: vi.fn() }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { FamilyRegistrationPanel } = await import('@/areas/households/components/FamilyRegistrationPanel')

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

async function draw(sections: unknown[]) {
  api.getMyChildren.mockResolvedValue([])
  const tournament = { id: 't1', rounds: 4, is_rated: 0, sections, date: '2027-02-27' } as unknown as ApiTournamentDetail
  render(<MemoryRouter><FamilyRegistrationPanel tournament={tournament} selfName="Parent" selfUscfId={null} selfRegistered={false} /></MemoryRouter>)
  await waitFor(() => expect(api.getMyChildren).toHaveBeenCalled())
  await new Promise((r) => setTimeout(r, 0))
}
const way = () => screen.queryByRole('link', { name: 'Add your child in My LCA' })

describe('the family panel with no child on the account', () => {
  it('points to where a child is added when a section has grades', async () => {
    await draw([{ name: 'K-5', rules: { gradeMin: 0, gradeMax: 5 } }])
    expect(way()?.getAttribute('href')).toBe('/dashboard?family=setup#family')
  })

  it('says nothing on an event with no grade sections', async () => {
    await draw([{ name: 'Open' }])
    expect(way()).toBeNull()
  })
})
