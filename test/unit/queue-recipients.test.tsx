// @vitest-environment jsdom
//
// "Morning email" on the Needs attention page (src/areas/admin/components/QueueRecipients.tsx), drawn from made-up data with its reads
// and saves given: LCA admins are said to be always included and have nothing to remove; more are added by role, by board seat and by
// picking a member found by name, never by typing an address; each change is saved at once, as the whole list; a refusal is read
// out and nothing changes. Every control is at least 44 pixels (a class), and the added people each have a named Remove button.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueueRecipients } from '@/areas/admin/components/QueueRecipients'
import type { QueueRecipientsChange, QueueRecipientsResponse } from '@/areas/admin/queueRecipientsApi'

vi.mock('@/areas/admin/useMemberSearch', async () => {
  const real = await vi.importActual<typeof import('@/areas/admin/useMemberSearch')>('@/areas/admin/useMemberSearch')
  return {
    ...real,
    useMemberSearch: (typed: string, options: { exclude?: readonly string[] } = {}) => ({
      matches: typed.trim().length >= 2 ? [{ id: 'm-pat', full_name: 'Pat Picked', email: 'pat@example.org' }].filter((m) => !(options.exclude ?? []).includes(m.id)) : [],
      searched: typed.trim().toLowerCase(), failed: false, refused: false, tooMany: false,
    }),
  }
})

afterEach(cleanup)

const OPTIONS = {
  roles: [{ value: 'lca_officer', label: 'LCA Officers' }, { value: 'lca_observer', label: 'LCA Observers' }],
  seats: [{ slug: 'president', label: 'President' }, { slug: 'treasurer', label: 'Treasurer' }],
}
const EMPTY: QueueRecipientsResponse = { admins: 2, people: 2, roles: [], seats: [], members: [], options: OPTIONS }

/** A panel over an in-memory list, that records each change it is asked to save. */
function draw(start: QueueRecipientsResponse = EMPTY, fail?: string) {
  let state = start
  const saved: QueueRecipientsChange[] = []
  const load = vi.fn(async () => state)
  const save = vi.fn(async (change: QueueRecipientsChange) => {
    if (fail) throw new Error(fail)
    saved.push(change)
    state = {
      ...state,
      roles: OPTIONS.roles.filter((r) => change.roles.includes(r.value)),
      seats: OPTIONS.seats.filter((s) => change.seats.includes(s.slug)),
      members: change.members.map((id) => ({ id, name: state.members.find((m) => m.id === id)?.name ?? 'Pat Picked' })),
    }
    state.people = state.admins + state.roles.length + state.seats.length + state.members.length
    return state
  })
  render(<QueueRecipients load={load} save={save} />)
  return { saved, save }
}

describe('Morning email', () => {
  it('says LCA admins always get it, with nothing to remove for them, and lists nobody else yet', async () => {
    draw()
    expect(await screen.findByText(/LCA admins always get it \(2\) and cannot be taken off the list\. It goes to 2 people now\./)).toBeTruthy()
    expect(screen.getByText('Nobody else yet.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Remove/ })).toBeNull()
  })

  it('has no box to type an address into: a role and a seat are chosen, a member is searched by name', async () => {
    draw()
    await screen.findByText('Nobody else yet.')
    expect(document.querySelectorAll('input[type="email"]')).toHaveLength(0)
    expect(screen.getByLabelText('By role').tagName).toBe('SELECT')
    expect(screen.getByLabelText('By board seat').tagName).toBe('SELECT')
    expect(screen.getByLabelText('A member, by name').getAttribute('type')).toBe('search')
    // An LCA admin is not among the roles that can be added.
    expect(within(screen.getByLabelText('By role')).queryByText(/LCA Admin/)).toBeNull()
  })

  it('adds a role and a board seat, each saved at once as the whole list, and says so', async () => {
    const { saved } = draw()
    await screen.findByText('Nobody else yet.')
    fireEvent.change(screen.getByLabelText('By role'), { target: { value: 'lca_observer' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add role' }))
    expect(await screen.findByText('LCA Observers added.')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('By board seat'), { target: { value: 'treasurer' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add seat' }))
    expect(await screen.findByText('Treasurer added.')).toBeTruthy()
    expect(saved).toEqual([{ roles: ['lca_observer'], seats: [], members: [] }, { roles: ['lca_observer'], seats: ['treasurer'], members: [] }])
    expect(screen.getByText(/It goes to 4 people now\./)).toBeTruthy()
    // The added ones are gone from the choices.
    expect(within(screen.getByLabelText('By role')).queryByRole('option', { name: 'LCA Observers' })).toBeNull()
  })

  it('adds a member picked from the search by name, and takes one off by a button named for them', async () => {
    const { saved } = draw()
    await screen.findByText('Nobody else yet.')
    fireEvent.change(screen.getByLabelText('A member, by name'), { target: { value: 'pat' } })
    fireEvent.click(await screen.findByRole('button', { name: /Pat Picked/ }))
    expect(await screen.findByText('Pat Picked added.')).toBeTruthy()
    expect(saved.at(-1)).toEqual({ roles: [], seats: [], members: ['m-pat'] })
    const remove = screen.getByRole('button', { name: 'Remove Pat Picked' })
    expect(remove.className).toContain('size-11')
    fireEvent.click(remove)
    expect(await screen.findByText('Pat Picked removed.')).toBeTruthy()
    expect(saved.at(-1)).toEqual({ roles: [], seats: [], members: [] })
    expect(screen.getByText('Nobody else yet.')).toBeTruthy()
  })

  it('reads out a refusal, keeps what was shown and does not say it was saved', async () => {
    draw({ ...EMPTY, roles: [OPTIONS.roles[0]], people: 3 }, 'One of the chosen board seats was not found.')
    fireEvent.click(await screen.findByRole('button', { name: 'Remove LCA Officers' }))
    expect((await screen.findByRole('alert')).textContent).toBe('One of the chosen board seats was not found.')
    expect(screen.getByRole('button', { name: 'Remove LCA Officers' })).toBeTruthy()
    await waitFor(() => expect(screen.queryByText(/removed\./)).toBeNull())
  })

  it('gives every button and field a height of 44 pixels', async () => {
    draw({ ...EMPTY, roles: [OPTIONS.roles[0]], people: 3 })
    await screen.findByText(/It goes to 3 people now/)
    for (const el of [...document.querySelectorAll('button, select, input')]) {
      expect(el.className, el.outerHTML.slice(0, 80)).toMatch(/min-h-11|size-11/)
    }
  })
})
