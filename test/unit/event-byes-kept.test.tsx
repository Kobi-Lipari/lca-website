// @vitest-environment jsdom
//
// A visitor who ticks bye rounds and presses Register is sent to Log in. The ticks ride along in the event's
// address, beside the section, and are ticked again on the way back. Every name is made up.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: { ...real.FEATURES, whoIsPlaying: false, payAfterEntry: false, householdCheckout: false } }
})
const api = vi.hoisted(() => ({
  getTournament: vi.fn(),
  getMyChildren: vi.fn(async () => []),
  getTournamentReminderStatus: vi.fn(async () => ({ opted_in: false })),
}))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { TournamentDetailPage } = await import('@/pages/TournamentDetailPage')
const { returnPath } = await import('@/components/auth/profileStep')

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
  })) as unknown as typeof window.matchMedia
  Element.prototype.scrollIntoView = () => {}
})
afterEach(cleanup)

const EVENT = {
  id: 't1', name: 'Example Spring Open', location: 'Example City, LA', date: '2099-04-10', end_date: null, entry_fee: 30,
  sections: [{ id: 'sec-1', name: 'Open', entryFee: 30, ratingMax: null, ratingMin: null, gradeMin: null, gradeMax: null, rulesSet: true, cap: null, fees: { early: 30, regular: 30, late: 30 } }],
  rounds: 4, max_players: null, status: 'upcoming', registration_status: 'open', is_rated: 0, is_visible: 1, round_schedule: [], custom_details: [],
}

/** Writes out the page handed to Log in. */
function Handed() {
  const state = useLocation().state as { from?: string; eventName?: string } | null
  return <output data-testid="handed">{`${state?.from ?? ''}|${state?.eventName ?? ''}`}</output>
}

async function draw(address: string, event: object = EVENT) {
  api.getTournament.mockResolvedValue({ tournament: event, roster: [], pairings: [], myRegistration: null })
  const value = { user: null, member: null, session: null, role: 'member', loading: false } as unknown as AuthContextValue
  render(
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={[address]}>
        <Routes>
          <Route path="/tournaments/:id" element={<TournamentDetailPage />} />
          <Route path="/login" element={<Handed />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  await screen.findByRole('button', { name: 'Register now' })
}
const bye = (round: number) => screen.getByRole('button', { name: `Rd ${round}` })

describe('bye rounds and a sign-in', () => {
  it('hands the ticked rounds and the event to Log in', async () => {
    await draw('/tournaments/t1')
    fireEvent.click(bye(3))
    fireEvent.click(bye(2))
    fireEvent.click(screen.getByRole('button', { name: 'Register now' }))
    expect(screen.getByTestId('handed').textContent).toBe('/tournaments/t1?section=Open&byes=2%2C3|Example Spring Open')
  })

  it('ticks them again on the way back, leaving out rounds the event does not have', async () => {
    await draw('/tournaments/t1?section=Open&byes=2%2C9%2Cx')
    expect(bye(2).getAttribute('aria-pressed')).toBe('true')
    expect([1, 3, 4].map((r) => bye(r).getAttribute('aria-pressed'))).toEqual(['false', 'false', 'false'])
  })
})

const GRADE_EVENT = { ...EVENT, sections: [{ ...EVENT.sections[0], name: 'Elementary', gradeMin: 0, gradeMax: 5 }] }
const gradeBox = () => screen.getByRole('checkbox') as HTMLInputElement

describe('the grade box and a sign-in', () => {
  it('hands the ticked box to Log in', async () => {
    await draw('/tournaments/t1', GRADE_EVENT)
    fireEvent.click(gradeBox())
    fireEvent.click(screen.getByRole('button', { name: 'Register now' }))
    const handed = screen.getByTestId('handed').textContent!.split('|')[0]
    expect(handed).toBe('/tournaments/t1?section=Elementary&grade=section')
    // A new account is sent back to the same address, ticks and all.
    expect(returnPath(handed)).toBe(handed)
  })

  it('ticks it again on the way back', async () => {
    await draw('/tournaments/t1?section=Elementary&grade=section', GRADE_EVENT)
    expect(gradeBox().checked).toBe(true)
  })
})

describe('bye rounds once the event is over', () => {
  const entry = { id: 'r1', tournament_id: 't1', member_id: 'm1', section: 'Open', payment_status: 'paid', bye_rounds: [], registered_at: '2020-01-01 12:00:00', withdrawn_at: null, waitlisted_at: null }

  for (const [when, over] of [['completed', { status: 'completed' }], ['past its date', { date: '2020-04-10' }]] as const) {
    it(`offers no bye buttons on an event ${when}`, async () => {
      api.getTournament.mockResolvedValue({ tournament: { ...EVENT, ...over }, roster: [], pairings: [], myRegistration: entry })
      const value = { user: { id: 'm1' }, member: null, session: null, role: 'member', loading: false } as unknown as AuthContextValue
      render(
        <AuthContext.Provider value={value}>
          <MemoryRouter initialEntries={['/tournaments/t1']}>
            <Routes><Route path="/tournaments/:id" element={<TournamentDetailPage />} /></Routes>
          </MemoryRouter>
        </AuthContext.Provider>,
      )
      await screen.findByRole('heading', { level: 1, name: 'Example Spring Open' })
      expect(screen.queryByRole('button', { name: 'Update bye rounds' })).toBeNull()
      expect(screen.queryByRole('button', { name: 'Round 2' })).toBeNull()
    })
  }
})
