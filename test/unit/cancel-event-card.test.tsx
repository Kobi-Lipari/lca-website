// @vitest-environment jsdom
//
// "Cancel event" on an event's Details tab (the cancelEvent switch), as a director uses it:
// - with the switch off the tab has no such card and asks the server nothing about it;
// - with it on, the card says what will happen, and its button stays off until the event's name is typed exactly;
// - cancelling sends the name and the note once, then shows what came of the email and the entry fees to refund;
// - a refusal from the server is said on the card, and what was typed is kept;
// - a note over the limit is refused on the page before anything is sent;
// - a cancelled event shows its refund list and can be restored, after a question;
// - a finished event cannot be cancelled, and a view-only visitor can press nothing.
// Every name is made up.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { CANCEL_NOTE_MAX } from '@domain/events/cancel'

const flags = vi.hoisted(() => ({ cancelEvent: true }))
const api = vi.hoisted(() => ({
  adminGetTournamentManage: vi.fn(),
  getEventCancel: vi.fn(),
  cancelEvent: vi.fn(),
  restoreEvent: vi.fn(),
  getMe: vi.fn(async () => ({ member: { role: 'member' } })),
}))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (key === 'cancelEvent' ? flags.cancelEvent : Reflect.get(target, key)),
    }),
  }
})

const { TournamentManagePage } = await import('@/pages/TournamentManagePage')

const NAME = 'Example Open'

function manageAnswer(extra: Record<string, unknown> = {}) {
  return {
    tournament: {
      id: 't1', name: NAME, location: 'Example City, LA', venue: null, date: '2026-10-24', end_date: null,
      entry_fee: 30, early_deadline: null, early_discount: 0, late_after: null, late_fee: 0,
      member_discount: 0, requires_lca_membership: 1,
      sections: [{ name: 'Open', entryFee: 30 }], rounds: 4, max_players: null, status: 'upcoming', description: null, registration_deadline: null,
      club_id: null, created_by: null, created_at: '2026-09-01 12:00:00', registration_status: 'open', registration_opens_at: null,
      is_rated: 0, is_visible: 1, round_schedule: [], registration_closes_at: null, custom_details: [], time_control: null,
      registration_url: null, eligibility: null, organizer: null, pairing_system: 'uscf', accelerated: 0, keep_apart: 'family',
      report_settings: null, is_state_championship: 0, club_name: null, club_color: null, waitlist_count: 0, cancelled_at: null,
      ...extra,
    },
    roster: [], games: [], standings: [], prizes: [],
  }
}

const LINES = [
  { registrationId: 'r1', name: 'Ada Example', section: 'Open', amount: 30, method: 'card', withdrawn: false },
  { registrationId: 'r2', name: 'Ben Sample', section: 'Open', amount: 12.5, method: 'door', withdrawn: true },
  { registrationId: 'r3', name: 'Hal Example', section: 'Open', amount: null, method: 'door', withdrawn: false },
]
const ON = { cancelledAt: null, refunds: { lines: LINES, totals: { card: 30, door: 12.5 } }, emailCount: 4, noEmail: ['Walt Example'] }
const OFF = { ...ON, cancelledAt: '2026-10-20 14:05:00' }

beforeEach(() => {
  flags.cancelEvent = true
  for (const fn of Object.values(api)) if (fn !== api.getMe) fn.mockReset()
  api.getEventCancel.mockResolvedValue(ON)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

async function openDetails({ role = 'member', directs = true, event = {} }: { role?: string; directs?: boolean; event?: Record<string, unknown> } = {}) {
  api.adminGetTournamentManage.mockResolvedValue(manageAnswer(event))
  const member = { id: 'me', role, club_id: null }
  const auth = { user: { id: 'me' }, member, session: null, role, loading: false, directedTournamentIds: directs ? ['t1'] : [] } as unknown as AuthContextValue
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={['/admin/tournaments/t1?tab=details']}>
        <Routes><Route path="/admin/tournaments/:id" element={<TournamentManagePage />} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  await screen.findByRole('button', { name: 'Save details' })
}

const card = (name = 'Cancel event') => screen.getByRole('region', { name })
const cancelButton = () => within(card()).getByRole('button', { name: 'Cancel event and email entrants' }) as HTMLButtonElement
const typeName = (value: string) => fireEvent.change(within(card()).getByLabelText(/to confirm/), { target: { value } })

describe('"Cancel event" on the Details tab', () => {
  it('is not drawn while the switch is off, and nothing is asked of the server', async () => {
    flags.cancelEvent = false
    await openDetails()
    expect(screen.queryByRole('region', { name: 'Cancel event' })).toBeNull()
    expect(screen.queryByText('Cancel event and email entrants')).toBeNull()
    expect(api.getEventCancel).not.toHaveBeenCalled()
  })

  it('says what will happen: who is emailed, who must be told in person and how many fees to refund, and that nothing is deleted', async () => {
    await openDetails()
    await within(card()).findByText('4 people will be emailed.')
    expect(within(card()).getByText('1 walk-in player has no email address and must be told in person.')).toBeTruthy()
    expect(within(card()).getByText('3 paid entries to refund by hand.')).toBeTruthy()
    expect(within(card()).getByText(/Nothing is deleted and no money moves/)).toBeTruthy()
    expect(api.getEventCancel).toHaveBeenCalledWith('t1')
  })

  it('keeps its button off until the event\'s name is typed exactly', async () => {
    await openDetails()
    expect(cancelButton().disabled).toBe(true)
    for (const wrong of ['Example', 'example open', 'Example Open 2']) {
      typeName(wrong)
      expect(cancelButton().disabled).toBe(true)
    }
    typeName(` ${NAME} `)
    expect(cancelButton().disabled).toBe(false)
    expect(cancelButton().className.split(/\s+/)).toContain('min-h-11')
  })

  it('cancels once with the name and the note, then shows the email\'s result and the fees to refund', async () => {
    await openDetails()
    api.cancelEvent.mockResolvedValue({ ...OFF, email: { total: 4, sent: 4, failed: 0, left: 0, words: 'Sent to 4.' }, emailProblem: null })
    api.adminGetTournamentManage.mockResolvedValue(manageAnswer({ cancelled_at: OFF.cancelledAt, registration_status: 'closed' }))
    typeName(NAME)
    fireEvent.change(within(card()).getByLabelText('Note for the email (optional)'), { target: { value: '  The hall is closed.  ' } })
    fireEvent.click(cancelButton())
    await waitFor(() => expect(api.cancelEvent).toHaveBeenCalledWith('t1', { confirmName: NAME, note: 'The hall is closed.' }))
    expect(api.cancelEvent).toHaveBeenCalledTimes(1)
    const done = await screen.findByRole('region', { name: 'This event is cancelled' })
    expect(within(done).getByText('The entrants were emailed. Sent to 4.')).toBeTruthy()
    expect(within(done).getByText(/Nothing was deleted/)).toBeTruthy()
    expect(within(done).getByText('Walt Example', { exact: false })).toBeTruthy()
    const rows = within(within(done).getByRole('list', { name: 'Entry fees to refund' })).getAllByRole('listitem').map((li) => li.textContent)
    expect(rows).toEqual([
      'Ada ExampleOpen · Card$30',
      'Ben SampleOpen · Cash or check · Withdrew earlier$12.50',
      'Hal ExampleOpen · Cash or checkAmount not recorded',
    ])
    expect(within(done).getByText(/By card:/).textContent).toBe('By card: $30 · Cash or check: $12.50')
    // The page read the event again, and its header says so.
    await waitFor(() => expect(api.adminGetTournamentManage).toHaveBeenCalledTimes(2))
    expect(await screen.findByText('Cancelled')).toBeTruthy()
    // Cancelled is the one status: nothing about registration stands beside it.
    expect(screen.queryByText(/^Reg:/)).toBeNull()
  })

  it('sends no note when the box is empty', async () => {
    await openDetails()
    api.cancelEvent.mockResolvedValue({ ...OFF, email: null, emailProblem: null })
    typeName(NAME)
    fireEvent.click(cancelButton())
    await waitFor(() => expect(api.cancelEvent).toHaveBeenCalledWith('t1', { confirmName: NAME }))
  })

  it('says so when the email did not start, and that the event is cancelled all the same', async () => {
    await openDetails()
    api.cancelEvent.mockResolvedValue({ ...OFF, email: null, emailProblem: 'You have sent this event\'s entrants five emails today.' })
    typeName(NAME)
    fireEvent.click(cancelButton())
    const done = await screen.findByRole('region', { name: 'This event is cancelled' })
    expect(within(done).getByRole('alert').textContent).toBe('The event is cancelled, but the email to the entrants did not start: You have sent this event\'s entrants five emails today. Send it from the Email tab.')
  })

  it('says the server\'s refusal on the card, keeps what was typed and cancels nothing', async () => {
    await openDetails()
    api.cancelEvent.mockRejectedValue(new Error('An email to this event\'s entrants is still going out. Wait a few minutes, then cancel the event.'))
    typeName(NAME)
    fireEvent.click(cancelButton())
    expect((await within(card()).findByRole('alert')).textContent).toContain('still going out')
    expect((within(card()).getByLabelText(/to confirm/) as HTMLInputElement).value).toBe(NAME)
    expect(screen.queryByRole('region', { name: 'This event is cancelled' })).toBeNull()
    await waitFor(() => expect(cancelButton().disabled).toBe(false))
  })

  it('refuses a note over the limit on the page, before anything is sent', async () => {
    await openDetails()
    typeName(NAME)
    fireEvent.change(within(card()).getByLabelText('Note for the email (optional)'), { target: { value: 'x'.repeat(CANCEL_NOTE_MAX + 1) } })
    expect(cancelButton().disabled).toBe(true)
    expect(within(card()).getByText(`Keep the note to ${CANCEL_NOTE_MAX} characters or fewer. It is ${CANCEL_NOTE_MAX + 1} now.`)).toBeTruthy()
    fireEvent.click(cancelButton())
    expect(api.cancelEvent).not.toHaveBeenCalled()
  })

  it('tells an LCA admin how to refund and links the payments page; tells a director who refunds', async () => {
    api.getEventCancel.mockResolvedValue(OFF)
    await openDetails({ event: { cancelled_at: OFF.cancelledAt } })
    const done = await screen.findByRole('region', { name: 'This event is cancelled' })
    await within(done).findByRole('list', { name: 'Entry fees to refund' })
    expect(within(done).getByText(/An LCA admin refunds card payments/)).toBeTruthy()
    expect(within(done).queryByRole('link', { name: 'Card payments to check' })).toBeNull()
    cleanup()
    await openDetails({ role: 'lca_admin', event: { cancelled_at: OFF.cancelledAt } })
    const forAdmin = await screen.findByRole('region', { name: 'This event is cancelled' })
    await within(forAdmin).findByRole('list', { name: 'Entry fees to refund' })
    expect(within(forAdmin).getByText(/Refund card payments in the Stripe dashboard/)).toBeTruthy()
    expect(within(forAdmin).getByRole('link', { name: 'Card payments to check' }).getAttribute('href')).toBe('/admin/payments')
  })

  it('says there is nothing to refund when no fee was paid', async () => {
    api.getEventCancel.mockResolvedValue({ ...OFF, refunds: { lines: [], totals: { card: 0, door: 0 } }, noEmail: [] })
    await openDetails({ event: { cancelled_at: OFF.cancelledAt } })
    const done = await screen.findByRole('region', { name: 'This event is cancelled' })
    expect(await within(done).findByText('No entry fee was paid for this event, so there is nothing to refund.')).toBeTruthy()
  })

  it('restores a cancelled event only after a yes, and sends nothing on a no', async () => {
    api.getEventCancel.mockResolvedValue(OFF)
    await openDetails({ event: { cancelled_at: OFF.cancelledAt } })
    const done = await screen.findByRole('region', { name: 'This event is cancelled' })
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
    fireEvent.click(within(done).getByRole('button', { name: 'Restore event' }))
    expect(ask).toHaveBeenCalledWith(`Restore ${NAME}? It will no longer show as cancelled. Registration stays closed until you open it, and nobody is emailed.`)
    expect(api.restoreEvent).not.toHaveBeenCalled()
    ask.mockReturnValue(true)
    api.restoreEvent.mockResolvedValue(ON)
    api.adminGetTournamentManage.mockResolvedValue(manageAnswer({ registration_status: 'closed' }))
    fireEvent.click(within(done).getByRole('button', { name: 'Restore event' }))
    await waitFor(() => expect(api.restoreEvent).toHaveBeenCalledWith('t1'))
    expect(await screen.findByRole('region', { name: 'Cancel event' })).toBeTruthy()
    expect(api.cancelEvent).not.toHaveBeenCalled()
  })

  it('offers no cancel for a finished event', async () => {
    await openDetails({ event: { status: 'completed' } })
    expect(within(card()).getByText('This event is finished, so it cannot be cancelled.')).toBeTruthy()
    expect(within(card()).queryByRole('button', { name: 'Cancel event and email entrants' })).toBeNull()
  })

  it('lets a view-only visitor press nothing', async () => {
    await openDetails({ role: 'lca_observer', directs: false })
    typeName(NAME)
    expect(cancelButton().matches(':disabled')).toBe(true)
  })
})
