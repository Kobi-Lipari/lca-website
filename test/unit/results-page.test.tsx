// @vitest-environment jsdom
//
// The results index (WS10): a year's finished events with their winners, each
// linking to the event's own results page; the year and State Championship
// chips written to the address; and its empty, loading and failed states in
// words. The server's answers are made up and given here.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ getResults: vi.fn() }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))
const { ResultsPage } = await import('@/pages/ResultsPage')

const ANSWER = {
  events: [
    { id: 'e2', name: 'Fall Sample Open', date: '2026-10-10', end_date: null, location: 'Kenner, LA', is_state_championship: 0, winners: [], winners_line: 'Open: Jordan Sample' },
    { id: 'e1', name: 'Sample State Championship', date: '2026-05-02', end_date: '2026-05-03', location: 'Lafayette, LA', is_state_championship: 1, winners: [], winners_line: 'Open: Avery Sample · Under 1200: Casey Example' },
  ],
  years: [2026, 2025],
  year: 2026,
}

function Where() {
  const l = useLocation()
  return <output data-testid="where">{l.pathname}{l.search}</output>
}
const open = (url = '/results') => render(<MemoryRouter initialEntries={[url]}><ResultsPage /><Where /></MemoryRouter>)

beforeEach(() => {
  api.getResults.mockReset()
  api.getResults.mockResolvedValue(ANSWER)
})
afterEach(cleanup)

describe('the results index', () => {
  it('lists the events with weekday dates, winners and a link to each event\'s own results page', async () => {
    open()
    expect(await screen.findByRole('heading', { level: 2, name: 'Fall Sample Open' })).toBeTruthy()
    expect(screen.getByText('Sat, Oct 10, 2026 · Kenner, LA')).toBeTruthy()
    expect(screen.getByText('Open: Avery Sample · Under 1200: Casey Example')).toBeTruthy()
    expect(screen.getByText('Sat, May 2 – Sun, May 3, 2026 · Lafayette, LA')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Full results: Fall Sample Open →' }).getAttribute('href')).toBe('/tournaments/e2')
    expect(document.querySelector('table')).toBeNull()
  })

  it('writes the year and the championship filter to the address and asks the server for them', async () => {
    open()
    await screen.findByRole('heading', { name: 'Fall Sample Open' })
    expect(screen.getByRole('button', { name: '2026' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: '2025' }))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/results?year=2025'))
    await waitFor(() => expect(api.getResults).toHaveBeenLastCalledWith({ year: 2025, championshipOnly: false }))
    fireEvent.click(screen.getByRole('button', { name: 'State Championship only' }))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/results?year=2025&type=championship'))
    await waitFor(() => expect(api.getResults).toHaveBeenLastCalledWith({ year: 2025, championshipOnly: true }))
  })

  it('reads the filters from the address', async () => {
    open('/results?year=2025&type=championship')
    await screen.findByRole('group', { name: 'Year' })
    expect(api.getResults).toHaveBeenLastCalledWith({ year: 2025, championshipOnly: true })
    expect(screen.getByRole('button', { name: 'State Championship only' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('says so in words when there is nothing, and when it cannot load', async () => {
    api.getResults.mockResolvedValue({ events: [], years: [], year: null })
    const { unmount } = open()
    expect(await screen.findByText('No finished tournaments yet.')).toBeTruthy()
    expect(screen.queryByRole('group', { name: 'Year' })).toBeNull()
    unmount()
    api.getResults.mockRejectedValue(new Error('offline'))
    open()
    expect((await screen.findByRole('alert')).textContent).toContain('could not be loaded')
  })

  it('holds the page and leaves the footer out while the results are on their way, and lets go once they are in', async () => {
    let answer: (value: unknown) => void = () => {}
    api.getResults.mockReturnValue(new Promise((resolve) => { answer = resolve }))
    open()
    expect(document.querySelector('[data-page-hold]')).not.toBeNull()
    answer({ events: [], years: [], year: null })
    expect(await screen.findByText('No finished tournaments yet.')).toBeTruthy()
    expect(document.querySelector('[data-page-hold]')).toBeNull()
  })

  it('has one h1 and the events under h2', async () => {
    open()
    await screen.findByRole('heading', { name: 'Fall Sample Open' })
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(within(document.body).getAllByRole('heading', { level: 2 })).toHaveLength(2)
  })
})
