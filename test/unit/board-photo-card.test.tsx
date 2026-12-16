// @vitest-environment jsdom
//
// "Your photo on the Board page" on My Profile (decision 19). With
// boardPhotosSelf on, the box is drawn for a person the Board page's seat
// list shows as a holder, with their photo or the words for none, a labelled
// file field, Upload, and Remove behind a question in words; what happens is
// said in words, and so is each refusal. It is not drawn for a member who
// holds no seat, nor for one whose only seat the Board page does not list.
// With the switch off it is drawn for nobody and the page asks nothing new.
// The real Profile page runs with fetch stubbed, opened on its roles tab at Board;
// every name is made up.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const flags = vi.hoisted(() => ({ dashboardRail: false, boardPhotosSelf: false, boardBios: false }))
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
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'tok-board-photo' } } }) } },
}))
// jsdom draws no canvas: the square crop answers a small JPEG, or fails for a file named unreadable.
vi.mock('@/lib/resizeImage', () => ({
  cropToSquare: async (file: File) => {
    if (file.name.startsWith('unreadable')) throw new Error('decode')
    return new Blob(['example'], { type: 'image/jpeg' })
  },
}))

const { DashboardPage } = await import('@/pages/DashboardPage')

const MEMBER = {
  id: 'm-player-one', email: 'player.one@example.org', full_name: 'Player One', uscf_id: null, uscf_rating: null,
  uscf_rating_updated_at: null, membership_status: 'active', membership_expiry: '2027-06-30', membership_type: null,
  guardian_id: null, uscf_expiration: null, role: 'member', club_id: null, created_at: '2025-01-04 18:00:00',
}
const MY_SEAT = { id: 'seat-sample', slug: 'sample-seat', role: 'Sample Seat', category: 'officer', started_at: '2026-01-01', regions: [] }
const NEW_URL = '/api/officer-photos/member-m-player-one?v=1800000000000'

/** The Board page's seat list: the seats given, each held by Player One with the photo given, and one held by someone else. */
function boardSeats(titles: string[], photo: string | null) {
  return [
    ...titles.map((role, i) => ({
      id: `seat-${i}`, slug: `seat-${i}`, role, category: 'officer', sort_order: i, is_shared: 0, holder_name: 'Player One', holder_count: 1,
      photo_url: null, holders: [{ member_id: MEMBER.id, name: 'Player One', photo_url: photo }],
    })),
    {
      id: 'seat-other', slug: 'seat-other', role: 'Sample Other Seat', category: 'officer', sort_order: 9, is_shared: 0, holder_name: 'Player Two', holder_count: 1,
      photo_url: null, holders: [{ member_id: 'm-player-two', name: 'Player Two', photo_url: null }],
    },
  ]
}

let asked: Array<{ method: string; url: string; type: string | null }> = []
let putBodies: unknown[] = []
let seatList: unknown[] = []
let postAnswer: { status: number; body: unknown } = { status: 200, body: { photoUrl: NEW_URL } }
let deleteAnswer: { status: number; body: unknown } = { status: 200, body: { success: true } }

beforeEach(() => {
  asked = []
  putBodies = []
  seatList = boardSeats(['Sample Seat'], null)
  postAnswer = { status: 200, body: { photoUrl: NEW_URL } }
  deleteAnswer = { status: 200, body: { success: true } }
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const headers = new Headers(init?.headers)
    asked.push({ method, url, type: headers.get('Content-Type') })
    const path = url.split('?')[0]
    const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
    if (path === '/api/board/my-seats' && method === 'POST') return reply(postAnswer.status, postAnswer.body)
    if (path === '/api/board/my-seats' && method === 'DELETE') return reply(deleteAnswer.status, deleteAnswer.body)
    if (path === '/api/board/my-seats' && method === 'PUT') {
      putBodies.push(JSON.parse(String(init?.body)))
      return reply(200, { bio: (JSON.parse(String(init?.body)) as { bio: string | null }).bio })
    }
    if (path === '/api/board/seats') return reply(200, { seats: seatList })
    if (path === '/api/me') return reply(200, { member: MEMBER, registrations: [], directedTournaments: [], children: [] })
    if (path === '/api/support') return reply(200, { tickets: [] })
    if (path === '/api/me/children') return reply(200, { children: [] })
    return reply(404, { error: 'Not found' })
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  flags.boardPhotosSelf = false
  flags.boardBios = false
})

function draw(withSeat: boolean) {
  const auth = {
    user: { id: MEMBER.id, email: MEMBER.email }, member: MEMBER, session: null, role: 'member', loading: false, memberLoading: false,
    seats: withSeat ? [MY_SEAT] : [], managedClubs: [], isBoardMember: withSeat, assuranceLevel: 'aal1', mfaRequired: false,
    directedTournaments: [], directedTournamentIds: [],
  } as unknown as AuthContextValue
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={['/dashboard?tab=roles#role-board']}>
        <Routes><Route path="/dashboard" element={<DashboardPage />} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

// With dashboardTabs on, the box is in the Board part of the roles tab, under a level 3 heading, which a seat holder has; anyone else is shown Overview.
const settled = () => screen.findByRole('tabpanel', {}, { timeout: 5000 })
const HEADING = 'Your photo on the Board page'
const box = async () => (await screen.findByRole('region', { name: HEADING })) as HTMLElement
const seatsAsked = () => asked.filter((a) => a.url.startsWith('/api/board/seats'))
const photoCalls = () => asked.filter((a) => a.url.startsWith('/api/board/my-seats'))
const choose = (el: HTMLElement, name = 'me.png') =>
  fireEvent.change(within(el).getByLabelText('Choose a photo'), { target: { files: [new File(['example'], name, { type: 'image/png' })] } })

describe('the Board page photo box, switch off', () => {
  it('is not drawn for a seat holder, and the page asks nothing new', async () => {
    flags.boardPhotosSelf = false
    draw(true)
    await settled()
    expect(screen.queryByRole('heading', { name: HEADING })).toBeNull()
    expect(seatsAsked()).toEqual([])
    expect(photoCalls()).toEqual([])
  })
})

describe('the Board page photo box, switch on', () => {
  beforeEach(() => {
    flags.boardPhotosSelf = true
  })

  it('is not drawn for a member who holds no seat, who is not asked about seats', async () => {
    draw(false)
    await settled()
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.queryByRole('heading', { name: HEADING })).toBeNull()
    expect(seatsAsked()).toEqual([])
  })

  it('is not drawn for a seat holder the Board page does not list', async () => {
    seatList = boardSeats([], null)
    draw(true)
    await settled()
    await waitFor(() => expect(seatsAsked()).toHaveLength(1))
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.queryByRole('heading', { name: HEADING })).toBeNull()
  })

  it('is drawn for a listed seat holder with no photo: its words, a labelled file field and Upload, and no Remove', async () => {
    draw(true)
    await settled()
    const card = await box()
    expect(within(card).getByRole('heading', { level: 3, name: HEADING })).toBeTruthy()
    expect(card.textContent).toContain('It shows beside your name on the Board page for Sample Seat.')
    expect(card.textContent).not.toContain('The same photo shows for each seat.')
    expect(card.textContent).toContain('No photo yet. Your initials show in its place.')
    const fileField = within(card).getByLabelText('Choose a photo') as HTMLInputElement
    expect(fileField.type).toBe('file')
    expect(fileField.accept).toBe('image/*')
    expect(card.querySelector(`#${fileField.getAttribute('aria-describedby')}`)?.textContent).toBe(
      'A JPEG, PNG or other picture of you. It is cut to a square, keeping the upper part of a tall photo, before it is sent.',
    )
    const link = within(card).getByRole('link', { name: 'See the Board page' })
    expect(link.getAttribute('href')).toBe('/governance/board')
    expect(link.className).toBe('font-medium text-ink hover:underline')
    // The status region is in the page while empty, kept for screen readers, so a later message is announced.
    const status = within(card).getByRole('status')
    expect(status.textContent).toBe('')
    expect(status.className).toBe('sr-only')
    expect(within(card).getByRole('button', { name: 'Upload' })).toBeTruthy()
    expect(within(card).queryByRole('button', { name: 'Remove' })).toBeNull()
    expect(photoCalls()).toEqual([])
  })

  it('names both seats for a person who holds two, and says the one photo shows for each', async () => {
    seatList = boardSeats(['Sample Seat', 'Sample Seat Two'], NEW_URL)
    draw(true)
    await settled()
    const card = await box()
    expect(card.textContent).toContain('for Sample Seat and Sample Seat Two. The same photo shows for each seat.')
    expect(card.textContent).toContain('This is your photo on the Board page now.')
    expect((within(card).getByRole('img', { name: 'Player One' }) as HTMLImageElement).getAttribute('src')).toBe(NEW_URL)
  })

  it('uploads the chosen photo as a JPEG, says so in words and shows it at its new address', async () => {
    draw(true)
    await settled()
    const card = await box()
    choose(card)
    fireEvent.click(within(card).getByRole('button', { name: 'Upload' }))
    expect(await within(card).findByText('Your new photo is up. It shows on the Board page now.')).toBeTruthy()
    expect(within(card).getByRole('status').textContent).toBe('Your new photo is up. It shows on the Board page now.')
    expect(within(card).getByRole('status').className).toBe('mt-3 text-sm text-ink')
    await waitFor(() => expect(document.activeElement).toBe(within(card).getByRole('button', { name: 'Upload' })))
    expect(photoCalls()).toEqual([{ method: 'POST', url: '/api/board/my-seats', type: 'image/jpeg' }])
    expect((within(card).getByRole('img', { name: 'Player One' }) as HTMLImageElement).getAttribute('src')).toBe(NEW_URL)
    expect(within(card).getByRole('button', { name: 'Remove' })).toBeTruthy()
  })

  it('says to choose a photo first when Upload is pressed with none, and sends nothing', async () => {
    draw(true)
    await settled()
    const card = await box()
    fireEvent.click(within(card).getByRole('button', { name: 'Upload' }))
    expect((await within(card).findByRole('alert')).textContent).toBe('Choose a photo first.')
    expect(photoCalls()).toEqual([])
  })

  it('says in words when the file cannot be read as a picture, and sends nothing', async () => {
    draw(true)
    await settled()
    const card = await box()
    choose(card, 'unreadable.png')
    fireEvent.click(within(card).getByRole('button', { name: 'Upload' }))
    expect((await within(card).findByRole('alert')).textContent).toBe('That file could not be read as a picture. Choose a JPEG or PNG.')
    expect(photoCalls()).toEqual([])
  })

  it('gives the server\'s own words for a refusal, and plain words for a failure it does not explain', async () => {
    postAnswer = { status: 413, body: { error: 'That picture is larger than 2 MB. Choose a smaller one.' } }
    draw(true)
    await settled()
    const card = await box()
    choose(card)
    fireEvent.click(within(card).getByRole('button', { name: 'Upload' }))
    expect((await within(card).findByRole('alert')).textContent).toBe('That picture is larger than 2 MB. Choose a smaller one.')
    expect(card.textContent).toContain('No photo yet. Your initials show in its place.')
    await waitFor(() => expect(document.activeElement).toBe(within(card).getByRole('button', { name: 'Upload' })))
    ;(document.activeElement as HTMLElement).blur()

    postAnswer = { status: 500, body: { error: 'Internal error' } }
    choose(card)
    fireEvent.click(within(card).getByRole('button', { name: 'Upload' }))
    await waitFor(() => expect(within(card).getByRole('alert').textContent).toBe('Your photo could not be saved. Try again.'))
    await waitFor(() => expect(document.activeElement).toBe(within(card).getByRole('button', { name: 'Upload' })))
  })

  it('asks before it removes the photo, keeps it on Keep it, and removes it on Yes, saying so in words', async () => {
    seatList = boardSeats(['Sample Seat'], NEW_URL)
    draw(true)
    await settled()
    const card = await box()

    fireEvent.click(within(card).getByRole('button', { name: 'Remove' }))
    const question = within(card).getByText('Remove your photo from the Board page? Your initials show in its place until you put up another.')
    await waitFor(() => expect(document.activeElement).toBe(question))
    fireEvent.click(within(card).getByRole('button', { name: 'Keep it' }))
    expect(within(card).queryByText(/Remove your photo from the Board page\?/)).toBeNull()
    expect(document.activeElement).toBe(within(card).getByRole('button', { name: 'Remove' }))
    expect(photoCalls()).toEqual([])

    fireEvent.click(within(card).getByRole('button', { name: 'Remove' }))
    fireEvent.click(within(card).getByRole('button', { name: 'Yes, remove it' }))
    expect(await within(card).findByText('Your photo is removed. Your initials show on the Board page now.')).toBeTruthy()
    expect(photoCalls()).toEqual([{ method: 'DELETE', url: '/api/board/my-seats', type: 'application/json' }])
    expect(card.textContent).toContain('No photo yet. Your initials show in its place.')
    expect(within(card).queryByRole('button', { name: 'Remove' })).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(within(card).getByLabelText('Choose a photo')))
  })

  it('says in words when the photo could not be removed, and keeps it', async () => {
    seatList = boardSeats(['Sample Seat'], NEW_URL)
    deleteAnswer = { status: 500, body: { error: 'Internal error' } }
    draw(true)
    await settled()
    const card = await box()
    fireEvent.click(within(card).getByRole('button', { name: 'Remove' }))
    fireEvent.click(within(card).getByRole('button', { name: 'Yes, remove it' }))
    expect((await within(card).findByRole('alert')).textContent).toBe('Your photo could not be removed. Try again.')
    expect(card.textContent).toContain('This is your photo on the Board page now.')
    await waitFor(() => expect(document.activeElement).toBe(within(card).getByRole('button', { name: 'Yes, remove it' })))
  })
})

describe('Your bio on the Board page, beside the photo card, with boardBios on as well', () => {
  beforeEach(() => {
    flags.boardBios = true
  })

  const bioBox = async () => (await screen.findByRole('region', { name: 'Your bio on the Board page' })) as HTMLElement

  it('shows the bio the seat list gives, and saves the new one trimmed with PUT', async () => {
    flags.boardPhotosSelf = true
    seatList = boardSeats(['Sample Seat'], null).map((s) => ({ ...s, holders: s.holders.map((h) => ({ ...h, bio: h.member_id === MEMBER.id ? 'Plays on Saturdays.' : null })) }))
    draw(true)
    const box = await bioBox()
    const field = within(box).getByLabelText('A few lines about you') as HTMLTextAreaElement
    await waitFor(() => expect(field.value).toBe('Plays on Saturdays.'))
    fireEvent.change(field, { target: { value: '  Runs a club night.  ' } })
    fireEvent.click(within(box).getByRole('button', { name: 'Save bio' }))
    await waitFor(() => expect(within(box).getByRole('status').textContent).toBe('Your bio is saved. It shows on the Board page now.'))
    expect(putBodies).toEqual([{ bio: 'Runs a club night.' }])
  })

  it('refuses a bio over the limit in words, and sends nothing', async () => {
    flags.boardPhotosSelf = true
    draw(true)
    const box = await bioBox()
    fireEvent.change(within(box).getByLabelText('A few lines about you'), { target: { value: 'x'.repeat(401) } })
    fireEvent.click(within(box).getByRole('button', { name: 'Save bio' }))
    expect((await within(box).findByRole('alert')).textContent).toBe('A bio can be up to 400 characters. Make it shorter and save again.')
    expect(putBodies).toEqual([])
  })

  it('is not drawn with boardBios off, while the photo card is', async () => {
    flags.boardPhotosSelf = true
    flags.boardBios = false
    draw(true)
    await screen.findByRole('region', { name: HEADING })
    expect(screen.queryByRole('region', { name: 'Your bio on the Board page' })).toBeNull()
  })

  it('is not drawn when the Board page lists no seat of the member\'s', async () => {
    flags.boardPhotosSelf = true
    seatList = boardSeats([], null)
    draw(true)
    await settled()
    await waitFor(() => expect(seatsAsked().length).toBeGreaterThan(0))
    expect(screen.queryByRole('region', { name: 'Your bio on the Board page' })).toBeNull()
  })
})
