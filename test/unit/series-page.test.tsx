// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SeriesStandingsPage } from '@/pages/SeriesStandingsPage'

const body = {
  series: { id: 1, name: 'Sample Grand Prix', season: '2026-27' },
  events: [{ id: 't1', name: 'Fall Open', date: '2026-10-10' }, { id: 't2', name: 'Winter Open', date: '2026-12-05' }],
  rows: [
    { playerId: 'a', name: 'Avery Sample', place: 1, placeLabel: 'T-1', total: 18, events: [{ eventId: 't1', place: 1, points: 10, counted: true }, { eventId: 't2', place: 2, points: 8, counted: true }] },
    { playerId: 'b', name: 'Blake Sample', place: 1, placeLabel: 'T-1', total: 18, events: [{ eventId: 't1', place: 2, points: 8, counted: true }, { eventId: 't2', place: 1, points: 10, counted: false }] },
    { playerId: 'c', name: 'Casey Sample', place: 3, placeLabel: '3', total: 1, events: [{ eventId: 't2', place: 4, points: 1, counted: true }] },
  ],
}

function show(response: Response) {
  vi.stubGlobal('fetch', vi.fn(async () => response))
  return render(<MemoryRouter initialEntries={['/series/1']}><Routes><Route path="/series/:id" element={<SeriesStandingsPage />} /></Routes></MemoryRouter>)
}
afterEach(() => { vi.unstubAllGlobals() })

describe('SeriesStandingsPage', () => {
  it('draws one table with a labelled scroll region, shared places in words and a dropped event in words', async () => {
    show(new Response(JSON.stringify(body), { status: 200 }))
    await screen.findByRole('heading', { level: 1, name: 'Sample Grand Prix' })
    expect(screen.getByRole('table', { name: /Sample Grand Prix standings after 2 events/ })).toBeTruthy()
    expect(screen.getAllByText('T-1')).toHaveLength(2)
    expect(screen.getByText(/dropped/)).toBeTruthy()
    expect(screen.getByLabelText('did not play')).toBeTruthy()
    expect(screen.getByRole('region', { name: /scrolls sideways/ })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Fall Open' }).getAttribute('href')).toBe('/tournaments/t1/standings')
  })
  it('says so when the series has no table yet', async () => {
    show(new Response(JSON.stringify({ ...body, events: [], rows: [] }), { status: 200 }))
    await screen.findByText(/No standings yet/)
  })
  it('says so when the series is not found', async () => {
    show(new Response(JSON.stringify({ error: 'Series not found' }), { status: 404 }))
    await waitFor(() => expect(screen.getByText('This series was not found.')).toBeTruthy())
  })
})
