// @vitest-environment jsdom
//
// Which picker Group email's "Specific people" step draws (src/pages/AdminEmailPage.tsx), decided in one place,
// peopleSearchOn in src/areas/admin/mail/mailTabs.ts. With mailOnePage off, as it ships, the page is today's: members
// found by name or email through the member list's own search (adminFindMembers), matches with their addresses, a
// typed address that is a member's own looked up and added as that member, and "No account" on one that is no
// member's; the names-only search is never asked. With it on, the names-only search picker: members found by name with
// no address, a typed address kept as typed, and who it goes to said in words, with no exact number claimed. Calls are answered through the mocked '@/lib/api'. Every name and
// address here is made up.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { AuthContext } from '@/contexts/auth-context'

const flags = vi.hoisted(() => ({ mailOnePage: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: { ...real.FEATURES, mailLists: false, get mailOnePage() { return flags.mailOnePage } } }
})
vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'sample-session-token' } } }) } },
}))
const api = vi.hoisted(() => ({
  adminFindMembers: vi.fn(),
  searchMailPeople: vi.fn(),
  getCampaigns: vi.fn(),
}))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))
vi.mock('@/areas/governance/components/RichTextEditor', async () => {
  const { createElement } = await import('react')
  return { RichTextEditor: ({ content }: { content: string }) => createElement('textarea', { 'aria-label': 'Message', value: content, readOnly: true }) }
})

const { AdminEmailPage } = await import('@/pages/AdminEmailPage')
const { peopleSearchOn } = await import('@/areas/admin/mail/mailTabs')

const wait = (ms = 30) => act(async () => new Promise((resolve) => setTimeout(resolve, ms)))
const AUTH = { role: 'lca_admin', seats: [], assuranceLevel: 'aal2', member: { id: 'member-sample', email: 'sender@example.org' }, user: { id: 'member-sample' } } as unknown as AuthContextValue
const MEMBERS = [{ id: 'member-two', full_name: 'Player Two', email: 'player.two@example.org', uscf_id: null, membership_status: 'active', membership_expiry: null }]

async function choosePeople() {
  render(
    <MemoryRouter>
      <AuthContext.Provider value={AUTH}>
        <AdminEmailPage />
      </AuthContext.Provider>
    </MemoryRouter>,
  )
  await wait()
  fireEvent.click(screen.getByRole('button', { name: 'Choose people' }))
  return screen.getByPlaceholderText('Add a member by name, or type / paste email addresses…')
}

beforeEach(() => {
  api.adminFindMembers.mockReset().mockImplementation(async (find: { q?: string; emails?: readonly string[] }) => {
    const members = find.emails
      ? MEMBERS.filter((m) => find.emails?.includes(m.email))
      : MEMBERS.filter((m) => `${m.full_name} ${m.email}`.toLowerCase().includes((find.q ?? '').trim().toLowerCase()))
    return { members, total: members.length, all: MEMBERS.length, unclaimed: 0, nextOffset: null }
  })
  api.searchMailPeople.mockReset().mockResolvedValue({ people: [{ id: 'member-two', name: 'Player Two', hint: 'pl•••' }], more: false })
  api.getCampaigns.mockReset().mockResolvedValue([])
})
afterEach(() => {
  cleanup()
})

describe('the one place it is decided', () => {
  it('is the one Email page\'s switch', () => {
    flags.mailOnePage = false
    expect(peopleSearchOn()).toBe(false)
    flags.mailOnePage = true
    expect(peopleSearchOn()).toBe(true)
  })
})

describe('with mailOnePage off, as it ships: today\'s picker', () => {
  beforeEach(() => {
    flags.mailOnePage = false
  })

  it('finds members through the member list\'s own search with their addresses, adds a member\'s typed address as that member, and marks one of no member "No account"', async () => {
    const box = await choosePeople()
    fireEvent.change(box, { target: { value: 'Player' } })
    expect(await screen.findByText('player.two@example.org')).toBeTruthy()
    fireEvent.change(box, { target: { value: 'player.two@example.org guest@example.org' } })
    fireEvent.click(screen.getByRole('button', { name: /^Add player\.two@example\.org, guest@example\.org/ }))
    await wait()
    // The member's own address became the member, with their address under the name; the other is "No account".
    expect(screen.getByRole('button', { name: 'Remove Player Two' })).toBeTruthy()
    expect(screen.getByText('player.two@example.org')).toBeTruthy()
    expect(screen.getByText('No account')).toBeTruthy()
    expect(screen.getByText(/This will email/).textContent).toBe('This will email 2 people.')
    await wait(300)
    expect(api.searchMailPeople).not.toHaveBeenCalled()
  })
})

describe('with mailOnePage on: the names-only search picker', () => {
  beforeEach(() => {
    flags.mailOnePage = true
  })

  it('reads no member list, finds members by name with a same-name hint and no address, keeps a typed address as typed, and claims no exact number', async () => {
    const box = await choosePeople()
    fireEvent.change(box, { target: { value: 'Player' } })
    fireEvent.click(await screen.findByRole('button', { name: /Player Two/ }))
    expect(api.searchMailPeople).toHaveBeenCalledWith('Player', { limit: 6 })
    expect(screen.getByText('pl•••')).toBeTruthy()
    expect(document.body.textContent).not.toContain('player.two@')
    fireEvent.change(box, { target: { value: 'guest@example.org' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add guest@example.org' }))
    expect(screen.getByText('Typed address')).toBeTruthy()
    expect(screen.getByText(/This will email/).textContent).toBe('This will email 1 member picked by name and 1 typed address. Anyone on the list twice gets it once.')
    // The member list's own search, the switch-off picker's, is never asked.
    await wait(300)
    expect(api.adminFindMembers).not.toHaveBeenCalled()
  })

  it('keeps each member picked by name, though none comes with an address, and says who in words', async () => {
    api.searchMailPeople.mockResolvedValue({
      people: [{ id: 'member-two', name: 'Player Two' }, { id: 'member-three', name: 'Player Three' }],
      more: false,
    })
    const box = await choosePeople()
    fireEvent.change(box, { target: { value: 'Player' } })
    fireEvent.click(await screen.findByRole('button', { name: /Player Two/ }))
    fireEvent.change(box, { target: { value: 'Player' } })
    fireEvent.click(await screen.findByRole('button', { name: /Player Three/ }))
    expect(screen.getByRole('button', { name: 'Remove Player Two' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Remove Player Three' })).toBeTruthy()
    // Two members of one household would get one copy, which the names-only search cannot see: no number of people.
    expect(screen.getByText(/This will email/).textContent).toBe('This will email 2 members picked by name.')
  })
})
