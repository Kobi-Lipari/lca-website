// @vitest-environment jsdom
//
// Help for the Board page's photos and bios while boardBios is on: which
// entries still need a photo or a bio (src/areas/governance/boardEntries.ts),
// the reminder on My Profile (BoardEntryPrompt) and the list in Admin, Board
// seats (BoardPageChecklist). An open seat needs nothing; a shared seat names
// each holder; "Not now" is kept in this browser and a blocked storage only
// means the reminder comes back. Every name is made up.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiBoardSeat } from '@/lib/api'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
const viewOnly = vi.hoisted(() => ({ on: false }))
vi.mock('@/hooks/useViewOnly', () => ({ useViewOnly: () => viewOnly.on }))
const flags = vi.hoisted(() => ({ boardPhotosSelf: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (key === 'boardPhotosSelf' ? flags.boardPhotosSelf : Reflect.get(target, key)),
    }),
  }
})

const seat = (id: string, role: string, holders: Array<[string, string, string | null, string | null]>, extra: Partial<ApiBoardSeat> = {}): ApiBoardSeat => ({
  id, slug: id, role, category: 'officer', sort_order: 0, is_shared: holders.length > 1 ? 1 : 0,
  holder_name: holders.length ? holders.map((h) => h[1]).join(' & ') : 'TBD', holder_count: holders.length, photo_url: null,
  holders: holders.map(([member_id, name, photo_url, bio]) => ({ member_id, name, photo_url, bio })), ...extra,
})

let SEATS: ApiBoardSeat[] = []
let fail = false
vi.mock('@/lib/api', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/api')>()
  return { ...real, getBoardSeats: async () => { if (fail) throw new Error('down'); return SEATS } }
})

const { boardEntryGaps, boardPromptKey, missingWords, seatCardId } = await import('@/areas/governance/boardEntries')
const { BoardEntryPrompt } = await import('@/areas/governance/components/BoardEntryPrompt')
const { BoardPageChecklist } = await import('@/areas/governance/components/BoardPageChecklist')

const FULL = seat('president', 'President', [['m1', 'Player One', '/p1.jpg', 'Plays on Saturdays.']])
const NO_PHOTO = seat('treasurer', 'Treasurer', [['m2', 'Player Two', null, 'Keeps the books.']])
const SHARED = seat('delegate', 'US Chess Delegate', [['m3', 'Player Three', '/p3.jpg', null], ['m4', 'Player Four', null, null]])
const OPEN = seat('scholastic', 'Scholastic Coordinator', [])
const UNLINKED = seat('rep-south', 'South Region Representative', [], { holder_name: 'Player Five', photo_url: null, bio: 'Typed for the seat.' })

beforeEach(() => {
  SEATS = [FULL, NO_PHOTO, SHARED, OPEN, UNLINKED]
  fail = false
  flags.boardPhotosSelf = false
  viewOnly.on = false
  window.localStorage.clear()
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const draw = async (ui: React.ReactElement) => {
  await act(async () => {
    render(<MemoryRouter>{ui}</MemoryRouter>)
  })
}

describe('boardEntryGaps', () => {
  it('names each entry with no photo or no bio, one per holder of a shared seat, and skips an open seat and a complete one', () => {
    expect(boardEntryGaps(SEATS)).toEqual([
      { seatId: 'treasurer', role: 'Treasurer', memberId: 'm2', name: 'Player Two', needsPhoto: true, needsBio: false },
      { seatId: 'delegate', role: 'US Chess Delegate', memberId: 'm3', name: 'Player Three', needsPhoto: false, needsBio: true },
      { seatId: 'delegate', role: 'US Chess Delegate', memberId: 'm4', name: 'Player Four', needsPhoto: true, needsBio: true },
      { seatId: 'rep-south', role: 'South Region Representative', memberId: undefined, name: 'Player Five', needsPhoto: true, needsBio: false },
    ])
  })
  it('says what is missing in plain words, and names the card a link opens on', () => {
    expect(missingWords({ needsPhoto: true, needsBio: true })).toBe('a photo and a short bio')
    expect(missingWords({ needsPhoto: true, needsBio: false })).toBe('a photo')
    expect(missingWords({ needsPhoto: false, needsBio: true })).toBe('a short bio')
    expect(seatCardId('treasurer')).toBe('seat-card-treasurer')
  })
})

describe('the reminder on My Profile', () => {
  it('tells a holder with no photo and no bio, and points to an LCA admin while boardPhotosSelf is off', async () => {
    await draw(<BoardEntryPrompt memberId="m4" />)
    const box = await screen.findByRole('region', { name: 'Your entry on the Board page' })
    expect(box.textContent).toContain('Your entry as US Chess Delegate has no photo and no short bio yet.')
    expect(within(box).getByRole('link', { name: 'Send them to an LCA admin' }).getAttribute('href')).toBe('/contact')
  })

  it('points to the boxes below while boardPhotosSelf is on', async () => {
    flags.boardPhotosSelf = true
    await draw(<BoardEntryPrompt memberId="m2" />)
    const box = await screen.findByRole('region', { name: 'Your entry on the Board page' })
    expect(box.textContent).toContain('has no photo yet.')
    expect(within(box).getByRole('link', { name: 'Add them below' }).getAttribute('href')).toBe('#board-photo-heading')
  })

  it('draws nothing for a complete entry, for someone the page does not list, or when the list cannot be read', async () => {
    await draw(<BoardEntryPrompt memberId="m1" />)
    await draw(<BoardEntryPrompt memberId="m-nobody" />)
    fail = true
    await draw(<BoardEntryPrompt memberId="m4" />)
    expect(screen.queryByRole('region', { name: 'Your entry on the Board page' })).toBeNull()
  })

  it('"Not now" hides it and keeps that in this browser', async () => {
    await draw(<BoardEntryPrompt memberId="m4" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Not now' }))
    expect(screen.queryByRole('region', { name: 'Your entry on the Board page' })).toBeNull()
    expect(window.localStorage.getItem(boardPromptKey('m4'))).toBe('1')
    cleanup()
    await draw(<BoardEntryPrompt memberId="m4" />)
    expect(screen.queryByRole('region', { name: 'Your entry on the Board page' })).toBeNull()
    // Kept for that member alone: another member on the same browser still sees theirs.
    cleanup()
    await draw(<BoardEntryPrompt memberId="m2" />)
    expect(await screen.findByRole('region', { name: 'Your entry on the Board page' })).toBeTruthy()
  })

  it('reads the list again when the photo or bio changes below, and goes once nothing is missing', async () => {
    let view: ReturnType<typeof render> | undefined
    await act(async () => { view = render(<MemoryRouter><BoardEntryPrompt memberId="m2" version={0} /></MemoryRouter>) })
    expect(await screen.findByRole('region', { name: 'Your entry on the Board page' })).toBeTruthy()
    SEATS = [FULL, seat('treasurer', 'Treasurer', [['m2', 'Player Two', '/p2.jpg', 'Keeps the books.']])]
    await act(async () => { view!.rerender(<MemoryRouter><BoardEntryPrompt memberId="m2" version={1} /></MemoryRouter>) })
    expect(screen.queryByRole('region', { name: 'Your entry on the Board page' })).toBeNull()
  })

  it('with storage blocked, "Not now" still hides it for now and nothing throws', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })
    await draw(<BoardEntryPrompt memberId="m4" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Not now' }))
    expect(screen.queryByRole('region', { name: 'Your entry on the Board page' })).toBeNull()
  })
})

describe('the Board page list in Admin', () => {
  it('lists each entry that needs something, with a link to its seat\'s card on the Board page', async () => {
    await draw(<BoardPageChecklist />)
    const list = await screen.findByRole('list')
    const rows = within(list).getAllByRole('listitem')
    expect(rows.map((r) => r.textContent)).toEqual([
      'TreasurerPlayer Two:  needs a photoAdd on the Board page, for Player Two, Treasurer',
      'US Chess DelegatePlayer Three:  needs a short bioAdd on the Board page, for Player Three, US Chess Delegate',
      'US Chess DelegatePlayer Four:  needs a photo and a short bioAdd on the Board page, for Player Four, US Chess Delegate',
      'South Region RepresentativePlayer Five:  needs a photoAdd on the Board page, for Player Five, South Region Representative',
    ])
    expect(within(rows[0]).getByRole('link').getAttribute('href')).toBe('/governance/board#seat-card-treasurer')
    expect(screen.getByText('4 entries need something before the Board page looks complete.')).toBeTruthy()
  })

  it('gives a view-only seat a link to the public page, not to a card it cannot edit', async () => {
    viewOnly.on = true
    await draw(<BoardPageChecklist />)
    const links = await screen.findAllByRole('link', { name: /^See the Board page/ })
    expect(links).toHaveLength(4)
    for (const link of links) expect(link.getAttribute('href')).toBe('/governance/board')
  })

  it('says so in one line when every entry is complete', async () => {
    SEATS = [FULL, OPEN]
    await draw(<BoardPageChecklist />)
    expect(await screen.findByText('Every person on the Board page has a photo and a short bio.')).toBeTruthy()
  })

  it('says plainly when the list cannot be read', async () => {
    fail = true
    await draw(<BoardPageChecklist />)
    expect(await screen.findByText('The Board page list could not be read. Try again in a moment.')).toBeTruthy()
  })
})
