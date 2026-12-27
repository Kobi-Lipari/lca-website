// @vitest-environment jsdom
//
// What a club volunteer met on a phone, one case or more for each finding:
// leaving the club editor, one editor with its tabs, the links to Your club
// and My region, a suggestion that closes on save, a long web address, the
// removed notice, a short map link, the wizard's buttons, an event waiting on
// LCA, the news date, the day a member asked to be rep, who may edit, what My
// region's help says, the save bar and where messages go. The server is a
// stub of fetch. Every club, person and word is made up.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

vi.setConfig({ testTimeout: 15000 })

const flags = vi.hoisted(() => ({ clubKeepers: true, clubEmailHidden: true, newClubs: true, newLook: true, clubPhotos: false, regionEvents: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (typeof key === 'string' && key in flags ? flags[key as keyof typeof flags] : Reflect.get(target, key)),
    }),
  }
})
vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { access_token: 'tok-example' } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
  },
}))
vi.mock('@/areas/clubs/components/ClubLocationPicker', async (importOriginal) => importOriginal())

const { ClubEditor } = await import('@/areas/clubs/components/ClubEditor')
const { ClubLocationPicker } = await import('@/areas/clubs/components/ClubLocationPicker')
const { YourClubPage } = await import('@/pages/YourClubPage')
const { TournamentWizard } = await import('@/areas/admin/components/TournamentWizard')

const ID = 'example-chess-club'
const CLUB_URL = `/api/admin/clubs/${ID}`
const CLUB = {
  id: ID, name: 'Example Chess Club', city: 'Example City', location: 'Example Library', description: 'Older words.',
  meeting_schedule: 'Mondays', contact_email: 'club@example.org', created_at: '2026-01-01 12:00:00', color: '#1f4e79', image_url: null,
  region: 'Bayou Region', latitude: 30.1, longitude: -91.2, slug: 'example-chess', about_text: 'A made-up club.', how_we_meet_text: 'Tuesdays at 7:00 PM',
  cost_text: null, welcome_text: null, weekend_play: 0, scholastic_friendly: 0, contact_name_public: 'Player One', facebook_url: null,
  website_url: null, other_url: null, told_updated_at: null, told_by: null, last_confirmed_at: null, confirmed_by: null,
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
let asked: Array<{ call: string; body?: string }> = []
let answers: Record<string, () => Response> = {}
beforeEach(() => {
  asked = []
  answers = {}
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const call = `${init?.method ?? 'GET'} ${url}`
    asked.push({ call, body: typeof init?.body === 'string' ? init.body : undefined })
    return answers[call]?.() ?? json({ error: 'Not found' }, 404)
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const REP = {
  user: { id: 'm-rep' }, session: null, role: 'club_rep',
  member: { id: 'm-rep', role: 'club_rep', club_id: ID, full_name: 'Player Two', email: 'player.two@example.org' },
  loading: false, memberLoading: false, seats: [], managedClubs: [], isBoardMember: false, assuranceLevel: 'aal2', mfaRequired: false,
  directedTournamentIds: [], directedTournaments: [], refreshMember: async () => {},
} as unknown as AuthContextValue

function inApp(ui: React.ReactNode, path = '/') {
  return render(<AuthContext.Provider value={REP}><MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter></AuthContext.Provider>)
}

function editor() {
  return inApp(
    <>
      <a href="/dashboard">My LCA</a>
      <ClubEditor club={CLUB as never} places={[]} own isAdmin={false} showAdminFields={false} viewOnly={false} onSaved={() => {}} />
    </>,
  )
}
const about = () => screen.getByLabelText('One sentence about the club')
/** Presses a link as a person does, and says whether the press went through. */
const press = () => fireEvent.click(screen.getByRole('link', { name: 'My LCA' }))

describe('the club editor', () => {
  it('asks before a link takes a changed form away, and before the tab closes, and not otherwise', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    editor()
    press()
    expect(confirm).not.toHaveBeenCalled()
    fireEvent.change(about(), { target: { value: 'Words not saved.' } })
    expect(press()).toBe(false)
    expect(confirm).toHaveBeenCalledTimes(1)
    const leaving = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(leaving)
    expect(leaving.defaultPrevented).toBe(true)
  })

  it('says in its save bar that there are unsaved changes, and only while there are', () => {
    editor()
    expect(screen.queryByText('You have unsaved changes.')).toBeNull()
    fireEvent.change(about(), { target: { value: 'Words not saved.' } })
    const bar = document.querySelector('[data-slot="save-bar"]') as HTMLElement
    expect(bar.className).toContain('sticky')
    expect(within(bar).getByText('You have unsaved changes.')).toBeTruthy()
    fireEvent.change(about(), { target: { value: CLUB.about_text } })
    expect(screen.queryByText('You have unsaved changes.')).toBeNull()
  })

  it('draws no notice about today\'s page, and says where messages arrive', () => {
    editor()
    expect(screen.queryByText('Today\'s page shows different words here')).toBeNull()
    expect(screen.getByText('Messages sent from the club\'s page arrive by email at club@example.org.')).toBeTruthy()
  })
})

describe('a short map link', () => {
  it('is refused with how to get the full one', () => {
    render(<ClubLocationPicker clubName="Example Chess Club" latitude={null} longitude={null} onSave={async () => {}} />)
    fireEvent.change(screen.getByLabelText('Coordinates or Google Maps link'), { target: { value: 'https://maps.app.goo.gl/AbCdEf123' } })
    fireEvent.click(screen.getByRole('button', { name: /use|set|place/i }))
    expect(document.body.textContent).toContain('Short links such as maps.app.goo.gl do not work here.')
    expect(document.body.textContent).toContain('copy the long address from the address bar')
  })
})

describe('Your club\'s page', () => {
  function serve() {
    answers[`GET ${CLUB_URL}`] = () => json({
      club: CLUB, tournaments: [], places: [], officers: [{ id: 'o1', member_id: 'm-x', role: 'Coach', full_name: 'Player Three' }],
      reps: [{ member_id: 'm-rep', full_name: 'Player Two' }],
      openSuggestions: [{ kind: 'suggestion', id: 7, field: 'venue', message: 'We moved.', hasAddress: false, ageDays: 2 }],
    })
    answers[`GET ${CLUB_URL}/news`] = () => json({ news: [] })
    answers[`PATCH ${CLUB_URL}`] = () => json({ club: CLUB, places: [] })
    answers[`POST ${CLUB_URL}/reports/7`] = () => json({ id: 7, status: 'applied' })
  }
  const page = async () => {
    serve()
    inApp(<Routes><Route path="/my/club/:slug" element={<YourClubPage />} /></Routes>, `/my/club/${CLUB.slug}`)
    await screen.findByLabelText('One sentence about the club', undefined, { timeout: 8000 })
  }

  it('has News and People tabs beside the listing, and keeps what was typed across them', async () => {
    await page()
    fireEvent.change(about(), { target: { value: 'Words not saved.' } })
    fireEvent.click(screen.getByRole('button', { name: 'News' }))
    expect(await screen.findByRole('button', { name: 'Post news' })).toBeTruthy()
    const date = screen.getByLabelText('Date') as HTMLInputElement
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(new Date())
    await waitFor(() => expect(date.value).toBe(today))
    fireEvent.click(screen.getByRole('button', { name: 'People who run the club' }))
    expect(screen.getByText(/Being listed here does not let a person edit this page/).textContent).toContain('The club rep is Player Two.')
    fireEvent.click(screen.getByRole('button', { name: 'Listing' }))
    expect((about() as HTMLTextAreaElement).value).toBe('Words not saved.')
  })

  it('closes a suggestion chosen with Fix the listing only once the listing is saved', async () => {
    await page()
    const banner = () => screen.getByRole('region', { name: 'Suggestions from visitors' })
    await act(async () => { fireEvent.click(within(banner()).getByRole('button', { name: /^Fix the listing/ })) })
    expect(asked.filter((a) => a.call.includes('/reports/'))).toEqual([])
    expect(within(banner()).getAllByRole('listitem')).toHaveLength(1)
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Save and publish' })) })
    await waitFor(() => expect(within(banner()).queryAllByRole('listitem')).toHaveLength(0))
    expect(asked.find((a) => a.call.includes('/reports/7'))?.body).toBe(JSON.stringify({ action: 'apply' }))
  })
})

describe('the wizard\'s buttons', () => {
  const open = async (fixedClub?: { id: string; name: string; waitsForApproval: boolean; mayAskForPayout: boolean }) => {
    inApp(<TournamentWizard templates={[]} onCancel={() => {}} {...(fixedClub ? { fixedClub } : {})} />)
    fireEvent.click(await screen.findByRole('button', { name: /Continue/ }))
  }
  const fill = () => {
    fireEvent.change(screen.getByLabelText('Tournament name'), { target: { value: 'Sample Open' } })
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2027-03-20' } })
    fireEvent.change(screen.getByLabelText('Location'), { target: { value: 'Lafayette, LA' } })
  }

  it('can be pressed with nothing filled in, and mark what is missing', async () => {
    await open()
    for (const name of ['Save draft', /Next: Sections/]) {
      const button = screen.getByRole('button', { name }) as HTMLButtonElement
      expect(button.disabled).toBe(false)
      fireEvent.click(button)
      expect(screen.getByRole('alert').textContent).toBe('Still needed: tournament name, start date, location.')
    }
    expect(screen.getByLabelText('Tournament name').getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(screen.getByLabelText('Tournament name'))
    expect(asked).toEqual([])
    fill()
    fireEvent.click(screen.getByRole('button', { name: /Next: Sections/ }))
    const next = screen.getByRole('button', { name: /Next: Review/ }) as HTMLButtonElement
    expect(next.disabled).toBe(false)
    fireEvent.click(next)
    expect(screen.getByRole('alert').textContent).toContain('at least one section')
  })

  it('ends on Send for LCA approval or Save draft for a person who needs approval, and Send sends it', async () => {
    answers['POST /api/admin/tournaments'] = () => json({ tournament: { id: 't-1' } })
    answers['POST /api/admin/tournaments/t-1/approval'] = () => json({ needs_lca_approval: 1, approval_requested_at: '2026-12-26 10:00:00', approved_at: null, approved_by: null, email: 'Sent.' })
    await open({ id: ID, name: 'Example Chess Club', waitsForApproval: true, mayAskForPayout: false })
    fill()
    fireEvent.click(screen.getByRole('button', { name: /Next: Sections/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    fireEvent.click(screen.getByRole('button', { name: /Next: Review/ }))
    expect(screen.queryByRole('button', { name: 'Create tournament' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Save draft' })).toBeTruthy()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Send for LCA approval' })) })
    await waitFor(() => expect(asked.find((a) => a.call.endsWith('/t-1/approval'))?.body).toBe(JSON.stringify({ action: 'submit' })))
  })
})

describe('the links, the words and the counts', () => {
  it('give Your club and My region to those who have them', async () => {
    const { myPlaceLinks } = await import('@/areas/admin/roles')
    const seats = [{ category: 'regional_rep' }]
    expect(myPlaceLinks({ role: 'club_rep', accountRole: 'club_rep', clubId: ID, seats }, true).map((l) => [l.label, l.href]))
      .toEqual([['Your club', `/my/club/${ID}`], ['My region', '/workspace/region']])
    expect(myPlaceLinks({ role: 'member', accountRole: 'member', clubId: ID, seats: [] }, true)).toEqual([])
    expect(myPlaceLinks({ role: 'member', accountRole: 'guest', clubId: null, seats }, true)).toEqual([])
    const { PlaceLinks } = await import('@/components/dashboard/rail/RailPage')
    render(<MemoryRouter><PlaceLinks places={[{ label: 'Your club', href: `/my/club/${ID}` }]} /></MemoryRouter>)
    expect(screen.getByRole('link', { name: 'Your club' }).getAttribute('href')).toBe(`/my/club/${ID}`)
  })

  it('count an event in review as waiting on LCA for a regional seat, not as their to-do', async () => {
    const { todoRows, NO_FACTS } = await import('@/components/dashboard/rail/todoRules')
    expect(todoRows({ ...NO_FACTS, eventsInReview: 1, reviewItem: 'review' }, new Date())).toEqual([])
    const { RegionTabHead } = await import('@/components/dashboard/RoleTabPanels')
    render(<MemoryRouter><RegionTabHead items={[]} regionOpen onLca={1} /></MemoryRouter>)
    expect(document.body.textContent).toContain('1 region event is waiting on LCA.')
  })

  it('say the day a member asked to be a rep, in place of the invitation', async () => {
    const { RepRequestLink } = await import('@/areas/clubs/components/RepRequestLink')
    render(<RepRequestLink onOpen={() => {}} askedOn="Thu, Dec 24, 2026" />)
    expect(document.body.textContent).toContain('You asked on Thu, Dec 24, 2026')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('say in My region\'s help that the club\'s public page shows when it was checked', () => {
    const help = readFileSync(resolve(__dirname, '../../src/areas/clubs/components/RegionHelp.tsx'), 'utf8')
    expect(help).toContain('public page also says the month it was last checked')
  })

  it('wrap a long web address in the Workspace\'s meeting words', () => {
    const page = readFileSync(resolve(__dirname, '../../src/pages/WorkspacePage.tsx'), 'utf8')
    expect(page).toMatch(/\[overflow-wrap:anywhere\]">\s*\{club\.city\}, LA/)
  })
})
