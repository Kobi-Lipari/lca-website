// @vitest-environment jsdom
//
// src/App.tsx's two News routes with newNews off and on (WS10): off, /news is
// today's page and /results is not a route; on, /news is the new page and /results
// is the results index. Each page is a stand-in heading, since the pages have
// tests of their own.
import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AuthContextValue } from '@/contexts/AuthContext'

const flags = vi.hoisted(() => ({ newNews: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      get newNews() {
        return flags.newNews
      },
    },
  }
})
vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }) } },
}))
const api = vi.hoisted(() => ({ getAnnouncements: vi.fn(async () => ({ announcements: [] })) }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))
vi.mock('@/pages/NewsPage', () => ({ NewsPage: () => <h1>Today's news page</h1> }))
vi.mock('@/pages/NewsFeedPage', () => ({ NewsFeedPage: () => <h1>The new news page</h1> }))
vi.mock('@/pages/ResultsPage', () => ({ ResultsPage: () => <h1>The results index</h1> }))

const { default: App } = await import('@/App')
const { AuthContext } = await import('@/contexts/auth-context')

const visitor = {
  user: null, session: null, member: null, role: 'member', seats: [], managedClubs: [], isBoardMember: false,
  assuranceLevel: null, mfaRequired: false, loading: false, directedTournamentIds: [], signOut: async () => {},
  impersonating: null, exitImpersonation: async () => {},
} as unknown as AuthContextValue

async function at(path: string) {
  await act(async () => {
    render(<AuthContext.Provider value={visitor}><MemoryRouter initialEntries={[path]}><App /></MemoryRouter></AuthContext.Provider>)
  })
  await act(async () => new Promise((r) => setTimeout(r, 30)))
}

afterEach(() => {
  cleanup()
  flags.newNews = false
})

describe('with newNews off', () => {
  it('/news is today\'s page and /results is no page', async () => {
    await at('/news')
    expect(screen.getByRole('heading', { name: "Today's news page" })).toBeTruthy()
    cleanup()
    await at('/results')
    expect(screen.queryByRole('heading', { name: 'The results index' })).toBeNull()
  })
})

describe('with newNews on', () => {
  it('/news is the new page and /results is the results index', async () => {
    flags.newNews = true
    await at('/news')
    expect(screen.getByRole('heading', { name: 'The new news page' })).toBeTruthy()
    cleanup()
    await at('/results')
    expect(screen.getByRole('heading', { name: 'The results index' })).toBeTruthy()
  })
})
