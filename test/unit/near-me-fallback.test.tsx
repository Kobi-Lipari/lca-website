// @vitest-environment jsdom
//
// The homepage's "Clubs near me" starts near the visitor. When the device will not say where it is, the Clubs page
// it opens says so and asks for a town or ZIP, in place of showing the plain list as if it were near.
import './holdLookOff'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
const { ClubDirectory } = await import('@/areas/clubs/components/ClubDirectory')
const { goNearMe } = await import('@/components/home/lighterData')

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const CLUB = { id: 'k1', name: 'Sample Knights', slug: 'sample-knights', city: 'Baton Rouge', meeting_schedule: '', color: null, image_url: null, region: 'Baton Rouge / East Central' }

describe('Clubs near me without a location', () => {
  it('carries why to the Clubs page', () => {
    const to = vi.fn()
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition: (_ok: unknown, no: () => void) => no() } })
    goNearMe(to)
    expect(to).toHaveBeenLastCalledWith('/clubs', { state: { nearMe: 'not_found' } })
  })

  it('which says so and asks for a town or ZIP', () => {
    render(<MemoryRouter initialEntries={[{ pathname: '/clubs', state: { nearMe: 'not_found' } }]}><ClubDirectory clubs={[CLUB as never]} /></MemoryRouter>)
    expect(screen.getByText(/couldn't get your location. Type a city or ZIP/i)).toBeTruthy()
  })
})
