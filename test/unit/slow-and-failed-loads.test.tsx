// @vitest-environment jsdom
//
// A list or an event page that hangs says it is taking longer than usual, with Try again; one that fails says so
// in plain words, with Try again, and never counts "0 coming up".
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const calls = vi.hoisted(() => ({ n: 0, mode: 'hang' as 'hang' | 'fail' }))
const answer = () => { calls.n += 1; return calls.mode === 'fail' ? Promise.reject(new TypeError('Failed to fetch')) : new Promise<never>(() => {}) }
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/siteSettings', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/siteSettings')>()), useResultsButton: () => false }))
vi.mock('@/areas/events/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/areas/events/api')>()),
  getEvents: vi.fn(answer), getClearinghouse: vi.fn(answer), getPartnerEvent: vi.fn(answer), getChampions: vi.fn(answer), getNewsFeed: vi.fn(answer),
}))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), getTournament: vi.fn(answer) }))
vi.mock('@/contexts/auth-context', async () => ({ AuthContext: (await import('react')).createContext(null), useAuth: () => ({ user: null, member: null, loading: false, role: 'member', managedClubs: [] }) }))

const { EventsDiscovery } = await import('@/areas/events/components/discovery/EventsDiscovery')
const { TournamentDetailPage } = await import('@/pages/TournamentDetailPage')
const { PartnerEventPage } = await import('@/pages/PartnerEventPage')
const { NewsFeedPage } = await import('@/pages/NewsFeedPage')
const { LighterEvents } = await import('@/components/home/LighterEvents')

beforeEach(() => { calls.n = 0; calls.mode = 'hang'; vi.useFakeTimers() })
afterEach(() => { cleanup(); vi.useRealTimers() })

const at = (path: string, route: string, node: React.ReactNode) => render(<MemoryRouter initialEntries={[path]}><Routes><Route path={route} element={node} /></Routes></MemoryRouter>)
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })

const PAGES: Array<[string, string, string, React.ReactNode]> = [
  ['the Tournaments list', '/tournaments', '/tournaments', <EventsDiscovery />],
  ['an event page', '/tournaments/e1', '/tournaments/:id', <TournamentDetailPage />],
  ['an outside event page', '/tournaments/p/x', '/tournaments/p/:slug', <PartnerEventPage />],
  ['News', '/news', '/news', <NewsFeedPage />],
]

describe.each(PAGES)('%s', (_, path, route, node) => {
  it('that hangs says it is taking longer than usual, and Try again asks again', async () => {
    at(path, route, node)
    expect(screen.queryByText(/taking longer than usual/)).toBeNull()
    await wait(8100)
    expect(screen.getByText(/taking longer than usual/)).toBeTruthy()
    const before = calls.n
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await wait(0)
    expect(calls.n).toBeGreaterThan(before)
  })

  it('that fails says so in plain words with Try again', async () => {
    calls.mode = 'fail'
    at(path, route, node)
    await wait(100)
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
    expect(document.body.textContent).not.toContain('Failed to fetch')
    expect(document.body.textContent).not.toMatch(/\b0 (coming up|tournaments)/)
  })
})

describe('the homepage list', () => {
  it('that failed has a Try again button', () => {
    const onRetry = vi.fn()
    at('/', '/', <LighterEvents events={[]} clubs={[]} loading={false} failed onRetry={onRetry} />)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalled()
  })

  it('that hangs says so, with Try again', async () => {
    at('/', '/', <LighterEvents events={[]} clubs={[]} loading onRetry={() => {}} />)
    await wait(8100)
    expect(screen.getByText(/taking longer than usual/)).toBeTruthy()
  })
})
