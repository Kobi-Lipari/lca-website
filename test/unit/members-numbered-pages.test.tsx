// @vitest-environment jsdom
// test/unit/members-numbered-pages.test.tsx
// Admin's Members tab in numbered pages of 50 (useMembersPages and src/components/Pager.tsx): the count line, Previous,
// the page numbers with long runs shortened and Next, each link named, at least 44 pixels by its classes, and the current
// page marked; the page kept in the address with the search and filter, so a shared link, Back and a refresh land on
// the same page; a new search or filter goes back to page 1; one page of the server's answer asked at a time, never
// every row; and a change put in place that takes a row away reads the page again. Every name and address is made up.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiAdminMember } from '@/lib/api'
import { findMembersIn } from './helpers/membersPage'

const api = vi.hoisted(() => ({ adminFindMembers: vi.fn() }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { useMembersPages, MEMBERS_PAGE_SIZE } = await import('@/areas/admin/useMembersPages')
const { MembersTable } = await import('@/areas/admin/components/MembersTable')
const { Pager } = await import('@/components/Pager')

/** 1,203 made-up players by name; every fourth one's membership has run out. */
const PLAYERS: ApiAdminMember[] = Array.from({ length: 1203 }, (_, i) => {
  const n = String(i + 1).padStart(4, '0')
  return {
    id: `m-${n}`,
    full_name: `Player ${n}`,
    email: `player-${n}@example.org`,
    uscf_id: null,
    membership_status: i % 4 === 3 ? 'expired' : 'active',
    membership_expiry: null,
  }
})
const ACTIVE = PLAYERS.filter((m) => m.membership_status === 'active')

let served: ApiAdminMember[] = []

/** The address, drawn so a test can read it, and Back. */
function Where() {
  const where = useLocation()
  const navigate = useNavigate()
  return (
    <>
      <output data-testid="where">{`${where.pathname}${where.search}`}</output>
      <button type="button" onClick={() => navigate(-1)}>Sample back</button>
    </>
  )
}

/** The Members tab as Admin draws it, with a button that deletes the first row as the tab does. */
function Tab() {
  const list = useMembersPages()
  if (!list.asked) return <p role="status">Loading…</p>
  return (
    <>
      <button
        type="button"
        onClick={() => {
          const first = list.rows[0]
          served = served.filter((m) => m.id !== first.id)
          list.update((rows) => rows.filter((m) => m.id !== first.id))
        }}
      >
        Sample delete
      </button>
      <MembersTable members={list.rows} page={list} />
    </>
  )
}

function open(at = '/admin/members') {
  return render(
    <MemoryRouter initialEntries={[at]}>
      <Routes>
        <Route path="/admin/members" element={<><Tab /><Where /></>} />
      </Routes>
    </MemoryRouter>,
  )
}

const where = () => screen.getByTestId('where').textContent
/**
 * Lets the page asked for be answered and drawn, its effects run included. The read waits on a timer of no length and the
 * answer comes at once, so one turn of the timers inside act does it, however busy the machine is. A waitFor gives up after a
 * second by the clock, which a loaded machine can spend between drawing the page and running the effect that moves the focus.
 */
const answered = () => act(() => new Promise<void>((done) => { setTimeout(done, 0) }))
const pages = () => screen.getByRole('navigation', { name: 'Members pages' })
const countLine = () => document.querySelector('[data-slot="pager-count"]')?.textContent
const names = () => screen.getAllByText(/@example\.org$/).map((cell) => cell.textContent!.replace(/^player-|@example\.org$/g, ''))
const asked = () => api.adminFindMembers.mock.calls.map(([a]) => a)
/** The links' words in order, the current one in brackets and a gap as "…". */
const linkWords = () => [...pages().querySelectorAll('li')].map((li) => {
  const link = li.querySelector('a, [role="link"]')
  if (!link) return li.textContent
  const name = link.getAttribute('aria-label')!
  return link.getAttribute('aria-current') === 'page' ? `[${name}]` : name
}).join(' | ')

beforeEach(() => {
  api.adminFindMembers.mockReset()
  served = PLAYERS.map((m) => ({ ...m }))
  api.adminFindMembers.mockImplementation((find: Parameters<ReturnType<typeof findMembersIn>>[0]) => findMembersIn(served)(find))
})
afterEach(() => cleanup())

describe('the Pager on its own', () => {
  function pager(page: number, count: number, total = count * 50) {
    return render(
      <MemoryRouter>
        <Pager page={page} count={count} size={50} total={total} noun="members" one="member" label="Sample pages" hrefFor={(n) => (n === 1 ? '/list?q=sample' : `/list?q=sample&page=${n}`)} />
      </MemoryRouter>,
    )
  }

  it('names every link, marks the current page, and shortens long runs: 1 … 4 5 6 … 25', () => {
    pager(5, 25, 1203)
    const nav = screen.getByRole('navigation', { name: 'Sample pages' })
    const links = within(nav).getAllByRole('link')
    expect(links.map((l) => l.getAttribute('aria-label'))).toEqual(['Previous page', 'Page 1', 'Page 4', 'Page 5', 'Page 6', 'Page 25', 'Next page'])
    expect(within(nav).getByRole('link', { name: 'Page 5' }).getAttribute('aria-current')).toBe('page')
    expect(within(nav).getAllByRole('link').filter((l) => l.getAttribute('aria-current')).length).toBe(1)
    // The gaps are drawn and set aside from the names read out.
    expect(within(nav).getAllByText('…').every((g) => g.getAttribute('aria-hidden') === 'true')).toBe(true)
    expect(document.querySelector('[data-slot="pager-count"]')?.textContent).toBe('Showing 201 to 250 of 1,203 members')
  })

  it('links each page to its own address, with the rest of the query kept, and page 1 with no page at all', () => {
    pager(5, 25)
    const nav = screen.getByRole('navigation', { name: 'Sample pages' })
    expect(within(nav).getByRole('link', { name: 'Page 1' }).getAttribute('href')).toBe('/list?q=sample')
    expect(within(nav).getByRole('link', { name: 'Page 6' }).getAttribute('href')).toBe('/list?q=sample&page=6')
    expect(within(nav).getByRole('link', { name: 'Previous page' }).getAttribute('href')).toBe('/list?q=sample&page=4')
    expect(within(nav).getByRole('link', { name: 'Next page' }).getAttribute('href')).toBe('/list?q=sample&page=6')
  })

  it('holds Previous on the first page and Next on the last: named, out of the tab order, and no address', () => {
    pager(1, 3)
    let nav = screen.getByRole('navigation', { name: 'Sample pages' })
    const previous = within(nav).getByRole('link', { name: 'Previous page' })
    expect(previous.getAttribute('aria-disabled')).toBe('true')
    expect(previous.hasAttribute('href')).toBe(false)
    expect(previous.tabIndex).toBe(-1)
    cleanup()
    pager(3, 3)
    nav = screen.getByRole('navigation', { name: 'Sample pages' })
    const next = within(nav).getByRole('link', { name: 'Next page' })
    expect(next.getAttribute('aria-disabled')).toBe('true')
    expect(next.hasAttribute('href')).toBe(false)
  })

  it('makes every link and held control at least 44 pixels by its classes, and marks the current page by more than colour', () => {
    pager(5, 25)
    const nav = screen.getByRole('navigation', { name: 'Sample pages' })
    for (const link of within(nav).getAllByRole('link')) {
      expect(link.className, link.getAttribute('aria-label')!).toMatch(/\bmin-h-11\b/)
      expect(link.className, link.getAttribute('aria-label')!).toMatch(/\bmin-w-11\b/)
    }
    expect(within(nav).getByRole('link', { name: 'Page 5' }).className).toMatch(/\bunderline\b/)
  })

  it('puts the keyboard through the links in order, skipping the held one and the gaps', () => {
    pager(1, 25)
    const nav = screen.getByRole('navigation', { name: 'Sample pages' })
    const tabbable = [...nav.querySelectorAll<HTMLElement>('a[href], button, [tabindex]:not([tabindex="-1"])')]
    expect(tabbable.map((el) => el.getAttribute('aria-label'))).toEqual(['Page 1', 'Page 2', 'Page 3', 'Page 4', 'Page 25', 'Next page'])
  })

  it('draws nothing when every match fits on one page, or there is none', () => {
    pager(1, 1, 30)
    expect(document.querySelector('[data-slot="pager"]')).toBeNull()
    cleanup()
    pager(1, 1, 0)
    expect(document.querySelector('[data-slot="pager"]')).toBeNull()
  })
})

describe('Admin\'s Members tab in numbered pages', () => {
  it('asks the server for one page of 50 at a time, never the whole list, and says which rows it shows', async () => {
    open()
    await waitFor(() => expect(countLine()).toBe(`Showing 1 to 50 of ${ACTIVE.length.toLocaleString('en-US')} members`))
    expect(MEMBERS_PAGE_SIZE).toBe(50)
    expect(asked()).toEqual([{ filter: 'active', limit: 50, offset: 0 }])
    expect(names()).toHaveLength(50)
    expect(names()[0]).toBe('0001')
    expect(linkWords()).toBe('Previous page | [Page 1] | Page 2 | Page 3 | Page 4 | … | Page 19 | Next page')
  })

  it('reads page 2 at the edge: row 51 first, in the server\'s order by name, and the address says ?page=2', async () => {
    open('/admin/members?filter=all')
    await waitFor(() => expect(countLine()).toBe('Showing 1 to 50 of 1,203 members'))
    const lastOfFirst = names()[49]
    fireEvent.click(within(pages()).getByRole('link', { name: 'Next page' }))
    await waitFor(() => expect(countLine()).toBe('Showing 51 to 100 of 1,203 members'))
    expect(where()).toBe('/admin/members?filter=all&page=2')
    expect(asked().at(-1)).toEqual({ filter: 'all', limit: 50, offset: 50 })
    expect(lastOfFirst).toBe('0050')
    expect(names()[0]).toBe('0051')
    expect(names()[49]).toBe('0100')
    expect(within(pages()).getByRole('link', { name: 'Page 2' }).getAttribute('aria-current')).toBe('page')
  })

  it('opens a shared link on its page, with its search or filter, and Back returns to the page before', async () => {
    open('/admin/members?filter=all&page=5')
    await waitFor(() => expect(countLine()).toBe('Showing 201 to 250 of 1,203 members'))
    expect(asked()).toEqual([{ filter: 'all', limit: 50, offset: 200 }])
    expect(screen.getByRole('button', { name: 'All members' }).getAttribute('aria-pressed')).toBe('true')
    expect(linkWords()).toBe('Previous page | Page 1 | … | Page 4 | [Page 5] | Page 6 | … | Page 25 | Next page')

    fireEvent.click(within(pages()).getByRole('link', { name: 'Page 25' }))
    await waitFor(() => expect(countLine()).toBe('Showing 1,201 to 1,203 of 1,203 members'))
    expect(names()).toEqual(['1201', '1202', '1203'])
    fireEvent.click(screen.getByRole('button', { name: 'Sample back' }))
    await waitFor(() => expect(countLine()).toBe('Showing 201 to 250 of 1,203 members'))
    expect(where()).toBe('/admin/members?filter=all&page=5')
  })

  it('goes back to page 1 on a new search, asked once the typing stops, with the search in the address', async () => {
    open('/admin/members?filter=all&page=4')
    await waitFor(() => expect(countLine()).toBe('Showing 151 to 200 of 1,203 members'))
    fireEvent.change(screen.getByPlaceholderText('Search name, email, US Chess ID…'), { target: { value: 'player-01' } })
    expect(where()).toBe('/admin/members?filter=all&q=player-01')
    // 0100 to 0199: a hundred matches, two pages.
    await waitFor(() => expect(countLine()).toBe('Showing 1 to 50 of 100 members'))
    expect(asked().at(-1)).toEqual({ q: 'player-01', limit: 50, offset: 0 })
    expect(names()[0]).toBe('0100')
    expect(linkWords()).toBe('Previous page | [Page 1] | Page 2 | Next page')

    // The page count follows the matches: one more letter leaves ten, on one page, and the links go.
    fireEvent.change(screen.getByPlaceholderText('Search name, email, US Chess ID…'), { target: { value: 'player-010' } })
    await waitFor(() => expect(names()).toHaveLength(10))
    expect(screen.queryByRole('navigation', { name: 'Members pages' })).toBeNull()
  })

  it('goes back to page 1 when the filter changes, and the page count follows its matches', async () => {
    open('/admin/members?page=7')
    await waitFor(() => expect(countLine()).toBe(`Showing 301 to 350 of ${ACTIVE.length.toLocaleString('en-US')} members`))
    fireEvent.click(screen.getByRole('button', { name: 'All members' }))
    await waitFor(() => expect(countLine()).toBe('Showing 1 to 50 of 1,203 members'))
    expect(where()).toBe('/admin/members?filter=all')
    expect(asked().at(-1)).toEqual({ filter: 'all', limit: 50, offset: 0 })
    expect(within(pages()).getByRole('link', { name: 'Page 25' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Active only' }))
    await waitFor(() => expect(where()).toBe('/admin/members'))
    await waitFor(() => expect(within(pages()).getByRole('link', { name: 'Page 19' })).toBeTruthy())
  })

  it('takes a page past the last, as from an old link, to the last page, in place', async () => {
    open('/admin/members?filter=all&page=99')
    await waitFor(() => expect(where()).toBe('/admin/members?filter=all&page=25'))
    await waitFor(() => expect(countLine()).toBe('Showing 1,201 to 1,203 of 1,203 members'))
  })

  it('reads the page again after a delete, so it is full and the counts are true', async () => {
    open('/admin/members?filter=all&page=2')
    await waitFor(() => expect(countLine()).toBe('Showing 51 to 100 of 1,203 members'))
    const before = asked().length
    fireEvent.click(screen.getByRole('button', { name: 'Sample delete' }))
    await waitFor(() => expect(countLine()).toBe('Showing 51 to 100 of 1,202 members'))
    expect(asked().slice(before)).toEqual([{ filter: 'all', limit: 50, offset: 50 }])
    await waitFor(() => expect(names()).toHaveLength(50))
    expect(names()[0]).toBe('0052')
    expect(names()[49]).toBe('0101')
  })

  it('keeps the focus in the links when Next stops being a link on the last page', async () => {
    open('/admin/members?filter=all&page=24')
    await answered()
    expect(countLine()).toBe('Showing 1,151 to 1,200 of 1,203 members')
    const next = within(pages()).getByRole('link', { name: 'Next page' })
    next.focus()
    await act(async () => { fireEvent.click(next) })
    await answered()
    expect(countLine()).toBe('Showing 1,201 to 1,203 of 1,203 members')
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Page 25')
    expect(document.activeElement?.getAttribute('aria-current')).toBe('page')
  })

  it('drops an answer to an older page that comes back after a newer one', async () => {
    open('/admin/members?filter=all')
    await waitFor(() => expect(countLine()).toBe('Showing 1 to 50 of 1,203 members'))
    let release!: () => void
    const held = new Promise<void>((resolve) => { release = resolve })
    const real = api.adminFindMembers.getMockImplementation()!
    api.adminFindMembers.mockImplementationOnce(async (find) => { await held; return real(find) })
    fireEvent.click(within(pages()).getByRole('link', { name: 'Page 2' }))
    await waitFor(() => expect(where()).toBe('/admin/members?filter=all&page=2'))
    fireEvent.click(within(pages()).getByRole('link', { name: 'Page 3' }))
    await waitFor(() => expect(countLine()).toBe('Showing 101 to 150 of 1,203 members'))
    await act(async () => { release(); await held })
    expect(countLine()).toBe('Showing 101 to 150 of 1,203 members')
    expect(names()[0]).toBe('0101')
  })
})
