// @vitest-environment jsdom
//
// A page whose read fails or hangs says so, with Try again, and never says there is nothing there or shows the
// browser's own words. A slow event or pairings page keeps its title and the way back.
import './holdRecordsPageOff'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const calls = vi.hoisted(() => ({ n: 0, mode: 'fail' as 'hang' | 'fail' }))
const answer = () => { calls.n += 1; return calls.mode === 'fail' ? Promise.reject(new TypeError('Failed to fetch')) : new Promise<never>(() => {}) }
const auth = vi.hoisted(() => ({ value: {} as Record<string, unknown> }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/siteSettings', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/siteSettings')>()), useSiteEventSetting: (name: string) => name !== 'live' }))
vi.mock('@/areas/events/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/areas/events/api')>()),
  getClearinghouse: vi.fn(answer), getChampions: vi.fn(answer),
}))
vi.mock('@/areas/governance/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/areas/governance/api')>()),
  getGovernanceDocuments: vi.fn(answer), getBoardSeats: vi.fn(answer), getBoardMembers: vi.fn(answer),
}))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  getTournament: vi.fn(answer), getResults: vi.fn(answer), getChampions: vi.fn(answer),
  getGovernanceDocuments: vi.fn(answer), getBoardSeats: vi.fn(answer), getBoardMembers: vi.fn(answer),
}))
vi.mock('@/areas/eventday/useEventDay', () => ({ useEventDay: () => ({ state: { kind: 'none' }, refresh: () => {} }) }))
vi.mock('@/contexts/auth-context', async () => ({ AuthContext: (await import('react')).createContext(null), useAuth: () => auth.value }))

const { ResultsPage } = await import('@/pages/ResultsPage')
const { ChampionsPage } = await import('@/pages/ChampionsPage')
const { ScholasticPage } = await import('@/pages/ScholasticPage')
const { BoardPage } = await import('@/pages/BoardPage')
const { MinutesPage } = await import('@/pages/MinutesPage')
const { CurrentBylaws } = await import('@/areas/governance/components/CurrentBylaws')
const { MyCardPage } = await import('@/pages/MyCardPage')
const { TournamentDetailPage } = await import('@/pages/TournamentDetailPage')
const { TournamentPairingsPage } = await import('@/pages/TournamentPairingsPage')

beforeEach(() => {
  calls.n = 0
  calls.mode = 'fail'
  auth.value = { user: null, member: null, loading: false, memberLoading: false, role: 'member', managedClubs: [], refreshMember: vi.fn() }
  vi.useFakeTimers()
})
afterEach(() => { cleanup(); vi.useRealTimers() })

const at = (node: React.ReactNode, path = '/', route = '/') => render(<MemoryRouter initialEntries={[path]}><Routes><Route path={route} element={node} /></Routes></MemoryRouter>)
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
const words = () => document.body.textContent ?? ''

describe.each([
  ['Results', <ResultsPage />, /No finished tournaments/],
  ['State champions', <ChampionsPage />, /being put together/],
  ['Scholastic', <ScholasticPage />, /No upcoming scholastic|No scholastic events are listed/],
  ['the Board page', <BoardPage />, /Not sure who to ask/],
  ['Minutes', <MinutesPage />, /No documents yet/],
  ['the current bylaws', <CurrentBylaws />, /not posted here yet/],
] as Array<[string, React.ReactNode, RegExp]>)('%s that fails to load', (_, node, empty) => {
  it('says so, not that there is nothing, and Try again asks again', async () => {
    at(node)
    await wait(100)
    expect(words()).toContain('could not be loaded')
    expect(words()).not.toContain('Failed to fetch')
    expect(words()).not.toMatch(empty)
    const before = calls.n
    fireEvent.click(screen.getAllByRole('button', { name: 'Try again' })[0])
    await wait(0)
    expect(calls.n).toBeGreaterThan(before)
  })
})

describe.each([
  ['Results', <ResultsPage />],
  ['State champions', <ChampionsPage />],
] as Array<[string, React.ReactNode]>)('%s that hangs', (_, node) => {
  it('says it is taking longer than usual, and Try again asks again', async () => {
    calls.mode = 'hang'
    at(node)
    await wait(8100)
    expect(words()).toContain('taking longer than usual')
    const before = calls.n
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await wait(0)
    expect(calls.n).toBeGreaterThan(before)
  })
})

describe('My card', () => {
  it('whose member could not be loaded says so, and Try again asks again', () => {
    at(<MyCardPage />)
    expect(words()).not.toContain('Loading your card')
    expect(words()).toContain('Your card could not be loaded')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(auth.value.refreshMember).toHaveBeenCalled()
  })

  it('whose member hangs says it is taking longer than usual', async () => {
    auth.value = { ...auth.value, memberLoading: true }
    at(<MyCardPage />)
    await wait(8100)
    expect(words()).toContain('taking longer than usual')
  })
})

describe.each([
  ['An event page', <TournamentDetailPage />, '/tournaments/:id'],
  ['A pairings page', <TournamentPairingsPage />, '/tournaments/:id/pairings'],
] as Array<[string, React.ReactNode, string]>)('%s that is slow', (_, node, route) => {
  it('keeps its title and the way back', async () => {
    calls.mode = 'hang'
    at(node, route.replace(':id', 'e1'), route)
    await wait(8100)
    expect(words()).toContain('taking longer than usual')
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy()
    expect(screen.getAllByRole('link', { name: 'Tournaments' }).length).toBeGreaterThan(0)
  })
})
