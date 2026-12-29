// @vitest-environment jsdom
//
// The check-in list on an event's Registration tab, as a director uses it on a phone (the checkInList switch):
// - with the switch off the tab is as it was, with no list;
// - with it on, the list is first on the tab, with a search box, filters and one large button for each player;
// - pressing the button checks the player in through the tab's own check-in, and the row then says Here;
// - taking a check-in back is asked about first, and nothing is sent when the director says no;
// - a check-in the server refuses is said on the page and leaves the row as it was;
// - a view-only visitor cannot press any of it.
// Every name is made up.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const flags = vi.hoisted(() => ({ checkInList: true }))
const api = vi.hoisted(() => ({
  adminGetTournamentManage: vi.fn(),
  updateRegistration: vi.fn(),
  getMe: vi.fn(async () => ({ member: { role: 'member' } })),
}))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (key === 'checkInList' ? flags.checkInList : Reflect.get(target, key)),
    }),
  }
})

const { TournamentManagePage } = await import('@/pages/TournamentManagePage')

const HERE = '2026-10-24T14:00:00Z'

function player(n: number, name: string, extra: Record<string, unknown> = {}) {
  return {
    registration_id: `r${n}`, member_id: `m${n}`, full_name: name, uscf_id: `9000000${n}`, uscf_rating: 1500, uscf_expiration: null,
    section: 'Open', payment_status: 'paid', bye_rounds: [], withdrawn_at: null, checked_in_at: null, waitlisted_at: null, grade: null,
    ...extra,
  }
}

function manageAnswer(roster: unknown[], sections = [{ name: 'Open', entryFee: 30 }]) {
  return {
    tournament: {
      id: 't1', name: 'Example Open', location: 'Example City, LA', venue: null, date: '2026-10-24', end_date: null,
      entry_fee: 30, early_deadline: null, early_discount: 0, late_after: null, late_fee: 0,
      member_discount: 0, requires_lca_membership: 1,
      sections, rounds: 4, max_players: null, status: 'upcoming', description: null, registration_deadline: null,
      club_id: null, created_by: null, created_at: '2026-09-01 12:00:00', registration_status: 'open', registration_opens_at: null,
      is_rated: 0, is_visible: 1, round_schedule: [], registration_closes_at: null, custom_details: [], time_control: null,
      registration_url: null, eligibility: null, organizer: null, pairing_system: 'uscf', accelerated: 0, keep_apart: 'family',
      report_settings: null, is_state_championship: 0, club_name: null, club_color: null, waitlist_count: 0,
    },
    roster, games: [], standings: [], prizes: [],
  }
}

const ROSTER = [
  player(1, 'Cleo Example', { checked_in_at: HERE }),
  player(2, 'Ada Example', { payment_status: 'pending' }),
  player(3, 'Ben Sample', { uscf_id: '12345678' }),
  player(4, 'Dee Withdrawn', { withdrawn_at: '2026-10-20T10:00:00Z' }),
]

beforeEach(() => {
  flags.checkInList = true
  api.adminGetTournamentManage.mockReset()
  api.updateRegistration.mockReset()
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

async function openRegistration(roster: unknown[], { role = 'member', directs = true, sections }: { role?: string; directs?: boolean; sections?: { name: string; entryFee: number }[] } = {}) {
  api.adminGetTournamentManage.mockResolvedValue(manageAnswer(roster, sections))
  const member = { id: 'me', role, club_id: null }
  const auth = { user: { id: 'me' }, member, session: null, role, loading: false, directedTournamentIds: directs ? ['t1'] : [] } as unknown as AuthContextValue
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={['/admin/tournaments/t1?tab=registration']}>
        <Routes><Route path="/admin/tournaments/:id" element={<TournamentManagePage />} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  await screen.findByRole('heading', { name: /Registered players/ })
}

const list = () => screen.getByRole('region', { name: 'Check-in' })
const rowNames = () => within(within(list()).getByRole('list', { name: 'Players' })).getAllByRole('listitem').map((li) => li.querySelector('p')?.textContent)

describe('the check-in list on the Registration tab', () => {
  it('is not drawn while the switch is off, and the tab keeps its table', async () => {
    flags.checkInList = false
    await openRegistration(ROSTER)
    expect(screen.queryByRole('region', { name: 'Check-in' })).toBeNull()
    expect(screen.queryByLabelText('Name or US Chess ID')).toBeNull()
    expect(screen.getByRole('button', { name: 'Check in: Ada Example' })).toBeTruthy()
  })

  it('comes first on the tab, lists the players still in the event by name and counts them', async () => {
    await openRegistration(ROSTER)
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(headings[0]).toBe('Check-in')
    expect(headings[1]).toMatch(/^Visibility/)
    expect(rowNames()).toEqual(['Ada Example', 'Ben Sample', 'Cleo Example'])
    expect(within(list()).getByText(/of/).textContent).toBe('1 of 3 checked in')
    // A fee still owed is said on the row, since the director collects it at the door.
    const ada = within(list()).getByText('Ada Example').closest('li') as HTMLElement
    expect(within(ada).getByText('Fee not paid')).toBeTruthy()
    expect(within(within(list()).getByText('Ben Sample').closest('li') as HTMLElement).queryByText('Fee not paid')).toBeNull()
  })

  it('gives each player one button of at least 48 pixels, named for the player and saying its state', async () => {
    await openRegistration(ROSTER)
    const all = within(within(list()).getByRole('list', { name: 'Players' })).getAllByRole('button')
    // Beside it, only the player's name, which opens the row's other changes and starts closed.
    const names = all.filter((b) => !b.hasAttribute('aria-pressed'))
    expect(names.map((b) => [b.textContent, b.getAttribute('aria-expanded')])).toEqual([['Ada Example', 'false'], ['Ben Sample', 'false'], ['Cleo Example', 'false']])
    const buttons = all.filter((b) => b.hasAttribute('aria-pressed'))
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(['Check in: Ada Example', 'Check in: Ben Sample', 'Here: Cleo Example'])
    expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'true'])
    for (const b of buttons) {
      expect(b.className.split(/\s+/)).toContain('min-h-12')
      expect(b.className.split(/\s+/)).toContain('w-28')
    }
    // The search box and the filters are at least 44 pixels too.
    expect((screen.getByLabelText('Name or US Chess ID') as HTMLInputElement).className.split(/\s+/)).toContain('min-h-12')
  })

  it('searches by name and by US Chess ID, and says when nobody matches', async () => {
    await openRegistration(ROSTER)
    const box = screen.getByLabelText('Name or US Chess ID')
    fireEvent.change(box, { target: { value: 'exam' } })
    expect(rowNames()).toEqual(['Ada Example', 'Cleo Example'])
    fireEvent.change(box, { target: { value: '12345678' } })
    expect(rowNames()).toEqual(['Ben Sample'])
    fireEvent.change(box, { target: { value: 'withdrawn' } })
    expect(within(list()).queryByRole('list', { name: 'Players' })).toBeNull()
    expect(within(list()).getByText('No player matches that search.')).toBeTruthy()
  })

  it('filters to those not here and those here, with a count on each', async () => {
    await openRegistration(ROSTER)
    const show = within(list()).getByRole('group', { name: 'Show' })
    const chip = (name: RegExp) => within(show).getByRole('button', { name })
    expect(chip(/^All/).textContent).toContain('3')
    expect(chip(/^Not here/).textContent).toContain('2')
    expect(chip(/^Here/).textContent).toContain('1')
    fireEvent.click(chip(/^Not here/))
    expect(chip(/^Not here/).getAttribute('aria-pressed')).toBe('true')
    expect(rowNames()).toEqual(['Ada Example', 'Ben Sample'])
    fireEvent.click(chip(/^Here/))
    expect(rowNames()).toEqual(['Cleo Example'])
    fireEvent.click(chip(/^All/))
    expect(rowNames()).toHaveLength(3)
  })

  it('offers a section filter only when the event has more than one section', async () => {
    await openRegistration(ROSTER)
    expect(within(list()).queryByLabelText('Section')).toBeNull()
    cleanup()
    await openRegistration([...ROSTER, player(5, 'Rae Reserve', { section: 'Reserve' })], { sections: [{ name: 'Open', entryFee: 30 }, { name: 'Reserve', entryFee: 20 }] })
    fireEvent.change(within(list()).getByLabelText('Section'), { target: { value: 'Reserve' } })
    expect(rowNames()).toEqual(['Rae Reserve'])
    expect(within(list()).getByText(/of/).textContent).toBe('0 of 1 checked in in Reserve')
  })

  it('checks a player in with one press, through the tab\'s own check-in', async () => {
    await openRegistration(ROSTER)
    api.updateRegistration.mockResolvedValue({})
    api.adminGetTournamentManage.mockResolvedValue(manageAnswer(ROSTER.map((p) => (p.registration_id === 'r2' ? { ...p, checked_in_at: HERE } : p))))
    fireEvent.click(within(list()).getByRole('button', { name: 'Check in: Ada Example' }))
    await waitFor(() => expect(api.updateRegistration).toHaveBeenCalledWith('r2', { checkedIn: true }))
    expect(api.updateRegistration).toHaveBeenCalledTimes(1)
    expect(await within(list()).findByRole('button', { name: 'Here: Ada Example' })).toBeTruthy()
    expect(within(list()).getByText(/of/).textContent).toBe('2 of 3 checked in')
    // The table under the list reads the same roster.
    expect(screen.getByRole('button', { name: 'Present: Ada Example' })).toBeTruthy()
  })

  it('asks before taking a check-in back, and sends nothing when the answer is no', async () => {
    await openRegistration(ROSTER)
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
    fireEvent.click(within(list()).getByRole('button', { name: 'Here: Cleo Example' }))
    expect(ask).toHaveBeenCalledWith('Undo check-in for Cleo Example?')
    expect(api.updateRegistration).not.toHaveBeenCalled()
    ask.mockReturnValue(true)
    api.updateRegistration.mockResolvedValue({})
    fireEvent.click(within(list()).getByRole('button', { name: 'Here: Cleo Example' }))
    await waitFor(() => expect(api.updateRegistration).toHaveBeenCalledWith('r1', { checkedIn: false }))
  })

  it('does not ask before a check-in', async () => {
    await openRegistration(ROSTER)
    const ask = vi.spyOn(window, 'confirm')
    api.updateRegistration.mockResolvedValue({})
    fireEvent.click(within(list()).getByRole('button', { name: 'Check in: Ben Sample' }))
    await waitFor(() => expect(api.updateRegistration).toHaveBeenCalled())
    expect(ask).not.toHaveBeenCalled()
  })

  it('says so when the server refuses, and leaves the row as it was', async () => {
    await openRegistration(ROSTER)
    api.updateRegistration.mockRejectedValue(new Error('Only a tournament manager can check players in'))
    fireEvent.click(within(list()).getByRole('button', { name: 'Check in: Ben Sample' }))
    expect(await screen.findByText('Only a tournament manager can check players in')).toBeTruthy()
    const button = within(list()).getByRole('button', { name: 'Check in: Ben Sample' }) as HTMLButtonElement
    expect(button.getAttribute('aria-pressed')).toBe('false')
    await waitFor(() => expect(button.disabled).toBe(false))
  })

  it('cannot be pressed by a view-only visitor', async () => {
    await openRegistration(ROSTER, { role: 'lca_observer', directs: false })
    for (const b of within(list()).getAllByRole('button')) expect((b as HTMLButtonElement).matches(':disabled')).toBe(true)
  })
})

describe('the full table on a phone', () => {
  const box = () => document.getElementById('all-players')!

  it('waits behind Show all players, which opens and shuts it', async () => {
    await openRegistration(ROSTER)
    const button = screen.getByRole('button', { name: 'Show all players' })
    // jsdom lays nothing out: the button is for phones alone, and the table is hidden on phones alone.
    expect(button.className).toContain('sm:hidden')
    expect([...box().classList]).toContain('max-sm:hidden')
    fireEvent.click(button)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(button.textContent).toBe('Hide all players')
    expect([...box().classList]).not.toContain('max-sm:hidden')
  })

  it('is not tucked away with the list off, or for someone who may only look', async () => {
    flags.checkInList = false
    await openRegistration(ROSTER)
    expect(screen.queryByRole('button', { name: 'Show all players' })).toBeNull()
    expect([...box().classList]).not.toContain('max-sm:hidden')
    cleanup()
    flags.checkInList = true
    await openRegistration(ROSTER, { role: 'lca_observer', directs: false })
    expect(screen.queryByRole('button', { name: 'Show all players' })).toBeNull()
    expect([...box().classList]).not.toContain('max-sm:hidden')
  })
})
