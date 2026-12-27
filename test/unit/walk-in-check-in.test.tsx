// @vitest-environment jsdom
//
// "Check in now" on the Add walk-in player form (the walkInCheckIn switch):
// - with the switch off the form has no box, and the request says nothing about a check-in, as before;
// - with it on, the box is there and ticked, and the walk-in is sent to be checked in as it is added;
// - cleared, the walk-in is sent not to be checked in, and the box stays cleared for the next walk-in;
// - a walk-in the server refuses is said on the page, and the form keeps what was typed.
// Every name is made up.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { walkInRequestSchema } from '@domain/contracts/registration'

const flags = vi.hoisted(() => ({ walkInCheckIn: true }))
const api = vi.hoisted(() => ({
  adminGetTournamentManage: vi.fn(),
  adminAddWalkIn: vi.fn(),
  getMe: vi.fn(async () => ({ member: { role: 'member' } })),
}))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (key === 'walkInCheckIn' ? flags.walkInCheckIn : Reflect.get(target, key)),
    }),
  }
})

const { TournamentManagePage } = await import('@/pages/TournamentManagePage')
const { DECLARED_SWITCHES } = await vi.importActual<typeof import('@/lib/features')>('@/lib/features')

function manageAnswer(roster: unknown[]) {
  return {
    tournament: {
      id: 't1', name: 'Example Open', location: 'Example City, LA', venue: null, date: '2026-10-24', end_date: null,
      entry_fee: 30, early_deadline: null, early_discount: 0, late_after: null, late_fee: 0,
      member_discount: 0, requires_lca_membership: 1,
      sections: [{ name: 'Open', entryFee: 30 }], rounds: 4, max_players: null, status: 'upcoming', description: null, registration_deadline: null,
      club_id: null, created_by: null, created_at: '2026-09-01 12:00:00', registration_status: 'open', registration_opens_at: null,
      is_rated: 0, is_visible: 1, round_schedule: [], registration_closes_at: null, custom_details: [], time_control: null,
      registration_url: null, eligibility: null, organizer: null, pairing_system: 'uscf', accelerated: 0, keep_apart: 'family',
      report_settings: null, is_state_championship: 0, club_name: null, club_color: null, waitlist_count: 0,
    },
    roster, games: [], standings: [], prizes: [],
  }
}

beforeEach(() => {
  flags.walkInCheckIn = true
  api.adminGetTournamentManage.mockReset()
  api.adminAddWalkIn.mockReset()
})
afterEach(cleanup)

async function openRegistration() {
  api.adminGetTournamentManage.mockResolvedValue(manageAnswer([]))
  const member = { id: 'me', role: 'member', club_id: null }
  const auth = { user: { id: 'me' }, member, session: null, role: 'member', loading: false, directedTournamentIds: ['t1'] } as unknown as AuthContextValue
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={['/admin/tournaments/t1?tab=registration']}>
        <Routes><Route path="/admin/tournaments/:id" element={<TournamentManagePage />} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  await screen.findByRole('heading', { name: 'Add walk-in player' })
}

async function addWalkIn(name: string) {
  fireEvent.change(screen.getByLabelText('Full name'), { target: { value: name } })
  fireEvent.click(screen.getByRole('button', { name: 'Add walk-in' }))
  await waitFor(() => expect(api.adminAddWalkIn).toHaveBeenCalled())
}

describe('the walk-in check-in switch', () => {
  it('is declared and on', () => {
    expect(DECLARED_SWITCHES.walkInCheckIn).toBe(true)
  })
})

describe('the request the form sends', () => {
  it('takes checkIn as true or false, or left out, and nothing else', () => {
    const base = { fullName: 'Walt Example', section: 'Open' }
    expect(walkInRequestSchema.safeParse(base).success).toBe(true)
    expect(walkInRequestSchema.safeParse({ ...base, checkIn: true }).success).toBe(true)
    expect(walkInRequestSchema.safeParse({ ...base, checkIn: false }).success).toBe(true)
    for (const bad of ['yes', 1, null]) {
      const parsed = walkInRequestSchema.safeParse({ ...base, checkIn: bad })
      expect(parsed.success).toBe(false)
      if (!parsed.success) expect(parsed.error.issues[0].message).toBe('Say whether to check the player in.')
    }
  })
})

describe('"Check in now" on the Add walk-in player form', () => {
  it('is not drawn while the switch is off, and the request says nothing about a check-in', async () => {
    flags.walkInCheckIn = false
    await openRegistration()
    expect(screen.queryByLabelText(/Check in now/)).toBeNull()
    api.adminAddWalkIn.mockResolvedValue({})
    await addWalkIn('Walt Example')
    const [, body] = api.adminAddWalkIn.mock.calls[0]
    expect(body).toEqual({ fullName: 'Walt Example', uscfId: null, uscfRating: null, section: 'Open', markPaid: true })
    expect('checkIn' in body).toBe(false)
  })

  it('is ticked to start with, in a label at least 44 pixels high, and sends the walk-in to be checked in', async () => {
    await openRegistration()
    const box = screen.getByLabelText(/Check in now/) as HTMLInputElement
    expect(box.type).toBe('checkbox')
    expect(box.checked).toBe(true)
    expect((box.closest('label') as HTMLElement).className.split(/\s+/)).toContain('min-h-11')
    expect(screen.getByText('The player is here: they are marked present as they are added.')).toBeTruthy()
    api.adminAddWalkIn.mockResolvedValue({})
    await addWalkIn('Walt Example')
    expect(api.adminAddWalkIn).toHaveBeenCalledWith('t1', { fullName: 'Walt Example', uscfId: null, uscfRating: null, section: 'Open', markPaid: true, checkIn: true })
  })

  it('cleared, sends the walk-in not to be checked in, says so, and stays cleared for the next one', async () => {
    await openRegistration()
    fireEvent.click(screen.getByLabelText(/Check in now/))
    expect(screen.getByText('The player is added but not checked in. Check them in from the list when they arrive.')).toBeTruthy()
    api.adminAddWalkIn.mockResolvedValue({})
    await addWalkIn('Walt Example')
    expect(api.adminAddWalkIn.mock.calls[0][1]).toMatchObject({ fullName: 'Walt Example', checkIn: false })
    await waitFor(() => expect((screen.getByLabelText('Full name') as HTMLInputElement).value).toBe(''))
    expect((screen.getByLabelText(/Check in now/) as HTMLInputElement).checked).toBe(false)
    await addWalkIn('Wanda Example')
    await waitFor(() => expect(api.adminAddWalkIn).toHaveBeenCalledTimes(2))
    expect(api.adminAddWalkIn.mock.calls[1][1]).toMatchObject({ fullName: 'Wanda Example', checkIn: false })
  })

  it('keeps the payment choice apart from the check-in', async () => {
    await openRegistration()
    fireEvent.click(screen.getByRole('button', { name: 'Pending' }))
    api.adminAddWalkIn.mockResolvedValue({})
    await addWalkIn('Walt Example')
    expect(api.adminAddWalkIn.mock.calls[0][1]).toMatchObject({ markPaid: false, checkIn: true })
  })

  it('says so when the server refuses the walk-in, and keeps what was typed and the box as it was', async () => {
    await openRegistration()
    api.adminAddWalkIn.mockRejectedValue(new Error('This tournament is full'))
    await addWalkIn('Walt Example')
    expect(await screen.findByText('This tournament is full')).toBeTruthy()
    expect((screen.getByLabelText('Full name') as HTMLInputElement).value).toBe('Walt Example')
    expect((screen.getByLabelText(/Check in now/) as HTMLInputElement).checked).toBe(true)
  })
})

describe('what the walk-in form says back', () => {
  it('says who was added and where', async () => {
    await openRegistration()
    api.adminAddWalkIn.mockResolvedValue({})
    fireEvent.change(screen.getByLabelText('Section'), { target: { value: 'Open' } })
    await addWalkIn('Walt Example')
    expect(await screen.findByText('Added Walt Example to Open.')).toBeTruthy()
  })

  for (const [when, answer, words] of [
    ['finds nobody', new Response(JSON.stringify({ upstreamUnavailable: false, player: null })), 'US Chess has no player with that ID. Check the number.'],
    ['cannot reach US Chess', new Response('{}', { status: 503 }), 'US Chess could not be reached. Type the name and rating yourself.'],
    ['is refused the ID', new Response(JSON.stringify({ error: 'A valid 8-digit US Chess ID is required' }), { status: 400 }), 'A valid 8-digit US Chess ID is required. Type the name and rating yourself if you need to.'],
  ] as const) {
    it(`says so when the look up ${when}`, async () => {
      await openRegistration()
      vi.stubGlobal('fetch', vi.fn(async () => answer))
      fireEvent.change(screen.getByLabelText(/^US Chess ID/), { target: { value: '12345678' } })
      fireEvent.click(screen.getByRole('button', { name: 'Look up' }))
      expect(await screen.findByText(words)).toBeTruthy()
      vi.unstubAllGlobals()
    })
  }
})
