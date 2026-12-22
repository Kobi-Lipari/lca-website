// @vitest-environment jsdom
//
// The admin home (WS08, adminHome) through the real AdminPage with fetch stubbed: with the switch on, /admin is the
// home with the queue's five most urgent rows, Open the queue, the automations card heading "1 needs a look", the
// grouped sidebar with Needs attention's count and aria-current on the current row, one main landmark (the page draws
// none of its own), and Needs attention's own table with its filter chips. With the switch off, /admin is today's
// Members section with today's sidebar and the page's own main.
import './holdAdminFrameOff'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const flags = vi.hoisted(() => ({ adminHome: true, mailOnePage: true }))
vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'tok-admin' } } }) } },
}))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: new Proxy(real.FEATURES, { get: (t, k) => (k === 'adminHome' ? flags.adminHome : k === 'mailOnePage' ? flags.mailOnePage : Reflect.get(t, k)) }) }
})

const { AdminPage } = await import('@/pages/AdminPage')
const { FEATURES } = await import('@/lib/features')

const days = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 19).replace('T', ' ')
const row = (kind: string, id: string, title: string, since: string, source: string) => ({ kind, id, source, title, detail: null, since, href: '/admin/support' })
const COUNTS = { automation_failure: 1, email_failure: 0, approval: 0, support: 6, board_ticket: 0, club_report: 0, rep_request: 0, listing_report: 0, event_report: 0, payout_request: 0, payment_review: 0 }
const QUEUE = {
  total: 7,
  counts: COUNTS,
  items: [
    row('support', 's1', 'Oldest question', days(10), 'Support ticket'),
    row('support', 's2', 'Second question', days(5), 'Support ticket'),
    row('support', 's3', 'Third question', days(4), 'Support ticket'),
    row('support', 's4', 'Fourth question', days(3), 'Support ticket'),
    row('support', 's5', 'Fifth question', days(2), 'Support ticket'),
    row('support', 's6', 'Sixth question', days(1), 'Support ticket'),
    row('automation_failure', 'daily:emails', 'Daily emails', days(0), 'Automation'),
  ],
}
const AUTOMATIONS = {
  needLook: 1,
  jobs: [{ job: 'daily:emails', label: 'Daily emails', runId: 4, lastRunAt: days(0), outcome: 'partial', sentCount: 41, failedCount: 2, detail: null, seen: false, needsLook: true }],
}

/** Who gets the morning email: the admins and nobody else, with the choices. */
const RECIPIENTS = { admins: 1, people: 1, roles: [], seats: [], members: [], options: { roles: [{ value: 'lca_officer', label: 'LCA Officers' }], seats: [{ slug: 'president', label: 'President' }] } }

/** What every other section's first read gets: nothing in each list a section may draw from. */
const EMPTY = { posts: [], announcements: [], tickets: [], seats: [], holders: [], history: [], regionClubs: [], champions: [], tournaments: [], completed: [], clubs: [], entries: [], members: [], campaigns: [], messages: [] }

beforeEach(() => {
  flags.adminHome = true
  flags.mailOnePage = true
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const path = url.split('?')[0]
    const body = path === '/api/admin/queue' ? QUEUE : path === '/api/admin/automations' ? AUTOMATIONS : path === '/api/admin/queue/recipients' ? RECIPIENTS : path === '/api/admin/audit' ? { entries: [] } : path === '/api/admin/members' ? { members: [], total: 0, page: 1, pageSize: 50 } : EMPTY
    return new Response(JSON.stringify(body), { status: 200 })
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

/** Where the router ended up, for the addresses that send on. */
function Where() {
  return <output data-testid="where">{useLocation().pathname}</output>
}

function open(address: string, role = 'lca_admin') {
  const member = { id: 'm-admin', role, club_id: null, full_name: 'Avery Thibodeaux' }
  const auth = { user: { id: 'm-admin' }, member, session: null, role, loading: false, memberLoading: false, assuranceLevel: 'aal2', seats: [], directedTournamentIds: [], directedTournaments: [], refreshMember: async () => {} } as unknown as AuthContextValue
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[address]}>
        <Routes>
          <Route path="/admin" element={<><AdminPage /><Where /></>} />
          <Route path="/admin/:section" element={<><AdminPage /><Where /></>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

describe('the admin home, with adminHome on', () => {
  it('draws the five most urgent rows, Open the queue with its count, and the automations card with its heading', async () => {
    open('/admin')
    const card = (await screen.findByRole('heading', { name: 'Needs attention · 7' })).closest('section') as HTMLElement
    expect(within(card).getAllByRole('listitem')).toHaveLength(5)
    expect(within(card).getByRole('link', { name: 'Open the queue (7)' }).getAttribute('href')).toBe('/admin/needs-attention')
    expect(await screen.findByRole('heading', { name: 'Automations · 1 needs a look' })).toBeTruthy()
    expect(screen.getByText(/41 sent, 2 failed/)).toBeTruthy()
  })

  it('groups the sidebar, counts Needs attention in words and marks the current row', async () => {
    open('/admin')
    const nav = await screen.findByRole('navigation', { name: 'Admin sections' })
    for (const group of ['Overview', 'Members', 'Tournaments', 'Clubs', 'Content', 'Board', 'Email', 'Site', 'Audit']) expect(within(nav).getAllByText(group).length).toBeGreaterThan(0)
    expect(within(nav).getByRole('link', { name: /Home/ }).getAttribute('aria-current')).toBe('page')
    await screen.findByRole('heading', { name: 'Needs attention · 7' })
    expect(within(nav).getByRole('link', { name: /Needs attention · 7/ }).getAttribute('aria-current')).toBeNull()
  })

  it('draws no main of its own, so the site\'s is the only one, and gives every sidebar row a 44 pixel height class', async () => {
    open('/admin')
    await screen.findByRole('heading', { name: 'Needs attention · 7' })
    expect(document.querySelectorAll('main')).toHaveLength(0)
    const nav = screen.getByRole('navigation', { name: 'Admin sections' })
    for (const link of within(nav).getAllByRole('link')) expect(link.className).toContain('min-h-11')
  })

  it('opens Needs attention as one table, oldest first, with chips that filter it, amber words from 7 days', async () => {
    open('/admin/needs-attention')
    const table = await screen.findByRole('region', { name: 'Needs attention' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(7)
    expect(within(rows[0]).getByText('10 days').className).toContain('text-warn-800')
    expect(within(rows[1]).getByText('5 days').className).not.toContain('text-warn-800')
    fireEvent.click(screen.getByRole('button', { name: /^Automation/ }))
    expect(within(table).getAllByRole('row').slice(1)).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: /^All/ }))
    expect(within(table).getAllByRole('row').slice(1)).toHaveLength(7)
  })

  it('opens Site as the whole automations list', async () => {
    open('/admin/site')
    expect(await screen.findByRole('heading', { name: 'Scheduled jobs' })).toBeTruthy()
    expect(await screen.findByRole('button', { name: /Mark seen/ })).toBeTruthy()
  })
})

describe('the admin home, job buttons, guide and labels (W26)', () => {
  it('draws one title, "Admin home", with no second "Admin panel"', async () => {
    open('/admin')
    await screen.findByRole('heading', { name: 'Needs attention · 7' })
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Admin home'])
    expect(screen.queryByText('Admin panel')).toBeNull()
    expect(screen.getAllByText('Admin home')).toHaveLength(1)
  })

  it('draws the common jobs as six buttons with icons, the sixth opening the guide', async () => {
    open('/admin')
    const jobs = await screen.findByRole('list', { name: 'Common jobs' })
    const links = within(jobs).getAllByRole('link')
    expect(links.map((l) => l.textContent)).toEqual(['New tournament', 'Post a site banner', 'Email a group', 'Log in as a member', 'Export members', 'How do I…?'])
    expect(links[5].getAttribute('href')).toBe('/admin/guide')
    for (const l of links) { expect(l.className).toContain('min-h-14'); expect(l.querySelector('svg')).not.toBeNull() }
    expect(jobs.className).toContain('grid-cols-2')
  })

  it('opens the guide with one entry per screen the person can open, each with its three parts', async () => {
    open('/admin/guide')
    expect(await screen.findByRole('heading', { name: 'How do I…?', level: 2 })).toBeTruthy()
    for (const name of ['Needs attention', 'Members and export', 'Tournaments', 'Annual meeting', 'Scheduled jobs', 'Audit log']) expect(screen.getByRole('heading', { name, level: 3 })).toBeTruthy()
    // A screen whose switch is off has no row and no entry.
    expect(screen.queryByRole('heading', { name: 'Mail archive', level: 3 }) !== null).toBe(FEATURES.mailArchive)
    expect(screen.queryByRole('heading', { name: 'Sponsors', level: 3 }) !== null).toBe(FEATURES.sponsors)
    expect(screen.getAllByText('When to use it').length).toBe(screen.getAllByRole('heading', { level: 3 }).length)
    expect(screen.getAllByText('What to check afterward').length).toBe(screen.getAllByRole('heading', { level: 3 }).length)
  })

  it('draws the Annual meeting row and opens its editor, and the guide row, and spells "and" in labels', async () => {
    open('/admin/meeting')
    expect(await screen.findByRole('heading', { name: 'Annual meeting', level: 2 })).toBeTruthy()
    const nav = screen.getByRole('navigation', { name: 'Admin sections' })
    expect(within(nav).getByRole('link', { name: 'Annual meeting' }).getAttribute('aria-current')).toBe('page')
    expect(within(nav).getByRole('link', { name: 'How do I…?' }).getAttribute('href')).toBe('/admin/guide')
    expect(within(nav).getByRole('link', { name: 'Members and export' })).toBeTruthy()
    expect(within(nav).getByRole('link', { name: 'Scheduled jobs' })).toBeTruthy()
    expect(within(nav).queryByText(/&/)).toBeNull()
  })

  it('shows the first sentence of the entry under the title and the rest behind "More about this page"', async () => {
    open('/admin/site')
    await screen.findByRole('heading', { name: 'Scheduled jobs' })
    expect(screen.getByText('Scheduled jobs shows the last run of each automatic job and how it went.')).toBeTruthy()
    const more = screen.getByText('More about this page')
    expect(more.tagName).toBe('SUMMARY')
    expect(more.closest('details')?.hasAttribute('open')).toBe(false)
    expect(more.closest('details')?.textContent).toContain('What to check afterward')
  })
})

describe('the admin home when it is the site\'s Admin', () => {
  it('draws the Newsletter row beside Email, for the people who send, and opens no section of its own', async () => {
    open('/admin')
    const nav = await screen.findByRole('navigation', { name: 'Admin sections' })
    const email = within(nav).getByRole('link', { name: 'Email' })
    const news = within(nav).getByRole('link', { name: 'Newsletter' })
    expect(news.getAttribute('href')).toBe('/admin/newsletter')
    expect(email.closest('ul')).toBe(news.closest('ul'))
  })

  it('names the address an LCA Observer is refused in the phone picker, disabled, and says why', async () => {
    flags.mailOnePage = false
    open('/admin/email', 'lca_observer')
    expect(await screen.findByText('Group email is limited to LCA admins, the president and the media manager.')).toBeTruthy()
    const option = screen.getByRole('option', { name: 'Email' }) as HTMLOptionElement
    expect(option.disabled).toBe(true)
    expect((screen.getByLabelText('Section') as HTMLSelectElement).value).toBe('email')
  })

  it('keeps every older Admin address working: each opens its own section or lands where it always landed', async () => {
    const stays = ['members', 'board-seats', 'tournaments', 'clubs', 'champions', 'news', 'announcements', 'meeting', 'support', 'activity']
    for (const name of stays) {
      open(`/admin/${name}`)
      expect((await screen.findByTestId('where')).textContent, name).toBe(`/admin/${name}`)
      cleanup()
    }
    for (const [old, now] of [['boardseats', '/admin/board-seats'], ['audit', '/admin/activity'], ['nowhere', '/admin']] as const) {
      open(`/admin/${old}`)
      expect((await screen.findByTestId('where')).textContent, old).toBe(now)
      cleanup()
    }
  })

  it('gives a view only officer the home with the guide button alone among the jobs, and no way to change anything', async () => {
    open('/admin', 'lca_officer')
    const jobs = await screen.findByRole('list', { name: 'Common jobs' })
    expect(within(jobs).getAllByRole('link').map((l) => l.textContent)).toEqual(['How do I…?'])
  })
})

describe('Morning email on the Needs attention page', () => {
  it('is drawn for an LCA admin, under the queue, with the choices and nobody else listed', async () => {
    open('/admin/needs-attention')
    const panel = (await screen.findByRole('heading', { name: 'Morning email' })).closest('section') as HTMLElement
    expect(within(panel).getByText('Nobody else yet.')).toBeTruthy()
    expect(within(panel).getByLabelText('By board seat')).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Needs attention' }).compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const asked = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.map((c) => String(c[0]))
    expect(asked).toContain('/api/admin/queue/recipients')
  })

  it('is not drawn for a view only officer, who asks nothing of it', async () => {
    open('/admin/needs-attention', 'lca_officer')
    await screen.findByRole('region', { name: 'Needs attention' })
    expect(screen.queryByRole('heading', { name: 'Morning email' })).toBeNull()
    const asked = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.map((c) => String(c[0]))
    expect(asked.some((u) => u.includes('/api/admin/queue/recipients'))).toBe(false)
  })

  it('is not drawn on any other page', async () => {
    open('/admin')
    await screen.findByRole('heading', { name: 'Needs attention · 7' })
    expect(screen.queryByRole('heading', { name: 'Morning email' })).toBeNull()
  })
})

describe('Admin with adminHome off', () => {
  it('is today\'s Members section, its own sidebar and its own main, and asks for no queue', async () => {
    flags.adminHome = false
    open('/admin')
    await screen.findByRole('heading', { name: /Members/ })
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Admin panel'])
    expect(screen.queryByText('More about this page')).toBeNull()
    expect(document.querySelectorAll('main')).toHaveLength(1)
    expect(screen.queryByText('Needs attention')).toBeNull()
    const asked = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.map((c) => String(c[0]))
    expect(asked.some((u) => u.includes('/api/admin/queue') || u.includes('/api/admin/automations'))).toBe(false)
  })
})

describe('the help line on a page that keeps its own opening line', () => {
  it('draws "More about this page" alone under it, and nothing with adminHome off', async () => {
    const { PageHelp } = await import('@/areas/admin/components/PageHelp')
    render(<PageHelp id="mail-archive" moreOnly />)
    expect(screen.getByText('More about this page')).toBeTruthy()
    expect(screen.queryByText(/keeps every message sent to an LCA address/)).toBeNull()
    cleanup()
    flags.adminHome = false
    render(<PageHelp id="mail-archive" moreOnly />)
    expect(screen.queryByText('More about this page')).toBeNull()
  })
})
