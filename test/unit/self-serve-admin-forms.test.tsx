// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi, beforeEach } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

const user = {
  type: async (el: HTMLElement, v: string) => { fireEvent.change(el, { target: { value: v } }) },
  click: async (el: HTMLElement) => { fireEvent.click(el) },
  selectOptions: async (el: HTMLElement, v: string) => { fireEvent.change(el, { target: { value: v } }) },
}

const api = vi.hoisted(() => ({
  listManualEvents: vi.fn(), addManualEvent: vi.fn(), saveManualEvent: vi.fn(), removeManualEvent: vi.fn(),
  listMergeGroups: vi.fn(), markNotSame: vi.fn(), inviteMember: vi.fn(),
}))
vi.mock('@/areas/admin/selfServeApi', async () => {
  class FieldError extends Error { errors: unknown; constructor(m: string, e: unknown) { super(m); this.errors = e } }
  return { ...api, FieldError }
})

import { ManualEventsPanel } from '@/areas/admin/components/ManualEventsPanel'
import { InviteMemberForm } from '@/areas/admin/components/InviteMemberForm'

afterEach(cleanup)
beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset())
  api.listManualEvents.mockResolvedValue({ events: [], scope: { kind: 'all' } })
  api.listMergeGroups.mockResolvedValue({ groups: [], overrides: [] })
})

describe('ManualEventsPanel', () => {
  it('shows empty states, labels every field, and says what is wrong without calling the server', async () => {
    render(<ManualEventsPanel isAdmin />)
    expect(await screen.findByText(/No tournaments added by hand yet/)).toBeTruthy()
    expect(await screen.findByText(/No events are merged right now/)).toBeTruthy()
    for (const label of [/Tournament title/, /Start date/, /City/, /State/, /Organizer/, /Link to the event page/, /Venue/, /Rating system/, /Eligibility/, /Contact/]) {
      expect(screen.getByLabelText(label)).toBeTruthy()
    }
    await user.click(screen.getByRole('button', { name: 'Add tournament' }))
    expect(api.addManualEvent).not.toHaveBeenCalled()
    expect((await screen.findByRole('alert')).textContent).toMatch(/Some fields need attention/)
    expect(screen.getByLabelText(/Tournament title/).getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByText('Enter the tournament title.')).toBeTruthy()
  })

  it('adds an event with a valid form', async () => {
    api.addManualEvent.mockResolvedValue({ event: { id: 'manual-1' } })
    render(<ManualEventsPanel isAdmin={false} />)
    await screen.findByText(/No tournaments added by hand yet/)
    expect(screen.queryByText(/Events shown as one card/)).toBeNull()
    await user.type(screen.getByLabelText(/Tournament title/), 'Bayou Open')
    await user.type(screen.getByLabelText(/Start date/), '2027-03-06')
    await user.type(screen.getByLabelText(/City/), 'Lafayette')
    await user.type(screen.getByLabelText(/State/), 'la')
    await user.type(screen.getByLabelText(/Organizer/), 'Club')
    await user.type(screen.getByLabelText(/Link to the event page/), 'https://example.org/x')
    await user.click(screen.getByRole('button', { name: 'Add tournament' }))
    await waitFor(() => expect(api.addManualEvent).toHaveBeenCalledTimes(1))
    expect(api.addManualEvent.mock.calls[0][0]).toMatchObject({ name: 'Bayou Open', state: 'LA' })
    expect((await screen.findByRole('status')).textContent).toMatch(/Added/)
  })

  it('splits a merged event with a named button', async () => {
    api.listMergeGroups.mockResolvedValue({ groups: [{
      kept: { id: 'ch-1', name: 'Open', start_date: '2027-05-01', city: null, state: 'LA', origin: 'feed' },
      merged: [{ id: 'manual-1', name: 'Annual Open', start_date: '2027-05-03', city: null, state: 'LA', origin: 'manual' }],
    }], overrides: [] })
    api.markNotSame.mockResolvedValue({ ok: true })
    render(<ManualEventsPanel isAdmin />)
    await user.click(await screen.findByRole('button', { name: /Not the same event: Annual Open and Open/ }))
    expect(api.markNotSame).toHaveBeenCalledWith('ch-1', 'manual-1')
  })
})

describe('InviteMemberForm', () => {
  it('asks for a club only for a club rep and checks the form first', async () => {
    render(<InviteMemberForm clubs={[{ id: 'c1', name: 'Bayou Club' }]} />)
    expect(screen.queryByLabelText(/^Club/)).toBeNull()
    await user.selectOptions(screen.getByLabelText('Role'), 'club_rep')
    expect(screen.getByLabelText(/^Club/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Send invitation' }))
    expect(api.inviteMember).not.toHaveBeenCalled()
    expect(screen.getByText('Enter the member’s name.')).toBeTruthy()
    expect(screen.getByText('Choose the club this person represents.')).toBeTruthy()
  })

  it('sends the invitation and says so', async () => {
    api.inviteMember.mockResolvedValue({ member: { id: 'm1', fullName: 'Pat Example', role: 'member' }, emailSent: true })
    render(<InviteMemberForm clubs={[]} />)
    await user.type(screen.getByLabelText(/^Name/), 'Pat Example')
    await user.type(screen.getByLabelText(/^Email address/), 'pat@example.org')
    await user.click(screen.getByRole('button', { name: 'Send invitation' }))
    await waitFor(() => expect(api.inviteMember).toHaveBeenCalledTimes(1))
    expect((await screen.findByRole('status')).textContent).toBe('Invitation sent to Pat Example.')
  })

  it('says plainly when the email could not be sent', async () => {
    api.inviteMember.mockResolvedValue({ member: { id: 'm1', fullName: 'Pat Example', role: 'member' }, emailSent: false })
    render(<InviteMemberForm clubs={[]} />)
    await user.type(screen.getByLabelText(/^Name/), 'Pat Example')
    await user.type(screen.getByLabelText(/^Email address/), 'pat@example.org')
    await user.click(screen.getByRole('button', { name: 'Send invitation' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/email could not be sent/)
  })
})
