// @vitest-environment jsdom
//
// One wait pattern for Clubs and Champions (the Tournaments page's): while the
// list is on its way the page's header and its controls are already drawn, the
// rows are quiet blocks (still, hidden from a screen reader), and one status
// line says it in words; when the list comes the blocks go. Made-up data.
import './holdChampionsPageOff'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiChampion } from '@/lib/api'

const api = vi.hoisted(() => ({ getClubsFromOrigin: vi.fn(), getChampions: vi.fn() }))
// With the Champions tab on (aboutChampions, on since its switch-on) the honor roll's own address leads to the tab; the honor roll's page is drawn with it held off.
const held = vi.hoisted(() => ({ championsTab: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: { ...real.FEATURES, get aboutChampions() { return held.championsTab } } }
})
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
afterEach(() => { cleanup(); held.championsTab = false })

const champion: ApiChampion = { id: 'x1', year: 2020, title: 'State Champion', champion: 'Player One', notes: null, tournament_id: null, tournament_name: null, kind: 'state', photo_url: null }

describe('Clubs while the list loads', () => {
  it('draws the header, the control places and placeholder rows at once, with one status line and one h1', async () => {
    let answer: (rows: unknown[]) => void = () => {}
    api.getClubsFromOrigin.mockReturnValue(new Promise((done) => { answer = done }))
    const { container } = render(<MemoryRouter><ClubsIndexPage /></MemoryRouter>)
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Clubs'])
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
      held.championsTab = false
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

describe('the honor roll\'s own address with the Champions tab on', () => {
  it('leads to the tab, which draws the same wait pattern', async () => {
    held.championsTab = true
    let answer: (d: unknown) => void = () => {}
    api.getChampions.mockReturnValue(new Promise((done) => { answer = done }))
    const Where = () => <p data-testid="where">{useLocation().pathname}</p>
    const { container } = render(
      <MemoryRouter initialEntries={['/champions']}>
        <Routes>
          <Route path="/champions" element={<ChampionsPage />} />
          <Route path="/about/champions" element={<><Where /><AboutChampionsPage /></>} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getByTestId('where').textContent).toBe('/about/champions')
    expect(container.querySelectorAll('[data-loading-rows] > li')).toHaveLength(8)
    expect(screen.getByRole('status').textContent).toBe('Loading champions…')
    await act(async () => { answer({ champions: [champion], upcoming: [] }) })
    expect(container.querySelector('[data-loading-block]')).toBeNull()
  })
})
