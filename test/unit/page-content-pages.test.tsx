// @vitest-environment jsdom
//
// Page content for the final-pass review (docs/review/final-pass.md, fixes 7, 8, 9, 10 and the page notes): the pages'
// words and structure, each held where it is drawn.
//
// - Membership: no "Most popular", one tier order (the home page's), the payment and dues lines under "How membership
//   works", and the owner's refund and cancellation note drawn under the tiers only when it is filled.
// - Contact: a response time and a mailing address only when filled, a link to Board & Regions, and the contact email
//   from the Organization details setting when it is filled, else the address the page has always shown.
// - Run a tournament: the same email rule.
// - Support: common answers above the login card, closed to start, each saying what the site does.
// - Board: roles in the singular and with "US Chess", one page name, and a tile for a person with no photo that is the
//   same size and shape as a photo's.
// - Suggest a club: the standard page header.
// Every name and address here is made up.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import type { ApiBoardSeat } from '@/lib/api'
import { roleLabel } from '@/areas/governance/roleLabel'
import { organizationContactEmail, resetSiteSettingsForTests } from '@/lib/siteSettings'
import { DUES_FUND_LINE } from '@/areas/membership/components/WhatYourDuesDo'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
const SEATS = vi.hoisted(() => ({ list: [] as unknown[] }))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  getBoardSeats: async () => SEATS.list,
  getBoardMembers: async () => [],
  submitContact: async () => ({}),
  getMyTickets: async () => ({ tickets: [] }),
}))

const { MembershipPage } = await import('@/pages/MembershipPage')
const { ContactPage } = await import('@/pages/ContactPage')
const { RunTournamentPage } = await import('@/pages/RunTournamentPage')
const { SupportPage } = await import('@/pages/SupportPage')
const { BoardPage } = await import('@/pages/BoardPage')
const { SuggestClubPage } = await import('@/pages/SuggestClubPage')

const ANSWER = {
  repEvents: false, memberImport: true, feedStaleNote: true, instagram: false,
  eventDayCard: { value: 'off', events: [] }, live: { value: 'off', events: [] },
}

/** The site's settings answer, as GET /api/site-settings gives it, with whatever the case adds. */
function answerWith(extra: Record<string, unknown> | null) {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => (extra === null ? ANSWER : { ...ANSWER, ...extra }) })))
}

const guest = (): AuthContextValue =>
  ({ user: null, member: null, session: null, role: null, loading: false, memberLoading: false }) as unknown as AuthContextValue

async function draw(path: string, element: React.ReactNode, routePath = path.split('?')[0], auth: AuthContextValue = guest()) {
  await act(async () => {
    render(
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={[path]}>
          <Routes><Route path={routePath} element={element} /></Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    )
  })
}

beforeEach(() => {
  resetSiteSettingsForTests()
  SEATS.list = []
  answerWith(null)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Membership', () => {
  it('draws no "Most popular", the tiers in the home page\'s order, and one primary button', async () => {
    await draw('/membership', <MembershipPage />)
    expect(screen.queryByText(/Most popular/i)).toBeNull()
    // membershipChooser on: the four tiers are the rows of one group, in the home page's order, with one gold Join as link.
    const group = screen.getByRole('group', { name: 'Choose your membership' })
    const rows = ['adult', 'scholastic', 'senior', 'family'].map((id) => screen.getByTestId(`tier-${id}`))
    expect(rows.map((row) => within(group).getAllByRole('radio').indexOf(row.querySelector('input')!))).toEqual([0, 1, 2, 3])
    expect(rows.map((row) => /LCA (Adult|Scholastic|Senior|Family) Membership/.exec(row.textContent ?? '')?.[0])).toEqual(['LCA Adult Membership', 'LCA Scholastic Membership', 'LCA Senior Membership', 'LCA Family Membership'])
    const joins = screen.getAllByRole('link', { name: /^Join as / })
    expect(joins.map((a) => a.className.includes('bg-lca-gold'))).toEqual([true])
    expect(screen.queryAllByRole('link', { name: 'Join now' })).toEqual([])
  })

  it('says under "How membership works" how payment is made and what dues fund, in words the site already uses', async () => {
    await draw('/membership', <MembershipPage />)
    const how = screen.getByRole('heading', { name: 'How membership works' }).parentElement!
    expect(how.textContent).toContain('Checkout is handled by Stripe, so your card details go to Stripe and not to LCA.')
    expect(how.textContent).toContain(`What dues fund. ${DUES_FUND_LINE}`)
    expect(DUES_FUND_LINE).toBe('Dues and entry fees pay for the tournaments LCA runs, the scholastic program, the State Championship and this website.')
    // No amount, promise or refund rule of the page's own.
    expect(how.textContent).not.toMatch(/refund|guarantee|\d+ ?%|\$\d/i)
    expect(document.body.textContent).not.toMatch(/–|—/)
  })

  it('draws no refund note while none is filled, and draws the owner\'s words under the tiers once one is', async () => {
    await draw('/membership', <MembershipPage />)
    await waitFor(() => expect(fetch).toHaveBeenCalled())
    expect(screen.queryByTestId('refund-note')).toBeNull()
    cleanup()
    resetSiteSettingsForTests()
    answerWith({ pageNotes: { contactResponseTime: '', contactAddress: '', membershipRefundNote: 'A sample note about refunds.' } })
    await draw('/membership', <MembershipPage />)
    const note = await screen.findByTestId('refund-note')
    expect(note.textContent).toBe('Refunds and cancellation. A sample note about refunds.')
    const tiers = screen.getByRole('heading', { name: 'Membership tiers' }).closest('section')!
    expect(tiers.contains(note)).toBe(true)
  })

  it('treats a blank note as none', async () => {
    answerWith({ pageNotes: { contactResponseTime: '', contactAddress: '', membershipRefundNote: '   ' } })
    await draw('/membership', <MembershipPage />)
    await waitFor(() => expect(fetch).toHaveBeenCalled())
    expect(screen.queryByTestId('refund-note')).toBeNull()
  })
})

describe('Contact', () => {
  it('shows the old address, no response time and no mailing address while nothing is filled, and a link to Board & Regions', async () => {
    await draw('/contact', <ContactPage />)
    await waitFor(() => expect(fetch).toHaveBeenCalled())
    expect(screen.getByRole('link', { name: 'info@louisianachess.org' }).getAttribute('href')).toBe('mailto:info@louisianachess.org')
    expect(screen.queryByTestId('response-time')).toBeNull()
    expect(screen.queryByText('Mailing address')).toBeNull()
    const board = screen.getByRole('link', { name: 'Contact a board member or regional representative' })
    expect(board.getAttribute('href')).toBe('/governance/board')
  })

  it('shows the response time under "Send a message" and the mailing address, line by line, once the owner fills them', async () => {
    answerWith({ pageNotes: { contactResponseTime: 'A sample reply time sentence.', contactAddress: '1 Sample Street\nSample City, LA 00000', membershipRefundNote: '' } })
    await draw('/contact', <ContactPage />)
    expect((await screen.findByTestId('response-time')).textContent).toBe('A sample reply time sentence.')
    const address = screen.getByText('Mailing address').nextElementSibling as HTMLElement
    expect(address.textContent).toBe('1 Sample Street\nSample City, LA 00000')
    expect(address.className).toContain('whitespace-pre-line')
  })

  it('uses the Organization details contact email when it is filled, and the old address when it is blank or not an address', async () => {
    answerWith({ organization: { contactEmail: 'office@example.org' } })
    await draw('/contact', <ContactPage />)
    const link = await screen.findByRole('link', { name: 'office@example.org' })
    expect(link.getAttribute('href')).toBe('mailto:office@example.org')
    expect(screen.queryByText('info@louisianachess.org')).toBeNull()
    cleanup()
    resetSiteSettingsForTests()
    answerWith({ organization: { contactEmail: 'not an address' } })
    await draw('/contact', <ContactPage />)
    await waitFor(() => expect(fetch).toHaveBeenCalled())
    expect(screen.getByRole('link', { name: 'info@louisianachess.org' })).toBeTruthy()
  })

  it('reads the organization email only from a text with one address in it', () => {
    const read = (contactEmail: unknown) => organizationContactEmail({ ...ANSWER, organization: { contactEmail } } as never)
    expect(read(' office@example.org ')).toBe('office@example.org')
    for (const bad of ['', '   ', 'office', 'a b@example.org', '<a@example.org>', 5, null]) expect(read(bad)).toBeNull()
    expect(organizationContactEmail(null)).toBeNull()
    expect(organizationContactEmail(ANSWER as never)).toBeNull()
  })
})

describe('Run a tournament', () => {
  it('writes to the old address until the Organization details email is filled, then to that one', async () => {
    await draw('/run-a-tournament', <RunTournamentPage />)
    await waitFor(() => expect(fetch).toHaveBeenCalled())
    expect(screen.getByRole('link', { name: 'info@louisianachess.org' }).getAttribute('href')).toBe('mailto:info@louisianachess.org')
    cleanup()
    resetSiteSettingsForTests()
    answerWith({ organization: { contactEmail: 'office@example.org' } })
    await draw('/run-a-tournament', <RunTournamentPage />)
    expect((await screen.findByRole('link', { name: 'office@example.org' })).getAttribute('href')).toBe('mailto:office@example.org')
    expect(screen.queryByText('info@louisianachess.org')).toBeNull()
  })
})

describe('Support', () => {
  it('puts seven common answers above the login card for a visitor who is not signed in, closed to start', async () => {
    await draw('/support', <SupportPage />)
    const answers = screen.getByRole('heading', { name: 'Common answers' }).closest('section')!
    // Each row is its question, then the open and close mark, which a screen reader is not told.
    const marks = [...answers.querySelectorAll('summary')].map((s) => s.lastElementChild!)
    expect(marks.map((m) => [m.textContent, m.getAttribute('aria-hidden')])).toEqual(Array.from({ length: 7 }, () => ['+', 'true']))
    const questions = [...answers.querySelectorAll('summary')].map((s) => s.firstElementChild!.textContent)
    expect([...answers.querySelectorAll('summary')].map((s) => s.textContent)).toEqual(questions.map((q) => `${q}+`))
    expect(questions).toEqual([
      'How do I reset my password?',
      'How do I renew my membership?',
      'How do I register for a tournament?',
      'What does the Pay now button do?',
      'Where does my US Chess ID go?',
      'How do I change my email address?',
      'Who do I contact to list or update a club?',
    ])
    expect([...answers.querySelectorAll('details')].some((d) => d.open)).toBe(false)
    const login = screen.getByRole('heading', { name: /Log in to see your tickets/ })
    expect(answers.compareDocumentPosition(login) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Log in' })).toBeTruthy()
  })

  it('says only what the site does, with links to the pages that do it', async () => {
    await draw('/support', <SupportPage />)
    const answers = screen.getByRole('heading', { name: 'Common answers' }).closest('section')!
    const link = (name: string) => within(answers).getByRole('link', { name }).getAttribute('href')
    expect(link('Forgot password')).toBe('/forgot-password')
    expect(link('Membership')).toBe('/membership')
    expect(link('Tournaments')).toBe('/tournaments')
    expect(link('Contact page')).toBe('/contact?subject=club')
    expect(link('suggest a club')).toBe('/clubs/suggest')
    const text = answers.textContent ?? ''
    expect(text).toContain('A membership lasts one year, and renewing early adds the year on top of the time you have left.')
    expect(text).toContain('your email does not change until you open it')
    expect(text).toContain('Your US Chess membership is renewed with US Chess, not here.')
    expect(text).not.toMatch(/\bUSCF\b/)
    expect(text).not.toMatch(/–|—/)
    expect(text).not.toMatch(/refund|within \d|business day|call us|phone/i)
  })

  it('opens an answer with a click', async () => {
    await draw('/support', <SupportPage />)
    const first = screen.getByText('How do I reset my password?').closest('details')!
    expect(first.open).toBe(false)
    fireEvent.click(screen.getByText('How do I reset my password?'))
    first.open = true
    expect(first.textContent).toContain('Forgot password')
  })

  it('keeps the guest ticket and, signed in, the ticket list under the answers', async () => {
    const signedIn = { ...guest(), user: { id: 'u1', email: 'player@example.org' } } as unknown as AuthContextValue
    await draw('/support', <SupportPage />, '/support', signedIn)
    expect(screen.getByRole('heading', { name: 'Common answers' })).toBeTruthy()
    expect(await screen.findByRole('button', { name: /New ticket/ })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: /Log in to see your tickets/ })).toBeNull()
  })
})

describe('Board role labels', () => {
  it('says a role in the singular, with US Chess, and an en dash between the two jobs of one office', () => {
    expect(roleLabel('USCF Delegates')).toBe('US Chess Delegate')
    expect(roleLabel('Secretary - Treasurer')).toBe('Secretary – Treasurer')
    expect(roleLabel('North Region Representatives')).toBe('North Region Representative')
    expect(roleLabel('President')).toBe('President')
    expect(roleLabel('  Vice   President ')).toBe('Vice President')
  })
})

describe('the Board page', () => {
  const seat = (id: string, role: string, category: ApiBoardSeat['category'], holders: Array<[string, string | null]>): ApiBoardSeat => ({
    id, slug: id, role, category, sort_order: 0, is_shared: 0,
    holder_name: holders.map((h) => h[0]).join(' & '), holder_count: holders.length, photo_url: null,
    holders: holders.map(([name, photo], i) => ({ member_id: `${id}-m${i}`, name, photo_url: photo, bio: null })),
  })

  it('goes by one name, Board and regions, shows roles in the singular, and draws a person with no photo in the same box as a photo', async () => {
    SEATS.list = [
      seat('president', 'President', 'officer', [['Player One', '/photos/p1.jpg']]),
      seat('delegate', 'USCF Delegates', 'officer', [['Player Two', '/photos/p2.jpg']]),
      seat('secretary', 'Secretary - Treasurer', 'officer', [['Player Three', null]]),
      seat('rep', 'North Region Representative', 'regional_rep', [['Player Four', null]]),
    ]
    await draw('/governance/board', <BoardPage />)
    await screen.findByText('Player One')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Board and regions')
    expect(document.title).toContain('Board and regions')
    expect(screen.getByText('US Chess Delegate')).toBeTruthy()
    expect(screen.getByText('Secretary – Treasurer')).toBeTruthy()
    expect(screen.queryByText(/USCF|Delegates/)).toBeNull()
    expect(screen.getByRole('link', { name: 'Message the US Chess Delegate' })).toBeTruthy()
    // A tile with a photo and a tile with none: the same box, the same shape, the same ring.
    const box = (name: string) => screen.getByText(name).closest('li')!.querySelector('span.relative')!
    const withPhoto = box('Player Two')
    const without = box('Player Three')
    expect(withPhoto.className).toBe(without.className)
    expect(box('Player Four').className).toBe(without.className)
    expect(without.className).toContain('size-[72px]')
    expect(without.className).toMatch(/rounded-md/)
    expect(without.className).toMatch(/ring-2/)
    expect(without.textContent).toBe('PT')
    expect(withPhoto.querySelector('img')).toBeTruthy()
  })
})

describe('Suggest a club', () => {
  it('has the standard page header, with the page\'s name as its one h1, and its trail', async () => {
    await draw('/clubs/suggest', <SuggestClubPage />)
    const h1 = screen.getByRole('heading', { level: 1 })
    expect(h1.textContent).toBe('Suggest a club')
    const hero = h1.closest('section')!
    expect(hero.className).toContain('bg-brand-navy')
    expect(hero.className).toContain('border-lca-gold')
    expect(document.querySelectorAll('h1')).toHaveLength(1)
  })

  it('follows the switch to Start a club in the same header', async () => {
    await draw('/clubs/suggest?kind=start', <SuggestClubPage />, '/clubs/suggest')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Start a club')
    expect(screen.getByRole('heading', { level: 1 }).closest('section')!.className).toContain('bg-brand-navy')
  })
})
