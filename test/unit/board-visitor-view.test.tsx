// @vitest-environment jsdom
//
// The Board page as a visitor sees it with the boardBios switch on (Option B
// of the governance photo review; with it off the page is drawn as before,
// which test/unit/heritage-layout.test.tsx holds to the attribute): the first officer with someone in the seat featured, with a large
// photo, their short bio and a Message button for the seat; the other
// officers in a grid of square photos, one entry for each holder of a shared
// seat; the regional representatives in rows with a round photo. Each entry
// names its role first, above the name, in bold capitals in the ink colour,
// so it is told apart by its place, weight and capitals as well as colour.
// An open seat keeps its role and an offer to serve. Every name is made up.
import { act, cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ApiBoardSeat } from '@/lib/api'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: { ...real.FEATURES, boardBios: true } }
})

const seat = (id: string, role: string, category: ApiBoardSeat['category'], holders: Array<[string, string | null, string | null]>, extra: Partial<ApiBoardSeat> = {}): ApiBoardSeat => ({
  id, slug: id, role, category, sort_order: 0, is_shared: holders.length > 1 ? 1 : 0,
  holder_name: holders.length ? holders.map((h) => h[0]).join(' & ') : 'TBD', holder_count: holders.length, photo_url: null,
  holders: holders.map(([name, photo, bio], i) => ({ member_id: `${id}-m${i}`, name, photo_url: photo, bio })), ...extra,
})
const SEATS: ApiBoardSeat[] = [
  seat('president', 'President', 'officer', [['Player One', '/photos/p1.jpg', 'Plays the Saturday open.']]),
  seat('delegate', 'US Chess Delegate', 'officer', [['Player Two', null, null], ['Player Three', '/photos/p3.jpg', 'Rated since 2009.']]),
  seat('scholastic', 'Scholastic Coordinator', 'officer', []),
  seat('rep-north', 'North Region Representative', 'regional_rep', [['Player Four', null, null]]),
  seat('rep-south', 'South Region Representative', 'regional_rep', [], { holder_name: 'Player Five', bio: 'Typed for the seat.' }),
]

vi.mock('@/lib/api', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/api')>()
  return { ...real, getBoardSeats: async () => SEATS, getBoardMembers: async () => [] }
})

const { BoardPage } = await import('@/pages/BoardPage')
const { AuthContext } = await import('@/contexts/auth-context')
const { visitor } = await import('./helpers/heritagePages')

afterEach(cleanup)

async function draw() {
  await act(async () => {
    render(
      <AuthContext.Provider value={visitor('member')}>
        <MemoryRouter initialEntries={['/governance/board']}>
          <Routes><Route path="/governance/board" element={<BoardPage />} /></Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    )
  })
  await screen.findByText('Player One')
}

/** The role label of the entry holding the name given: the element just before the name. */
const roleBefore = (name: string) => screen.getByText(name).previousElementSibling as HTMLElement

describe('the Board page for a visitor', () => {
  it('features the first officer in a seat: role over the name, the bio and a Message button for the seat', async () => {
    await draw()
    const featured = screen.getByText('Player One').closest('article')!
    expect(within(featured).getByText('President')).toBe(roleBefore('Player One'))
    expect(within(featured).getByText('Plays the Saturday open.')).toBeTruthy()
    expect(within(featured).getByRole('link', { name: /Message the President/ }).getAttribute('href')).toBe('/contact?to=president')
    expect(featured.querySelector('img')!.getAttribute('src')).toBe('/photos/p1.jpg')
  })

  it('names every role first in bold capitals in the ink colour, never by colour alone', async () => {
    await draw()
    for (const name of ['Player One', 'Player Two', 'Player Three', 'Player Four', 'Player Five']) {
      const role = roleBefore(name)
      expect(role.className).toContain('uppercase')
      expect(role.className).toContain('font-bold')
      expect(role.className).toContain('text-ink')
    }
  })

  it('gives each holder of a shared seat an entry of their own, with the seat\'s role and its Message link', async () => {
    await draw()
    expect(roleBefore('Player Two').textContent).toBe('US Chess Delegate')
    expect(roleBefore('Player Three').textContent).toBe('US Chess Delegate')
    const links = screen.getAllByRole('link', { name: 'Message the US Chess Delegate' })
    expect(links).toHaveLength(2)
    for (const link of links) expect(link.getAttribute('href')).toBe('/contact?to=delegate')
    expect(screen.getByText('Rated since 2009.')).toBeTruthy()
    expect(screen.queryByText('Player Two & Player Three')).toBeNull()
  })

  it('keeps an open seat\'s role and an offer to serve', async () => {
    await draw()
    const open = screen.getByText('Scholastic Coordinator').closest('li')!
    expect(within(open).getByText('This seat is currently open')).toBeTruthy()
    expect(within(open).getByRole('link', { name: 'Interested in serving? Contact us' }).getAttribute('href')).toBe('/contact?to=scholastic')
  })

  it('draws the representatives as rows, an unlinked seat with its typed name and its own bio', async () => {
    await draw()
    const row = screen.getByText('Player Five').closest('li')!
    expect(within(row).getByText('South Region Representative')).toBeTruthy()
    expect(within(row).getByText('Typed for the seat.')).toBeTruthy()
    expect(screen.getByText('Player Four').closest('li')!.textContent).toContain('North Region Representative')
  })
})
