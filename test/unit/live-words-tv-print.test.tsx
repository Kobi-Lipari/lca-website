// @vitest-environment jsdom
//
// The words of the hall TV and the print kit (WS07): no em or en dash, byes
// in words, a Pause control and a QR code on the TV. Kept apart from
// test/unit/live-words.test.tsx so the two files never edit each other.
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LIVE_FIXTURE } from './fixtures/liveFixture'

const poll = vi.hoisted(() => ({ data: null as unknown }))
vi.mock('@/hooks/useLivePoll', () => ({
  useLivePoll: () => ({ data: poll.data, checkedAt: Date.now(), loading: false, error: null, refresh: () => {} }),
}))
vi.mock('@/lib/scopeStylesheets', () => ({ loadScopeStylesheet: () => Promise.resolve(), scopeStylesheetPending: () => null }))
vi.mock('@/contexts/auth-context', () => ({
  useAuth: () => ({ role: 'member', directedTournamentIds: [] }),
}))

const live = LIVE_FIXTURE

afterEach(cleanup)

describe('hall TV words', () => {
  it('holds no em or en dash and names byes in words, with a Pause control and a phone QR code', async () => {
    poll.data = live
    const { TournamentTvPage } = await import('@/pages/TournamentTvPage')
    const { container } = render(
      <MemoryRouter initialEntries={['/tournaments/t1/tv']}>
        <Routes><Route path="/tournaments/:id/tv" element={<TournamentTvPage />} /></Routes>
      </MemoryRouter>,
    )
    expect(await screen.findByText('Half-point bye')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()
    expect(container.querySelector('svg[aria-label="QR code for the pairings on your phone"]')).not.toBeNull()
    expect(container.textContent).not.toMatch(/[–—]/)
  })
})

describe('print kit words', () => {
  it('holds no em or en dash and writes byes in words', async () => {
    poll.data = live
    const { FEATURES } = await import('@/lib/features')
    const { TournamentPrintPage } = await import('@/pages/TournamentPrintPage')
    const before = FEATURES.newLive
    FEATURES.newLive = true
    try {
      const { container } = render(
        <MemoryRouter initialEntries={['/tournaments/t1/print?what=board&round=2']}>
          <Routes><Route path="/tournaments/:id/print" element={<TournamentPrintPage />} /></Routes>
        </MemoryRouter>,
      )
      expect(await screen.findByText('H · requested bye, ½ point')).toBeTruthy()
      expect(screen.getByRole('button', { name: /Print Round 2 set/ })).toBeTruthy()
      expect(container.textContent).not.toMatch(/[–—]/)
    } finally {
      FEATURES.newLive = before
    }
  })
})
