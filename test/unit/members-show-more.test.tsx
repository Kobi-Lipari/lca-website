// @vitest-environment jsdom
// test/unit/members-show-more.test.tsx
// The Members tab and the Workspace lookup read a page at a time (useMembersPage, the paging plan's third part), and
// MembersTable draws it: the heading's words from the server's counts, a "Show more" button that says how many are
// left, held and reading "Loading…" while the next page is on its way, with the focus kept on it and moved to the first
// new row once none are left; a search asked a quarter of a second after the last key, with an answer to older words
// dropped; and a change put in place that takes a row out of the list moves the counts and where the next page starts.
// Every name and address is made up.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiAdminMember } from '@/lib/api'
import { PAST_MEMBER_NAME } from '@domain/members/pastMember'
import { findMembersIn } from './helpers/membersPage'

const flags = vi.hoisted(() => ({ memberImport: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: { ...real.FEATURES, get memberImport() { return flags.memberImport } } }
})
const api = vi.hoisted(() => ({ adminFindMembers: vi.fn() }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { useMembersPage, MEMBERS_SEARCH_WAIT_MS } = await import('@/areas/admin/useMembersPage')
const { MembersTable } = await import('@/areas/admin/components/MembersTable')

/** 250 made-up players by name: every third one's membership has run out, and two have no name yet. */
const PLAYERS: ApiAdminMember[] = Array.from({ length: 250 }, (_, i) => {
  const n = String(i + 1).padStart(3, '0')
  return {
    id: `m-${n}`,
    full_name: i === 40 || i === 41 ? PAST_MEMBER_NAME : `Player ${n}`,
    email: `player-${n}@example.org`,
    uscf_id: i === 120 ? '30120120' : null,
    membership_status: i % 3 === 2 ? 'expired' : 'active',
    membership_expiry: null,
  }
})
const ACTIVE = PLAYERS.filter((m) => m.membership_status === 'active').length

/** The members the stand-in server holds; a change made on the page is made here too, as the real server makes it. */
let served: ApiAdminMember[] = []

/** A change to one member, on the server and then put in place on the page, as the Members tab does. */
type Change = (m: ApiAdminMember) => ApiAdminMember | null
const CHANGES: Record<string, { id: string; change: Change }> = {
  'Sample change': { id: 'm-001', change: (m) => ({ ...m, membership_status: 'expired' }) },
  'Sample rename': { id: 'm-001', change: (m) => ({ ...m, full_name: 'Zz Player 001' }) },
  'Sample delete': { id: 'm-002', change: () => null },
  'Sample second change': { id: 'm-004', change: (m) => ({ ...m, membership_status: 'expired' }) },
}

/** The lookup as the Workspace draws it, with buttons that put a change in place as the Members tab does. */
function Lookup() {
  const list = useMembersPage()
  if (list.error) return <p>{list.error}</p>
  if (!list.asked) return <p role="status">Loading…</p>
  return (
    <>
      {Object.entries(CHANGES).map(([name, { id, change }]) => (
        <button
          key={name}
          type="button"
          onClick={() => {
            served = served.flatMap((m) => (m.id === id ? (change(m) ?? []) : [m]))
            list.update((rows) => rows.flatMap((m) => (m.id === id ? (change(m) ?? []) : [m])))
          }}
        >
          {name}
        </button>
      ))}
      <MembersTable members={list.rows} page={list} />
    </>
  )
}

/** Presses "Show more" until none are left, and gives the emails drawn, in order. */
async function readToTheEnd(): Promise<string[]> {
  for (let more = screen.queryByRole('button', { name: /^Show \d+ more/ }); more; more = screen.queryByRole('button', { name: /^Show \d+ more/ })) {
    const before = rows()
    fireEvent.click(more)
    await waitFor(() => expect(rows()).toBeGreaterThan(before))
  }
  return screen.getAllByText(/@example\.org$/).map((cell) => cell.textContent!)
}

/** The active members' emails the server holds, in its order by name. */
const activeOnServer = () => served.filter((m) => m.membership_status === 'active')
  .sort((a, b) => (a.full_name < b.full_name ? -1 : a.full_name > b.full_name ? 1 : a.id < b.id ? -1 : 1))
  .map((m) => m.email)

const heading = () => screen.getByRole('heading', { level: 2 }).textContent
const rows = () => screen.getAllByRole('row').length - 1
/** The words of "Show more" with this many left. */
const moreName = (left: number) => `Show ${Math.min(100, left)} more (${left} left)`
const asked = () => api.adminFindMembers.mock.calls.map(([a]) => a)

beforeEach(() => {
  flags.memberImport = false
  api.adminFindMembers.mockReset()
  served = PLAYERS.map((m) => ({ ...m }))
  api.adminFindMembers.mockImplementation((find: Parameters<ReturnType<typeof findMembersIn>>[0]) => findMembersIn(served)(find))
})
afterEach(() => cleanup())

describe('the Members tab, a page at a time', () => {
  it('draws the first 100 active members with the count of all of them, and says how many are left', async () => {
    render(<Lookup />)
    expect(await screen.findByText(`Members · ${ACTIVE} active`)).toBeTruthy()
    expect(asked()).toEqual([{ filter: 'active', limit: 100, offset: 0 }])
    expect(rows()).toBe(100)
    expect(screen.getByRole('button', { name: moreName(ACTIVE - 100) })).toBeTruthy()
  })

  it('says the heading\'s words from the server\'s counts for each filter, and with memberImport on', async () => {
    flags.memberImport = true
    render(<Lookup />)
    await screen.findByText(`Members · ${ACTIVE} active`)
    fireEvent.click(screen.getByRole('button', { name: 'All members' }))
    await waitFor(() => expect(heading()).toBe('Members · 250 total, of which 2 with no name yet'))
    expect(screen.getByRole('button', { name: 'Show 100 more (150 left)' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'No name yet' }))
    await waitFor(() => expect(heading()).toBe('Members · 2 with no name yet'))
    expect(rows()).toBe(2)
    expect(screen.queryByRole('button', { name: /^Show \d+ more/ })).toBeNull()
  })

  it('asks for a search a quarter of a second after the last key, over every member, and drops an older answer', async () => {
    render(<Lookup />)
    await screen.findByText(`Members · ${ACTIVE} active`)
    const box = screen.getByPlaceholderText('Search name, email, US Chess ID…')
    // The answer to "Player 1" is held until after "Player 12" is answered.
    let answerOlder!: () => void
    const real = api.adminFindMembers.getMockImplementation()!
    api.adminFindMembers.mockImplementationOnce((find: Parameters<typeof real>[0]) => new Promise((resolve) => { answerOlder = () => resolve(real(find)) }))
    fireEvent.change(box, { target: { value: 'Player 1' } })
    expect(asked()).toHaveLength(1)
    await waitFor(() => expect(asked()).toHaveLength(2), { timeout: MEMBERS_SEARCH_WAIT_MS * 4 })
    expect(asked()[1]).toEqual({ q: 'player 1', limit: 100, offset: 0 })
    fireEvent.change(box, { target: { value: 'Player 12' } })
    await waitFor(() => expect(heading()).toBe('Members · 10 matches of 250'))
    await act(async () => answerOlder())
    expect(heading()).toBe('Members · 10 matches of 250')
    // A US Chess ID is found, past the first page, and words with no match are said as typed once answered.
    fireEvent.change(box, { target: { value: '30120120' } })
    await waitFor(() => expect(heading()).toBe('Members · 1 match of 250'))
    fireEvent.change(box, { target: { value: 'Nobody Here' } })
    expect(screen.queryByText('No members match "Nobody Here".')).toBeNull()
    expect(await screen.findByText('No members match "Nobody Here".')).toBeTruthy()
  })

  it('holds "Show more" while the next page loads, keeps the focus on it, and moves it to the first new row at the end', async () => {
    render(<Lookup />)
    await screen.findByText(`Members · ${ACTIVE} active`)
    let answerPage!: () => void
    const real = api.adminFindMembers.getMockImplementation()!
    api.adminFindMembers.mockImplementationOnce((find: Parameters<typeof real>[0]) => new Promise((resolve) => { answerPage = () => resolve(real(find)) }))
    const more = screen.getByRole('button', { name: moreName(ACTIVE - 100) })
    more.focus()
    fireEvent.click(more)
    const loading = await screen.findByRole('button', { name: 'Loading…' })
    expect(loading).toBe(more)
    expect(loading.getAttribute('aria-disabled')).toBe('true')
    expect(document.activeElement).toBe(more)
    // A second press while it loads asks nothing more.
    fireEvent.click(loading)
    expect(asked()).toHaveLength(2)
    await act(async () => answerPage())
    expect(rows()).toBe(ACTIVE)
    expect(asked()[1]).toEqual({ filter: 'active', limit: 100, offset: 100 })
    expect(screen.queryByRole('button', { name: /^Show \d+ more/ })).toBeNull()
    const firstNew = PLAYERS.filter((m) => m.membership_status === 'active')[100]
    await waitFor(() => expect(document.activeElement?.id).toBe(`member-row-${firstNew.id}`))
    // The rows of the first page are drawn as before, with nothing to take the focus.
    expect(screen.getByText('player-001@example.org').closest('tr')?.hasAttribute('tabindex')).toBe(false)
  })

  it('keeps the focus on "Show more" while pages are left, and says in words when one could not be read', async () => {
    flags.memberImport = true
    render(<Lookup />)
    await screen.findByText(`Members · ${ACTIVE} active`)
    fireEvent.click(screen.getByRole('button', { name: 'All members' }))
    const more = await screen.findByRole('button', { name: 'Show 100 more (150 left)' })
    more.focus()
    fireEvent.click(more)
    expect(await screen.findByRole('button', { name: 'Show 50 more (50 left)' })).toBe(more)
    expect(document.activeElement).toBe(more)
    api.adminFindMembers.mockRejectedValueOnce(new Error('More members could not be loaded. Try again.'))
    fireEvent.click(more)
    expect((await screen.findByRole('alert')).textContent).toBe('More members could not be loaded. Try again.')
    expect(screen.getByRole('button', { name: 'Show 50 more (50 left)' })).toBe(more)
  })

  it('takes a row a change moves out of the filter off the list, counts one fewer, and skips nobody after it', async () => {
    render(<Lookup />)
    await screen.findByText(`Members · ${ACTIVE} active`)
    fireEvent.click(screen.getByRole('button', { name: 'Sample change' }))
    expect(heading()).toBe(`Members · ${ACTIVE - 1} active`)
    expect(screen.queryByText('player-001@example.org')).toBeNull()
    // The counts are read again in the background, and agree.
    await waitFor(() => expect(asked()).toContainEqual({ filter: 'active', limit: 1, offset: 0 }))
    expect(heading()).toBe(`Members · ${ACTIVE - 1} active`)
    fireEvent.click(screen.getByRole('button', { name: moreName(ACTIVE - 100) }))
    await waitFor(() => expect(asked().at(-1)).toEqual({ filter: 'active', limit: 100, offset: 99 }))
    expect(await readToTheEnd()).toEqual(activeOnServer())
  })

  it('skips nobody after a rename moves a row past the rows read, and shows it once', async () => {
    render(<Lookup />)
    await screen.findByText(`Members · ${ACTIVE} active`)
    fireEvent.click(screen.getByRole('button', { name: 'Sample rename' }))
    expect(heading()).toBe(`Members · ${ACTIVE} active`)
    const drawn = await readToTheEnd()
    expect(new Set(drawn)).toEqual(new Set(activeOnServer()))
    expect(drawn).toHaveLength(ACTIVE)
  })

  it('reads the next page again from its new start when a change is put in place while it is on its way', async () => {
    render(<Lookup />)
    await screen.findByText(`Members · ${ACTIVE} active`)
    let answerPage!: () => void
    const real = api.adminFindMembers.getMockImplementation()!
    api.adminFindMembers.mockImplementationOnce((find: Parameters<typeof real>[0]) => new Promise((resolve) => { answerPage = () => resolve(real(find)) }))
    fireEvent.click(screen.getByRole('button', { name: moreName(ACTIVE - 100) }))
    await screen.findByRole('button', { name: 'Loading…' })
    fireEvent.click(screen.getByRole('button', { name: 'Sample delete' }))
    await act(async () => answerPage())
    await waitFor(() => expect(rows()).toBe(ACTIVE - 1))
    expect(asked().filter((a) => a.limit === 100).map((a) => a.offset)).toEqual([0, 100, 99])
    expect(screen.getAllByText(/@example\.org$/).map((cell) => cell.textContent)).toEqual(activeOnServer())
  })

  it('drops counts read for an older change that come back after a newer one', async () => {
    render(<Lookup />)
    await screen.findByText(`Members · ${ACTIVE} active`)
    let answerOlder!: () => void
    const real = api.adminFindMembers.getMockImplementation()!
    // The counts read after the first change: held, and answered as the server stood before the second.
    api.adminFindMembers.mockImplementationOnce((find: Parameters<typeof real>[0]) => {
      const then = real(find)
      return new Promise((resolve) => { answerOlder = () => resolve(then) })
    })
    fireEvent.click(screen.getByRole('button', { name: 'Sample change' }))
    fireEvent.click(screen.getByRole('button', { name: 'Sample second change' }))
    await waitFor(() => expect(asked().filter((a) => a.limit === 1)).toHaveLength(2))
    await waitFor(() => expect(heading()).toBe(`Members · ${ACTIVE - 2} active`))
    await act(async () => answerOlder())
    expect(heading()).toBe(`Members · ${ACTIVE - 2} active`)
  })
})
