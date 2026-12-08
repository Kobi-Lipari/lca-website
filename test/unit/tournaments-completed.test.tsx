// @vitest-environment jsdom
// test/unit/tournaments-completed.test.tsx
// The tournament lists of Admin and the Workspace read their completed events on demand (useCompletedPages, the paging
// plan's fourth part). "Show N completed" counts the completed events the list holds, from their lines, and reads the
// first 50 in full when pressed; "Show 50 more (N left)" reads the next, held and reading "Loading…" meanwhile, with
// the focus kept on it and moved to the first new row at the end; a failed read says so in words. New tournament still
// offers every completed event as a starting point, and reads the one chosen. The Workspace counts only the completed
// events the person manages, by the same rule as its list. Every name is made up.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiCompletedTournamentLine, ApiTournamentListItem } from '@/lib/api'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { TOURNAMENTS_IDS_MAX } from '../../domain/contracts/events'

vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'tok-completed' } } }) } },
}))

const { TournamentList } = await import('@/areas/admin/components/TournamentList')
const { useCompletedPages, COMPLETED_PAGE } = await import('@/areas/admin/useCompletedPages')
const { WorkspacePage } = await import('@/pages/WorkspacePage')

/** A full row as the list gives it. */
function event(id: string, name: string, over: Partial<ApiTournamentListItem> = {}): ApiTournamentListItem {
  return {
    id, name, date: '2026-12-05', location: 'Sample City, LA', rounds: 4, status: 'upcoming', is_visible: 1, club_id: null, club_name: null,
    sections: [{ id: `${id}-open`, name: 'Open', entryFee: 30 }], time_control: 'G/90+30', custom_details: null, ...over,
  } as unknown as ApiTournamentListItem
}

/** 120 completed events, newest first, as their lines and their full rows. */
const DONE = Array.from({ length: 120 }, (_, i) => {
  const n = String(i + 1).padStart(3, '0')
  const day = new Date(Date.UTC(2026, 10, 1) - i * 86_400_000).toISOString().slice(0, 10)
  return event(`done-${n}`, `Sample Past Open ${n}`, { status: 'completed', date: day })
})
const LINES: ApiCompletedTournamentLine[] = DONE.map((t) => ({ id: t.id, name: t.name, date: t.date, is_visible: 1, club_id: null }))
const CURRENT = [event('now-1', 'Sample Winter Open')]

const load = vi.fn<(ids: string[]) => Promise<ApiTournamentListItem[]>>()

function List() {
  const completed = useCompletedPages(LINES, load)
  return <TournamentList tournaments={CURRENT} completed={completed} canCreate canAssignDirectors={() => false} />
}

const ADMIN = {
  user: { id: 'm-admin' }, member: { id: 'm-admin', role: 'lca_admin', club_id: null, full_name: 'Player Admin' },
  session: null, role: 'lca_admin', loading: false, memberLoading: false, directedTournamentIds: [], directedTournaments: [], refreshMember: async () => {},
} as unknown as AuthContextValue

function draw() {
  return render(<AuthContext.Provider value={ADMIN}><MemoryRouter><List /></MemoryRouter></AuthContext.Provider>)
}

beforeEach(() => {
  load.mockReset()
  load.mockImplementation(async (ids) => DONE.filter((t) => ids.includes(t.id)))
})
afterEach(() => cleanup())

describe('the completed events, read on demand', () => {
  it('reads as many at a time as the server answers', () => {
    expect(COMPLETED_PAGE).toBe(TOURNAMENTS_IDS_MAX)
  })

  it('counts them all from their lines and reads none until "Show completed" is pressed', async () => {
    draw()
    expect(screen.getByText('Tournaments · 1 current')).toBeTruthy()
    const toggle = screen.getByRole('button', { name: 'Show 120 completed' })
    expect(load).not.toHaveBeenCalled()
    toggle.focus()
    fireEvent.click(toggle)
    await screen.findByRole('button', { name: 'Hide 120 completed' })
    expect(load).toHaveBeenCalledTimes(1)
    expect(load.mock.calls[0][0]).toEqual(LINES.slice(0, 50).map((l) => l.id))
    expect(screen.getAllByRole('link', { name: /^Open / })).toHaveLength(50)
    expect(screen.getAllByText(/^Sample Past Open/)[0].textContent).toBe('Sample Past Open 001')
    expect(document.activeElement).toBe(toggle)
    // Hidden and shown again, nothing more is read.
    fireEvent.click(toggle)
    fireEvent.click(screen.getByRole('button', { name: 'Show 120 completed' }))
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('holds "Show more" while it reads, keeps the focus on it, and moves it to the first new row at the end', async () => {
    draw()
    fireEvent.click(screen.getByRole('button', { name: 'Show 120 completed' }))
    const more = await screen.findByRole('button', { name: 'Show 50 more (70 left)' })
    let answer!: () => void
    load.mockImplementationOnce((ids) => new Promise((resolve) => { answer = () => resolve(DONE.filter((t) => ids.includes(t.id))) }))
    more.focus()
    fireEvent.click(more)
    expect(await screen.findByRole('button', { name: 'Loading…' })).toBe(more)
    expect(more.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(more)
    expect(load).toHaveBeenCalledTimes(2)
    await act(async () => answer())
    expect(screen.getByRole('button', { name: 'Show 20 more (20 left)' })).toBe(more)
    expect(document.activeElement).toBe(more)
    fireEvent.click(more)
    await waitFor(() => expect(screen.getAllByRole('link', { name: /^Open / })).toHaveLength(120))
    expect(screen.queryByRole('button', { name: /^Show \d+ more/ })).toBeNull()
    await waitFor(() => expect(document.activeElement?.id).toBe('completed-row-done-101'))
  })

  it('says in words when a page could not be read, and reads it again when pressed', async () => {
    load.mockRejectedValueOnce(new Error('The completed tournaments could not be loaded. Try again.'))
    draw()
    fireEvent.click(screen.getByRole('button', { name: 'Show 120 completed' }))
    expect((await screen.findByRole('alert')).textContent).toBe('The completed tournaments could not be loaded. Try again.')
    fireEvent.click(screen.getByRole('button', { name: 'Show 120 completed' }))
    await screen.findByRole('button', { name: 'Hide 120 completed' })
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getAllByRole('link', { name: /^Open / })).toHaveLength(50)
  })

  it('offers every completed event as a starting point for New tournament, and reads the one chosen', async () => {
    draw()
    fireEvent.click(screen.getByRole('button', { name: /New tournament/ }))
    fireEvent.click(screen.getByText('From an existing tournament'))
    const select = screen.getByRole('combobox') as HTMLSelectElement
    expect(select.options).toHaveLength(1 + CURRENT.length + DONE.length)
    // In order by date, as the whole list gave them: the oldest completed first.
    expect(select.options[1].value).toBe('done-120')
    expect(select.options[select.options.length - 1].value).toBe('now-1')
    fireEvent.change(select, { target: { value: 'done-090' } })
    fireEvent.click(screen.getByRole('button', { name: /Continue/ }))
    await waitFor(() => expect(load).toHaveBeenCalledWith(['done-090']))
    // Read in full, the event is copied and the wizard moves on from the first step.
    await waitFor(() => expect(screen.queryByText('Start from')).toBeNull())
  })

  it('says so when the starting point chosen cannot be read, and stays on the step', async () => {
    load.mockRejectedValueOnce(new Error('Not found'))
    draw()
    fireEvent.click(screen.getByRole('button', { name: /New tournament/ }))
    fireEvent.click(screen.getByText('From an existing tournament'))
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'done-090' } })
    fireEvent.click(screen.getByRole('button', { name: /Continue/ }))
    expect((await screen.findByRole('alert')).textContent).toBe('That tournament could not be loaded. Try again.')
    expect(screen.getByText('Start from')).toBeTruthy()
  })
})

/** The list with lines the case can narrow, and a club change put in place as Admin puts it. */
function Narrowed({ lines }: { lines: ApiCompletedTournamentLine[] }) {
  const completed = useCompletedPages(lines, load)
  return (
    <>
      <button type="button" onClick={() => completed.update((rows) => rows.map((t) => (t.id === 'done-001' ? { ...t, club_name: 'Sample Moved Club' } : t)))}>
        Sample club change
      </button>
      <TournamentList tournaments={CURRENT} completed={completed} canCreate={false} canAssignDirectors={() => false} />
    </>
  )
}

describe('the completed events when the list or a row changes', () => {
  const wrap = (lines: ApiCompletedTournamentLine[]) => <AuthContext.Provider value={ADMIN}><MemoryRouter><Narrowed lines={lines} /></MemoryRouter></AuthContext.Provider>

  it('skips no event when a line already read leaves the list, and reads each line once', async () => {
    const view = render(wrap(LINES))
    fireEvent.click(screen.getByRole('button', { name: 'Show 120 completed' }))
    await screen.findByRole('button', { name: 'Show 50 more (70 left)' })
    // One event of the first page is no longer the person's: the lines narrow, and the next page still starts at line 51.
    view.rerender(wrap(LINES.filter((l) => l.id !== 'done-010')))
    fireEvent.click(await screen.findByRole('button', { name: 'Show 50 more (70 left)' }))
    await screen.findByRole('button', { name: 'Show 20 more (20 left)' })
    expect(load.mock.calls[1][0]).toEqual(LINES.slice(50, 100).map((l) => l.id))
    expect(screen.queryByText('Sample Past Open 010')).toBeNull()
    expect(screen.getAllByRole('link', { name: /^Open / })).toHaveLength(99)
  })

  it('keeps a change made to a row while the next page is on its way', async () => {
    render(wrap(LINES))
    fireEvent.click(screen.getByRole('button', { name: 'Show 120 completed' }))
    const more = await screen.findByRole('button', { name: 'Show 50 more (70 left)' })
    let answer!: () => void
    load.mockImplementationOnce((ids) => new Promise((resolve) => { answer = () => resolve(DONE.filter((t) => ids.includes(t.id))) }))
    fireEvent.click(more)
    await screen.findByRole('button', { name: 'Loading…' })
    fireEvent.click(screen.getByRole('button', { name: 'Sample club change' }))
    await act(async () => answer())
    expect(screen.getAllByRole('link', { name: /^Open / })).toHaveLength(100)
    expect(screen.getByText(/Sample Moved Club/)).toBeTruthy()
  })

  it('moves the focus to the Show or Hide button when the last page brings no row', async () => {
    render(wrap(LINES.slice(0, 60)))
    fireEvent.click(screen.getByRole('button', { name: 'Show 60 completed' }))
    const more = await screen.findByRole('button', { name: 'Show 10 more (10 left)' })
    // The last ten are no longer to be seen by the time they are read.
    load.mockResolvedValueOnce([])
    more.focus()
    fireEvent.click(more)
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Show \d+ more/ })).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Hide 60 completed' })))
  })

  it('stays on New tournament\'s first step when the starting point chosen is no longer to be seen', async () => {
    load.mockResolvedValueOnce([])
    draw()
    fireEvent.click(screen.getByRole('button', { name: /New tournament/ }))
    fireEvent.click(screen.getByText('From an existing tournament'))
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'done-090' } })
    fireEvent.click(screen.getByRole('button', { name: /Continue/ }))
    expect((await screen.findByRole('alert')).textContent).toBe('That tournament could not be loaded. Try again.')
    expect(screen.getByText('Start from')).toBeTruthy()
  })
})

describe('the Workspace counts only the completed events the person manages', () => {
  it('for a club rep, the completed events of their club and those they direct, read signed out as the list is', async () => {
    const seen: string[] = []
    const lines = [
      { id: 'own-done', name: 'Sample Club Past Quads', date: '2026-10-03', is_visible: 1, club_id: 'club-own' },
      { id: 'other-done', name: 'Other Club Past Quads', date: '2026-10-02', is_visible: 1, club_id: 'club-other' },
      { id: 'public-done', name: 'Sample State Open', date: '2026-10-01', is_visible: 1, club_id: null },
    ]
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      seen.push(url)
      const body = url === '/api/tournaments?status=current'
        ? { tournaments: [event('own-now', 'Sample Club Quads', { club_id: 'club-own' })], completed: lines }
        : { tournaments: [event('own-done', 'Sample Club Past Quads', { club_id: 'club-own', status: 'completed', date: '2026-10-03' })] }
      return new Response(JSON.stringify(body), { status: 200 })
    }))
    const auth = {
      user: { id: 'm-rep' }, member: { id: 'm-rep', role: 'club_rep', club_id: 'club-own', full_name: 'Player Rep' },
      session: null, role: 'club_rep', loading: false, memberLoading: false, directedTournamentIds: [], directedTournaments: [], refreshMember: async () => {},
    } as unknown as AuthContextValue
    render(
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={['/workspace?tab=events']}>
          <Routes><Route path="/workspace" element={<WorkspacePage />} /></Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Show 1 completed' }))
    await screen.findByRole('button', { name: 'Hide 1 completed' })
    expect(seen.filter((u) => u.startsWith('/api/tournaments'))).toEqual(['/api/tournaments?status=current', '/api/tournaments?ids=own-done'])
    expect(screen.getByText('Sample Club Past Quads')).toBeTruthy()
    expect(screen.queryByText('Other Club Past Quads')).toBeNull()
    vi.unstubAllGlobals()
  })
})
