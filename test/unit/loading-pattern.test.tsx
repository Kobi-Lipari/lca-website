// @vitest-environment jsdom
//
// One wait pattern for Clubs and Champions (the Tournaments page's): while the
// list is on its way the page's header and its controls are already drawn, the
// rows are quiet blocks (still, hidden from a screen reader), and one status
// line says it in words; when the list comes the blocks go. Made-up data.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiChampion } from '@/lib/api'

const api = vi.hoisted(() => ({ getClubsFromOrigin: vi.fn(), getChampions: vi.fn() }))
vi.mock('@/lib/supabase', () => ({ supabase: { auth: { getSession: async () => ({ data: { session: null } }) } } }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { ClubsIndexPage } = await import('@/pages/ClubsIndexPage')
const { ChampionsPage } = await import('@/pages/ChampionsPage')
const { AboutChampionsPage } = await import('@/pages/AboutChampionsPage')

beforeAll(() => {
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  Element.prototype.scrollIntoView = () => {}
})
beforeEach(() => {
  api.getClubsFromOrigin.mockReset()
  api.getChampions.mockReset()
})
afterEach(cleanup)

const champion: ApiChampion = { id: 'x1', year: 2020, title: 'State Champion', champion: 'Player One', notes: null, tournament_id: null, tournament_name: null, kind: 'state', photo_url: null }

describe('Clubs while the list loads', () => {
  it('draws the header, the control places and placeholder rows at once, with one status line and one h1', async () => {
    let answer: (rows: unknown[]) => void = () => {}
    api.getClubsFromOrigin.mockReturnValue(new Promise((done) => { answer = done }))
    const { container } = render(<MemoryRouter><ClubsIndexPage /></MemoryRouter>)
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Chess clubs in Louisiana'])
    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(container.querySelectorAll('[data-loading-block]').length).toBeGreaterThanOrEqual(8)
    // Nothing the blocks draw is read out or focusable.
    for (const block of container.querySelectorAll('[data-loading-rows], [data-loading-block]:not(li)')) expect(block.closest('[aria-hidden="true"]')).not.toBeNull()
    await act(async () => { answer([]) })
    await waitFor(() => expect(container.querySelector('[data-loading-block]')).toBeNull())
  })

  it('keeps the same header when the list fails', async () => {
    api.getClubsFromOrigin.mockRejectedValue(new Error('down'))
    render(<MemoryRouter><ClubsIndexPage /></MemoryRouter>)
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  })
})

describe('Champions while the list loads', () => {
  for (const [name, Page] of [['the honor roll', ChampionsPage], ['the About tab', AboutChampionsPage]] as const) {
    it(`${name}: draws its header, placeholder controls and rows, not a bare "Loading…", and swaps them for the list`, async () => {
      let answer: (d: unknown) => void = () => {}
      api.getChampions.mockReturnValue(new Promise((done) => { answer = done }))
      const { container } = render(<MemoryRouter><Page /></MemoryRouter>)
      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
      expect(container.querySelectorAll('[data-loading-rows] > li')).toHaveLength(8)
      expect(container.querySelectorAll('[data-loading-block]').length).toBeGreaterThanOrEqual(10)
      expect(screen.getByRole('status').textContent).toBe('Loading champions…')
      expect(screen.queryByText('Loading…')).toBeNull()
      await act(async () => { answer({ champions: [champion], upcoming: [] }) })
      expect(container.querySelector('[data-loading-block]')).toBeNull()
      expect(screen.queryByText('Loading champions…')).toBeNull()
    })
  }
})
