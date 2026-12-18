// @vitest-environment jsdom
//
// The Board page as a visitor sees it with the boardBios switch on (Option B
// of the governance photo review; with it off the page is drawn as before,
// which test/unit/heritage-layout.test.tsx holds to the attribute): every
// officer a card with a 72 pixel square photo, their short bio and a Message
// link for the seat, the President's first and across the row; one entry for
// each holder of a shared seat; the regional representatives in the same grid, with the same photo,
// role label and room for a bio, so they carry the officers' weight. Each entry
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
  it('puts the President first, across the row, with the same card as everyone: role over the name, the bio and a Message link for the seat', async () => {
    await draw()
    const first = screen.getByText('Player One').closest('li')!
    expect(first.parentElement!.firstElementChild).toBe(first)
    expect(first.className).toContain('sm:col-span-2')
    expect(within(first).getByText('President')).toBe(roleBefore('Player One'))
    expect(within(first).getByText('Plays the Saturday open.')).toBeTruthy()
    expect(within(first).getByRole('link', { name: /Message the President/ }).getAttribute('href')).toBe('/contact?to=president')
    expect(first.querySelector('img')!.getAttribute('src')).toBe('/photos/p1.jpg')
  })

  it('draws every photo, initials tile and open seat at 72 pixels, the President\'s included', async () => {
    await draw()
    const boxes = screen.getAllByRole('listitem').map((li) => li.firstElementChild as HTMLElement).filter((el) => el.matches('span'))
    expect(boxes.length).toBeGreaterThan(3)
    for (const el of boxes) {
      const box = el.className
      expect(box).toContain('size-[72px]')
      expect(box).not.toMatch(/size-(20|24)|w-(32|40|48)/)
    }
    expect((screen.getByText('Player One').closest('li')!.firstElementChild as HTMLElement).className).toContain('size-[72px]')
  })

  it('does not span the row for any other card but the President\'s', async () => {
    await draw()
    expect(screen.getAllByRole('listitem').filter((el) => el.className.includes('sm:col-span-2'))).toHaveLength(1)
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

  it('gives the representatives the officers\' weight: the same grid, photo, role label and bio room', async () => {
    await draw()
    const officer = screen.getByText('Player Three').closest('li')!
    const rep = screen.getByText('Player Five').closest('li')!
    // The same grid; only the rule for a last card running the full row differs, as the President's card before the others counts as one.
    expect(rep.parentElement!.className.split(' ').slice(0, 3)).toEqual(officer.parentElement!.className.split(' ').slice(0, 3))
    expect(officer.parentElement!.className).toContain('nth-child(even)')
    expect(rep.parentElement!.className).toContain('nth-child(odd)')
    expect(roleBefore('Player Five').className).toBe(roleBefore('Player Three').className)
    expect(screen.getByText('Player Five').className).toBe(screen.getByText('Player Three').className)
    expect(within(rep).getByText('Typed for the seat.').className).toBe(within(officer).getByText('Rated since 2009.').className)
    const photo = (li: HTMLElement) => li.querySelector('img, span[aria-hidden]')!.className
    expect(photo(rep)).toBe(photo(screen.getByText('Player Two').closest('li')!))
    expect(within(rep).getByText('South Region Representative')).toBeTruthy()
    expect(screen.getByText('Player Four').closest('li')!.textContent).toContain('North Region Representative')
  })
})
