// @vitest-environment jsdom
//
// Small fixes on a handful of pages, each held by what a visitor reads:
// - Log in: the card's title is "Log in", and a person sent here from a Renew link reads one line saying so;
// - an event address with no event draws the same page as an unknown address, titled "Tournament not found", with a
//   button back to Tournaments;
// - the Clubs search says what to type; a club with no meeting times has one gray line and nothing else in its row,
//   and where to suggest an update is said once above the list;
// - a club page's meeting sentence is said once, so About leaves out a description that is that sentence;
// - the reigning champion's card holds the photo at its left edge and the number and years of titles, and says when the
//   next championship is only where a date is listed.
// Every name, club and address here is made up.
import './holdLookOff'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/mfa', () => ({ needsChallenge: async () => false, listTotpFactors: async () => [], verifyTotpCode: async () => {} }))

const { LoginPage } = await import('@/pages/LoginPage')
const { NotFoundBody } = await import('@/components/NotFoundBody')
const { NotFoundPage } = await import('@/pages/NotFoundPage')
const { ClubCard } = await import('@/areas/clubs/components/ClubCard')
const { ReigningChampions } = await import('@/areas/events/components/ChampionHeadlines')
const { nextChampionship } = await import('@/areas/events/reigning')
const { repeatsStatement, clubPageSections } = await import('@domain/clubs/sections')

afterEach(cleanup)

const ROOT = join(__dirname, '../..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')

function login(state?: { from: string }) {
  const auth = { user: null, loading: false, signIn: vi.fn(), syncMember: async () => {}, refreshAssurance: async () => {} } as unknown as AuthContextValue
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[{ pathname: '/login', state }]}><LoginPage /></MemoryRouter>
    </AuthContext.Provider>,
  )
}

describe('Log in', () => {
  it('titles the card "Log in", as the page is, and not "Member login"', () => {
    login()
    expect(screen.getByRole('heading', { level: 1, name: 'Log in' })).toBeTruthy()
    expect(screen.queryByText('Member login')).toBeNull()
    // The card's header holds its title, "Log in", above the line that says what to enter.
    const header = screen.getByText('Enter your email and password to sign in to your account.').parentElement!
    expect(within(header).getByText('Log in')).toBeTruthy()
  })

  it('says one line above the form to a person who came from a Renew link, and the usual line to anyone else', () => {
    login({ from: '/renew?tier=family' })
    expect(screen.getByText(/^Log in to renew your membership\./)).toBeTruthy()
    cleanup()
    login()
    expect(screen.queryByText(/renew your membership/)).toBeNull()
    expect(screen.getByText('Enter your email and password to sign in to your account.')).toBeTruthy()
  })
})

describe('the page for something that is not there', () => {
  const draw = (element: React.ReactElement) => render(<MemoryRouter>{element}</MemoryRouter>)

  it('an unknown address keeps its words and its two ways out', () => {
    draw(<NotFoundPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Home' }).getAttribute('href')).toBe('/')
    expect(screen.getByRole('link', { name: 'Tournaments' }).getAttribute('href')).toBe('/tournaments')
  })

  it('an event with no event draws the same page, titled for it, with a button back to Tournaments', () => {
    draw(<NotFoundBody title="Tournament not found" line="The tournament you asked for is not here." back={{ to: '/tournaments', label: 'Back to tournaments' }} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Tournament not found' })).toBeTruthy()
    const back = screen.getByRole('link', { name: 'Back to tournaments' })
    expect(back.getAttribute('href')).toBe('/tournaments')
    expect(back.className).toContain('min-h-11')
    expect(screen.getByRole('link', { name: 'Home' }).getAttribute('href')).toBe('/')
  })

  it('the event page draws it for an address with no event', () => {
    const page = read('src/pages/TournamentDetailPage.tsx')
    expect(page).toContain('<NotFoundBody')
    expect(page).toContain('title="Tournament not found"')
    expect(page).toContain("label: 'Back to tournaments'")
  })
})

describe('the tournaments panel', () => {
  it('draws an organizer\'s email beside an envelope, not a globe', () => {
    const page = read('src/pages/TournamentsPage.tsx')
    expect(page).toMatch(/<Mail className=[^>]*\/>\s*<span className="break-all">\{t\.contact\}/)
    expect(page).not.toMatch(/\bGlobe\b/)
  })
})

describe('a club with no meeting times in the directory', () => {
  const club = { id: 'c1', slug: 'example-chess-club', name: 'Example Chess Club', city: 'Example City', statement: null, description: 'A made up club.' }

  it('has one gray line and no description or suggestion in its row', () => {
    render(<MemoryRouter><ClubCard club={club} /></MemoryRouter>)
    const row = screen.getByRole('link')
    expect(row.textContent).toBe('Example Chess Club · Example CityMeeting times not listed yet')
    expect(within(row).getByText('Meeting times not listed yet').className).toContain('text-muted-foreground')
    expect(row.querySelectorAll('a, button')).toHaveLength(0)
  })

  it('says what to type in the search field, and where to suggest an update once, above the list', () => {
    expect(read('src/areas/clubs/directoryWords.ts')).toContain("export const FIELD_HINT = 'Town, ZIP or club name'")
    expect(read('src/areas/clubs/components/PlaceField.tsx')).toContain('placeholder={FIELD_HINT}')
    const directory = read('src/areas/clubs/components/ClubDirectory.tsx')
    expect(directory.match(/\{SUGGEST_HINT\}/g)).toHaveLength(1)
    expect(read('src/areas/clubs/directoryWords.ts')).toContain("'Know when a club meets? Open its page and press Suggest an update.'")
  })
})

describe('a club page says how the club meets once', () => {
  it('a description that is the meeting sentence, whatever its spaces and capitals, repeats it', () => {
    expect(repeatsStatement('Saturdays at 10 AM at the library.', 'saturdays at 10 am  at the library.')).toBe(true)
    expect(repeatsStatement('A friendly club.', 'Saturdays at 10 AM.')).toBe(false)
    expect(repeatsStatement(null, 'Saturdays at 10 AM.')).toBe(false)
    expect(repeatsStatement('Saturdays at 10 AM.', null)).toBe(false)
  })

  const content = { aboutText: 'Saturdays at 10 AM.', costText: null, welcomeText: null, links: [], weekendPlay: false, scholasticFriendly: false, statement: 'Saturdays at 10 AM.', places: 1, events: 0, news: 0, photos: 0 }

  it('leaves About out when that is all it would say, and keeps it when it has more', () => {
    expect(clubPageSections(content)).toEqual(['when_and_where', 'contact'])
    expect(clubPageSections({ ...content, costText: 'Free.' })).toEqual(['about', 'when_and_where', 'contact'])
    expect(clubPageSections({ ...content, aboutText: 'A friendly club.' })).toEqual(['about', 'when_and_where', 'contact'])
  })
})

describe('the reigning champion\'s card', () => {
  const win = (id: string, year: number) => ({ id, year, title: 'Louisiana State Champion', notes: null, shared: false, tournamentId: null, tournamentName: null })
  const entry = (wins: ReturnType<typeof win>[]) => ({ anchor: 'state-sample-champion', name: 'Sample Champion', firstYear: wins[wins.length - 1].year, lastYear: wins[0].year, photoUrl: null, chessTitle: null, wins })
  const reigning = (wins: ReturnType<typeof win>[]) => [{
    title: 'Louisiana State Champion',
    year: wins[0].year,
    holders: [{ row: { id: wins[0].id, year: wins[0].year, title: 'Louisiana State Champion', champion: 'Sample Champion', notes: null, tournament_id: null, tournament_name: null, kind: 'state' as const, photo_url: null, results_id: null }, entry: entry(wins) }],
  }]
  const next = { id: 'next-open', name: 'Sample State Championship', date: '2027-09-04', end_date: '2027-09-06', location: 'Example City, LA', status: 'upcoming' as const }
  const draw = (wins: ReturnType<typeof win>[], upcoming: typeof next | null) =>
    render(<MemoryRouter><ReigningChampions reigning={reigning(wins)} onEvery={() => {}} next={upcoming} /></MemoryRouter>)

  it('says how many titles and in which years, beside the name', () => {
    draw([win('a', 2026), win('b', 2023), win('c', 2019)], null)
    const facts = document.querySelector('[data-slot="champion-titles"]')!
    expect(facts.textContent).toBe('Titles3Years2026, 2023, 2019')
  })

  it('says "First title" alone for a first title, and draws no row for the next championship where none is listed', () => {
    draw([win('a', 2026)], null)
    expect(document.querySelector('[data-slot="champion-titles"]')!.textContent).toBe('TitlesFirst title')
    expect(document.querySelector('[data-slot="next-championship"]')).toBeNull()
  })

  it('draws the next championship, with its dates and a link to it, where one is listed', () => {
    draw([win('a', 2026)], next)
    const row = document.querySelector('[data-slot="next-championship"]')!
    expect(row.textContent).toContain('Next championship')
    expect(row.textContent).toContain('Details')
    expect(within(row as HTMLElement).getByRole('link').getAttribute('href')).toBe('/tournaments/next-open')
  })

  it('holds the photo at the card\'s left edge, 150 pixels wide, and the card at no padding of its own', () => {
    draw([win('a', 2026)], null)
    const photo = document.querySelector('[aria-hidden="true"].self-stretch')!
    expect(photo.className).toContain('min-[360px]:w-[150px]')
    const card = photo.closest('[class*="overflow-hidden"]')!
    expect(card.className).toContain('rounded-2xl')
    expect(card.className).not.toMatch(/\bp-\d/)
  })

  it('takes as next only a championship that has not ended', () => {
    const past = { ...next, id: 'past', date: '2026-03-01', end_date: null }
    expect(nextChampionship([past, next], new Date(2026, 11, 18))?.id).toBe('next-open')
    expect(nextChampionship([past], new Date(2026, 11, 18))).toBeNull()
    expect(nextChampionship([], new Date(2026, 11, 18))).toBeNull()
  })
})

describe('the routes the page draws', () => {
  it('Log in is drawn at /login', () => {
    const auth = { user: null, loading: false, signIn: vi.fn(), syncMember: async () => {}, refreshAssurance: async () => {} } as unknown as AuthContextValue
    render(<AuthContext.Provider value={auth}><MemoryRouter initialEntries={['/login']}><Routes><Route path="/login" element={<LoginPage />} /></Routes></MemoryRouter></AuthContext.Provider>)
    expect(screen.getByRole('button', { name: 'Log in' })).toBeTruthy()
  })
})
