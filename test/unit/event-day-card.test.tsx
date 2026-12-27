// @vitest-environment jsdom
//
// The event-day card (WS13, eventDayCard): what each kind of person is told
// from GET /api/me/event-mode, in the shared words, with each player's line,
// nothing personal for a director, and the card's states: loading, nothing to
// show, failed, and, offline, the last answer with the time it is from. The
// call to the endpoint is mocked; nothing reaches a network.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { EventModeItem, EventModeResponse } from '@domain/contracts/eventMode'
import { dayCard, playerFacts } from '@/areas/eventday/eventDayModel'
import { EventDayCards } from '@/areas/eventday/EventDayCard'
import { useEventDay } from '@/areas/eventday/useEventDay'

const api = vi.hoisted(() => ({ getEventMode: vi.fn() }))
vi.mock('@/areas/eventday/eventDayApi', () => api)

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.clearAllMocks()
  try { window.sessionStorage.clear() } catch { /* nothing kept */ }
})

function item(over: Partial<EventModeItem> = {}): EventModeItem {
  return {
    tournamentId: 't-1', name: 'Baton Rouge Classic', href: '/tournaments/t-1', viewer: 'player', phase: 'eventDay', roundsTotal: 4,
    updatedAt: '2027-06-12T10:00:00-05:00', startDate: '2027-06-12', endDate: null, venue: 'Perkins Rowe', status: 'active', resultsComplete: false,
    players: [{ memberId: 'm-1', firstName: 'Maya', section: 'Open', paid: true }], playersSee: 'x', key: 't-1:eventDay:0', ...over,
  }
}
const answer = (items: EventModeItem[], pollSeconds: 20 | 300 = 20): EventModeResponse => ({ items, pollSeconds })

describe('playerFacts', () => {
  it('reads the entry alone while the round states are absent', () => {
    expect(playerFacts({ memberId: 'm', firstName: 'Maya', section: 'Open', paid: true }, false)).toEqual({ memberId: 'm', who: 'Open', facts: [] })
    expect(playerFacts({ memberId: 'm', firstName: 'Maya', section: 'Open', paid: false }, true)).toEqual({ memberId: 'm', who: 'Maya · Open', facts: ['Not paid yet'] })
  })

  it('says board, colour, opponent, result and score in words once they are sent', () => {
    const row = playerFacts({ memberId: 'm', firstName: 'Maya', section: 'U1200', paid: true, board: 7, color: 'white', opponent: 'Theo Landry', opponentRating: 1523, result: 'draw', score: '2½', checkedInAt: '2027-06-12T09:30:00-05:00' }, true)
    expect(row.facts).toEqual(['Checked in', 'Board 7, White', 'vs Theo Landry (1523)', 'Draw', 'Score 2½'])
  })

  it('a waitlisted or bye entry says so', () => {
    expect(playerFacts({ memberId: 'm', firstName: 'A', section: 'Open', paid: true, waitlistPosition: 3 }, false).facts).toEqual(['On the waitlist, number 3'])
    expect(playerFacts({ memberId: 'm', firstName: 'A', section: 'Open', paid: true, bye: { round: 2, points: '½' } }, false).facts).toEqual(['Bye in round 2 (½ point)'])
  })
})

describe('dayCard', () => {
  it('does not say the event\'s name a second time under its heading', () => {
    const card = dayCard(item({ viewer: 'td', players: [], td: { registered: 40, unpaid: 2, waitlisted: 0, checkedIn: 31, fixits: [] } }))
    expect(card.line).not.toContain(card.name)
    expect(card.line.length).toBeGreaterThan(0)
  })

  it('a guardian\'s rows start with each child\'s name', () => {
    const card = dayCard(item({ viewer: 'guardian', players: [{ memberId: 'a', firstName: 'Maya', section: 'Open', paid: true }, { memberId: 'b', firstName: 'Theo', section: 'U800', paid: true }] }))
    expect(card.rows.map((r) => r.who)).toEqual(['Maya · Open', 'Theo · U800'])
  })

  it('a director or an admin gets the event line and links, never a player row', () => {
    const td = dayCard(item({ viewer: 'td', players: [], td: { registered: 40, unpaid: 2, waitlisted: 0, checkedIn: 31, fixits: [] } }))
    expect(td.rows).toEqual([])
    expect(td.line.length).toBeGreaterThan(0)
  })

  it('links Pairings only once the week and the day before are past, and never an address the site lacks', () => {
    expect(dayCard(item({ phase: 'week' })).links.map((l) => l.label)).toEqual(['Event details'])
    const live = dayCard(item({ phase: 'roundInProgress', round: 2 }))
    expect(live.live).toBe(true)
    expect(live.links).toEqual([{ label: 'Event details', to: '/tournaments/t-1' }, { label: 'Pairings', to: '/tournaments/t-1/pairings' }])
  })
})

function Harness() {
  const { state, refresh } = useEventDay(true)
  return <MemoryRouter><EventDayCards state={state} onRetry={refresh} /></MemoryRouter>
}

describe('the card and its hook', () => {
  beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }) })

  it('shows Loading, then the event, with the time the answer was read', async () => {
    api.getEventMode.mockResolvedValue({ kind: 'items', data: answer([item()]), etag: '"a"' })
    render(<Harness />)
    expect((screen.getByRole('status')).textContent).toContain('Checking today’s events…')
    expect(await screen.findByRole('heading', { name: 'Baton Rouge Classic' })).toBeTruthy()
    expect(screen.getByText(/^Updated \d{1,2}:\d{2} [AP]M$/)).toBeTruthy()
    expect(api.getEventMode).toHaveBeenCalledWith(null)
  })

  it('asks again on the answer\'s own cadence, with its ETag, and a 304 keeps the card', async () => {
    api.getEventMode.mockResolvedValueOnce({ kind: 'items', data: answer([item()], 20), etag: '"a"' }).mockResolvedValue({ kind: 'same' })
    render(<Harness />)
    await screen.findByRole('heading', { name: 'Baton Rouge Classic' })
    await act(async () => { await vi.advanceTimersByTimeAsync(20_000) })
    await waitFor(() => expect(api.getEventMode).toHaveBeenLastCalledWith('"a"'))
    expect(screen.getByRole('heading', { name: 'Baton Rouge Classic' })).toBeTruthy()
  })

  it('says there is nothing to show on a 204', async () => {
    api.getEventMode.mockResolvedValue({ kind: 'none' })
    render(<Harness />)
    expect(await screen.findByText(/You’re not in an event right now/)).toBeTruthy()
  })

  it('offline, keeps the last answer and says when it is from, in words', async () => {
    api.getEventMode.mockResolvedValueOnce({ kind: 'items', data: answer([item()]), etag: null }).mockRejectedValue(new Error('offline'))
    render(<Harness />)
    await screen.findByRole('heading', { name: 'Baton Rouge Classic' })
    await act(async () => { window.dispatchEvent(new Event('online')); await Promise.resolve() })
    expect(await screen.findByText(/^No connection\. Showing what we had at \d{1,2}:\d{2} [AP]M\.$/)).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Baton Rouge Classic' })).toBeTruthy()
  })

  it('a first ask that fails with nothing kept shows the failure with Try again, which asks once more', async () => {
    api.getEventMode.mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ kind: 'items', data: answer([item()]), etag: null })
    render(<Harness />)
    const alert = await screen.findByRole('alert')
    expect((alert).textContent).toContain('Couldn’t check today’s events')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Baton Rouge Classic' })).toBeTruthy()
  })

  it('after a reload with no signal, the tab\'s kept answer is shown', async () => {
    window.sessionStorage.setItem('lca.eventDay.kept', JSON.stringify({ at: Date.now() - 60_000, data: answer([item()]) }))
    api.getEventMode.mockRejectedValue(new Error('offline'))
    render(<Harness />)
    expect(await screen.findByRole('heading', { name: 'Baton Rouge Classic' })).toBeTruthy()
    expect(screen.getByText(/^No connection/)).toBeTruthy()
  })
})
