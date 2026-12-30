// @vitest-environment jsdom
//
// Add a club in My region: drawn only when the answer names regions to add in;
// the short form, the warning for a club that looks listed, and what stands on
// the page once it is added. Every club and person is made up.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import type { WorkspaceRegionResponse } from '@domain/contracts'
import { CLUB_PLACE_LIMITS, CLUB_TEXT_LIMITS } from '@domain/contracts/clubs'
import { ADD_CLUB_MAX } from '@/areas/clubs/addClub'

vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'tok-example' } } }) } },
}))
const { MyRegionPage } = await import('@/pages/MyRegionPage')

const answer: WorkspaceRegionResponse = {
  clubs: [],
  thisMonth: { nextCheck: { day: '2027-01-04', date: 'Mon, Jan 4, 2027', time: '8:00 AM' }, checked: 0, notChecked: 0 },
  regions: [{ region: 'North Louisiana', keepers: [] }],
}
const seat = { id: 's-1', slug: 's-1', role: 'Example Representative', category: 'regional_rep', started_at: '2026-01-01', regions: ['North Louisiana'] }
let seats: unknown[] = [seat]
const sent: Array<Record<string, unknown>> = []
const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
  if (url === '/api/workspace/region' && init?.method !== 'POST') return new Response(JSON.stringify(answer), { status: 200 })
  if (url === '/api/workspace/region') {
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>
    sent.push(body)
    if (!body.addAnyway) return new Response(JSON.stringify({ error: 'Listed', similar: [{ id: 'a', name: 'Example Pines Club', city: 'Example Town', region: 'North Louisiana' }] }), { status: 409 })
    return new Response(JSON.stringify({ club: { id: 'example-pines', name: 'Example Pines', city: 'Example Town', region: 'North Louisiana' } }), { status: 201 })
  }
  return new Response('{"error":"Not found"}', { status: 404 })
})
const refreshMember = vi.fn(async () => {})

beforeEach(() => {
  seats = [seat]
  sent.length = 0
  refreshMember.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function draw() {
  const auth = { role: 'member', member: { id: 'm-1', role: 'member' }, managedClubs: [], seats, refreshMember } as unknown as AuthContextValue
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={['/workspace/region']}>
        <Routes><Route path="/workspace/region" element={<MyRegionPage />} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  await screen.findByRole('heading', { level: 2, name: 'Clubs' })
}

describe('My region: Add a club', () => {
  it('is not drawn for a person with no regional seat', async () => {
    seats = [{ ...seat, category: 'officer', regions: [] }]
    await draw()
    expect(screen.queryByRole('button', { name: 'Add a club' })).toBeNull()
  })

  it('opens with the region preset to theirs alone, warns of a club that looks listed, then adds it and offers its details', async () => {
    await draw()
    fireEvent.click(screen.getByRole('button', { name: 'Add a club' }))
    expect(document.activeElement).toBe(screen.getByLabelText('Club name'))
    const region = screen.getByLabelText('Region') as HTMLSelectElement
    expect(region.value).toBe('North Louisiana')
    expect([...region.options].map((o) => o.value)).toEqual(['North Louisiana'])
    fireEvent.change(screen.getByLabelText('Club name'), { target: { value: 'Example Pines' } })
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Example Town' } })
    fireEvent.change(screen.getByLabelText('Where it meets (optional)'), { target: { value: 'Example Library' } })
    fireEvent.change(screen.getByLabelText('When it meets (optional)'), { target: { value: 'Tuesdays' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add club' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Example Pines Club, Example Town')
    fireEvent.click(screen.getByRole('button', { name: 'Add it anyway' }))
    const title = await screen.findByRole('heading', { name: 'Example Pines is added' })
    await waitFor(() => expect(document.activeElement).toBe(title))
    expect(sent[1]).toEqual({ name: 'Example Pines', city: 'Example Town', region: 'North Louisiana', where: 'Example Library', when: 'Tuesdays', point: null, addAnyway: true })
    expect(screen.getByRole('link', { name: 'Finish its details' }).getAttribute('href')).toBe('/workspace/region/clubs/example-pines')
    expect(refreshMember).toHaveBeenCalledTimes(1)
  })

  it('Cancel closes the form and puts the focus back', async () => {
    await draw()
    fireEvent.click(screen.getByRole('button', { name: 'Add a club' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByLabelText('Club name')).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Add a club' }))
  })

  it('holds the form\'s caps to the contract\'s', () => {
    expect(ADD_CLUB_MAX).toEqual({ where: CLUB_PLACE_LIMITS.name, when: CLUB_TEXT_LIMITS.howWeMeetText })
  })
})
