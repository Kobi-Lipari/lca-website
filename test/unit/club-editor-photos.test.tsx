// @vitest-environment jsdom
//
// Cover and photos in the one club editor (WS09 step 36), drawn while
// clubPhotos and clubKeepers are on:
// - the editor reads the club's photos once, and draws each with its
//   description in a box, photo 1 marked as the cover and share picture
//   ("Your" only to the club's own rep), each image with its caption as alt
//   text and its width and height;
// - what the part is for, that people need to OK their photo and that no
//   child is named, and what a description is for are behind marks, never
//   beside a control, and keep the rule of every Help sentence;
// - Add a photo needs a picture and a description, says what is missing in
//   words with the focus on it, and otherwise sends the picture, made smaller
//   in the browser, with its description, drawing what the server answers;
// - Move down, Save description and Remove each send their one call;
// - the checklist gains "A photo", and the share preview shows photo 1;
// - with clubPhotos off nothing of the photos is drawn or asked for, and the
//   checklist is as it was.
// The switches are set through the mocked FEATURES, fetch is stubbed, and
// the browser's shrinking of a picture is stood in for. Every name, club and
// picture here is made up.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

vi.setConfig({ testTimeout: 15000 })

const flags = vi.hoisted(() => ({ clubKeepers: true, clubPhotos: true, clubEmailHidden: true, newClubs: false, newLook: false }))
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
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'tok-example' } } }) } },
}))
const shrunk = vi.hoisted(() => ({ calls: [] as Array<[unknown, number]>, unreadable: false }))
vi.mock('@/lib/resizeImage', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/resizeImage')>()
  return {
    ...real,
    downscaleToWidth: async (file: Blob, maxWidth: number) => {
      shrunk.calls.push([file, maxWidth])
      if (shrunk.unreadable) throw new Error('The source image could not be decoded.')
      return new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' })
    },
  }
})

const { ClubEditor } = await import('@/areas/clubs/components/ClubEditor')

const ID = 'example-chess-club'
const CLUB = {
  id: ID, name: 'Example Chess Club', city: 'Example City', location: 'Example Library',
  description: 'A friendly made-up club.', meeting_schedule: 'Tuesdays at 7:00 PM', contact_email: 'club@example.org',
  created_at: '2026-01-01 12:00:00', color: '#1f4e79', image_url: null, region: 'Bayou Region', latitude: 30.1, longitude: -91.2,
  slug: 'example-chess', about_text: 'A friendly made-up club.', how_we_meet_text: 'Tuesdays at 7:00 PM',
  cost_text: null, welcome_text: null, weekend_play: 0, scholastic_friendly: 0, contact_name_public: 'Player One', facebook_url: null,
  website_url: null, other_url: null, told_updated_at: null, told_by: null, last_confirmed_at: null, confirmed_by: null,
}
const PLACE = { id: 1, name: 'Example Library', street: '1 Example Street', note: 'Room B', latitude: 30.1, longitude: -91.2 }
/** A made up photo as the server answers it, addressed by its upload's random id. */
const photo = (id: number, caption: string) => ({ id, url: `/api/clubs/${ID}/photos/00000000-0000-4000-8000-00000000000${id}`, caption })
const TWO = [photo(1, 'Two players at a board on club night'), photo(2, 'The club room before a rated game')]

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
let asked: Array<{ call: string; body: unknown; headers: Record<string, string> }> = []
let stored = TWO

beforeEach(() => {
  Object.assign(flags, { clubKeepers: true, clubPhotos: true, clubEmailHidden: true, newClubs: false, newLook: false })
  shrunk.calls = []
  shrunk.unreadable = false
  asked = []
  stored = TWO
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const call = `${init?.method ?? 'GET'} ${url}`
    asked.push({ call, body: init?.body, headers: (init?.headers ?? {}) as Record<string, string> })
    if (call === `GET /api/admin/clubs/${ID}/photos`) return json({ photos: stored })
    if (call.startsWith(`POST /api/admin/clubs/${ID}/photos?caption=`)) {
      const caption = decodeURIComponent(call.split('?caption=')[1])
      stored = [...stored, photo(Math.max(0, ...stored.map((p) => p.id)) + 1, caption)]
      return json({ photos: stored })
    }
    if (call === `PATCH /api/admin/clubs/${ID}/photos`) {
      const { photos } = JSON.parse(String(init?.body)) as { photos: Array<{ id: number; caption: string }> }
      stored = photos.map((p) => photo(p.id, p.caption))
      return json({ photos: stored })
    }
    if (call === `DELETE /api/admin/clubs/${ID}/photos`) {
      const { id } = JSON.parse(String(init?.body)) as { id: number }
      stored = stored.filter((p) => p.id !== id)
      return json({ photos: stored })
    }
    return json({ error: 'Not found' }, 404)
  }))
})
afterEach(() => {
  cleanup()
  vi.clearAllTimers()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function draw(own = true) {
  const role = own ? 'club_rep' : 'lca_admin'
  const auth = {
    user: { id: 'm1' }, member: { id: 'm1', role, club_id: own ? ID : null, full_name: 'Player One' }, session: null, role,
    loading: false, memberLoading: false, seats: [], managedClubs: [], directedTournamentIds: [], directedTournaments: [], refreshMember: async () => {},
  } as unknown as AuthContextValue
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter>
        <ClubEditor club={CLUB as never} places={[PLACE] as never} own={own} isAdmin={!own} showAdminFields={!own} viewOnly={false} onSaved={() => {}} />
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  await act(async () => {})
}
/**
 * The part moves the focus from a timer of its own, set as a call's answer is handed to the page and run before the page
 * has drawn it when the machine is busy. Cases that look at that focus put the timer on the test's clock, which moves only
 * with moveFocus(), called once the answer is drawn; a plain waitFor cannot be used while it is held, so drawn() asks by
 * turns of the event loop, not by time.
 */
const ownClock = () => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
const moveFocus = () => act(async () => { await vi.advanceTimersByTimeAsync(0) })
async function drawn(check: () => void) {
  for (let turn = 0; turn < 2000; turn++) {
    try {
      return check()
    } catch {
      await act(async () => { await new Promise((resolve) => setImmediate(resolve)) })
    }
  }
  check()
}
const part = () => screen.getByRole('group', { name: 'Cover and photos' })
const calls = (start: string) => asked.filter((a) => a.call.startsWith(start))
const checklist = () => screen.getByRole('region', { name: /checklist/i })

describe('Cover and photos, with clubPhotos on', () => {
  it('reads the photos once and draws each with its description, photo 1 as your cover and share picture', async () => {
    await draw(true)
    expect(calls(`GET /api/admin/clubs/${ID}/photos`)).toHaveLength(1)
    const group = part()
    expect(within(group).getByText('2 of 6 photos')).toBeTruthy()
    const rows = group.querySelectorAll('[data-slot="editor-photo"]')
    expect([...rows].map((r) => r.querySelector('p')?.textContent)).toEqual(['Photo 1 · Your cover and share picture', 'Photo 2'])
    for (const [i, p] of TWO.entries()) {
      const img = within(rows[i] as HTMLElement).getByRole('img', { name: p.caption })
      expect([img.getAttribute('src'), img.getAttribute('width'), img.getAttribute('height')]).toEqual([p.url, '160', '120'])
      expect((within(rows[i] as HTMLElement).getByLabelText(`Description of photo ${i + 1}`) as HTMLInputElement).value).toBe(p.caption)
    }
    // The part follows the name and the address, before the cost.
    const parts = [...document.querySelectorAll('legend span[id^="editor-part-"]')].map((l) => l.id)
    expect(parts.slice(0, 3)).toEqual(['editor-part-address', 'editor-part-photos', 'editor-part-cost'])
  })

  it('says "The club\'s" to anyone who keeps the club but is not its rep', async () => {
    await draw(false)
    expect(part().querySelector('[data-slot="editor-photo"] p')?.textContent).toBe('Photo 1 · The club\'s cover and share picture')
  })

  it('keeps its explaining sentences behind the marks, within the rule of every Help sentence', async () => {
    await draw(true)
    // The sentences stand only inside the marks' bubbles, never beside a control.
    for (const words of ['no children\'s names', 'people who can\'t see it']) {
      const holders = [...document.querySelectorAll<HTMLElement>('body *')].filter((el) => el.children.length === 0 && (el.textContent ?? '').includes(words))
      expect(holders.length, words).toBeGreaterThan(0)
      for (const el of holders) expect(el.closest('[data-slot="help-mark-bubble"]'), words).not.toBeNull()
    }
    const bubble = (mark: HTMLElement) => document.getElementById(mark.getAttribute('aria-controls') ?? '') as HTMLElement
    const photos = screen.getByRole('button', { name: 'Help: Cover and photos' })
    expect(photos.closest('legend')).not.toBeNull()
    const marks = screen.getAllByRole('button', { name: 'Help: Description' })
    // One beside each photo's description and one beside the new photo's.
    expect(marks).toHaveLength(3)
    const words = [bubble(photos).textContent ?? '', bubble(marks[0]).textContent ?? '']
    expect(words[0]).toBe('Add up to six photos of the club. Photo 1 is your cover and share picture, cut at its center to fit. Each photo is saved right away, without pressing Save and publish. People need to OK their photo; no children\'s names.')
    expect(words[1]).toBe('Describe this photo for people who can\'t see it, such as "Two players at a board on club night". It is read aloud in place of the photo.')
    for (const text of words) {
      expect(text.length).toBeLessThanOrEqual(300)
      for (const refused of ['today\'s', 'once the', 'new club pages', 'switch', 'not yet', '\u2014', '\u2013']) expect(text.toLowerCase()).not.toContain(refused)
    }
  })

  it('needs a picture and a description before Add a photo sends anything, and says what is missing in words', async () => {
    await draw(true)
    fireEvent.click(within(part()).getByRole('button', { name: 'Add a photo' }))
    expect(within(part()).getByRole('alert').textContent).toBe('The photo was not added: one field needs a change.')
    expect(within(part()).getByText('Choose a photo to add.')).toBeTruthy()
    expect(within(part()).getByText('Describe the photo before adding it. The description is what people who can\'t see the photo hear.')).toBeTruthy()
    expect(document.activeElement?.id).toBe('editor-photo-file')
    expect(calls('POST')).toEqual([])
  })

  it('sends the picture, made smaller first, with its description, and draws what the server answers', async () => {
    await draw(true)
    const file = new File([new Uint8Array([1, 2, 3])], 'example.png', { type: 'image/png' })
    fireEvent.change(within(part()).getByLabelText('Photo'), { target: { files: [file] } })
    fireEvent.change(document.getElementById('editor-photo-new') as HTMLInputElement, { target: { value: '  A board set up for a lesson & a game ' } })
    fireEvent.click(within(part()).getByRole('button', { name: 'Add a photo' }))
    await waitFor(() => expect(within(part()).getByRole('status').textContent).toBe('Photo added.'))
    // Made at most 1600 pixels wide, a tall photo keeping its height.
    expect(shrunk.calls).toEqual([[file, 1600]])
    const [post] = calls('POST')
    expect(post.call).toBe(`POST /api/admin/clubs/${ID}/photos?caption=A%20board%20set%20up%20for%20a%20lesson%20%26%20a%20game`)
    expect(post.headers['Content-Type']).toBe('image/jpeg')
    expect(within(part()).getByText('3 of 6 photos')).toBeTruthy()
    expect((document.getElementById('editor-photo-new') as HTMLInputElement).value).toBe('')
    expect(within(checklist()).getByText('A photo').parentElement?.textContent).toBe('A photo: Done')
  })

  it('moves a photo, saves a description and removes a photo, each with its one call', async () => {
    await draw(true)
    const rows = () => [...part().querySelectorAll<HTMLElement>('[data-slot="editor-photo"]')]
    fireEvent.click(within(rows()[0]).getByRole('button', { name: 'Move down: photo 1' }))
    await waitFor(() => expect(within(part()).getByRole('status').textContent).toBe('Photo order saved.'))
    expect(JSON.parse(String(calls('PATCH')[0].body))).toEqual({ photos: [{ id: 2, caption: TWO[1].caption }, { id: 1, caption: TWO[0].caption }] })
    expect(rows().map((r) => r.querySelector('p')?.textContent)).toEqual(['Photo 1 · Your cover and share picture', 'Photo 2'])
    expect(within(rows()[0]).getByRole('img').getAttribute('alt')).toBe(TWO[1].caption)

    const box = within(rows()[1]).getByLabelText('Description of photo 2')
    fireEvent.change(box, { target: { value: 'Two players shaking hands after a game' } })
    fireEvent.click(within(rows()[1]).getByRole('button', { name: 'Save description: photo 2' }))
    await waitFor(() => expect(within(part()).getByRole('status').textContent).toBe('Description saved.'))
    expect(JSON.parse(String(calls('PATCH')[1].body))).toEqual({ photos: [{ id: 2, caption: TWO[1].caption }, { id: 1, caption: 'Two players shaking hands after a game' }] })

    // An empty description is refused here, with nothing sent.
    const first = within(rows()[0]).getByLabelText('Description of photo 1')
    fireEvent.change(first, { target: { value: '   ' } })
    fireEvent.click(within(rows()[0]).getByRole('button', { name: 'Save description: photo 1' }))
    // A photo already added is told to be described, not to be described before it is added.
    expect(within(rows()[0]).getByText('Describe the photo. The description is what people who can\'t see the photo hear.')).toBeTruthy()
    expect(first.getAttribute('aria-invalid')).toBe('true')
    expect(calls('PATCH')).toHaveLength(2)
    // Typing in the box clears its error and its mark.
    fireEvent.change(first, { target: { value: 'T' } })
    expect(within(rows()[0]).queryByText('Describe the photo. The description is what people who can\'t see the photo hear.')).toBeNull()
    expect(first.getAttribute('aria-invalid')).toBeNull()

    fireEvent.click(within(rows()[1]).getByRole('button', { name: 'Remove: photo 2' }))
    expect(window.confirm).toHaveBeenCalledWith('Remove photo 2, "Two players shaking hands after a game", from your club\'s page? It will no longer show there.')
    await waitFor(() => expect(within(part()).getByRole('status').textContent).toBe('Photo removed.'))
    expect(JSON.parse(String(calls('DELETE')[0].body))).toEqual({ id: 1 })
    expect(rows()).toHaveLength(1)
  })

  it('says a refusal in the server\'s own words, and keeps what was typed', async () => {
    await draw(true)
    vi.mocked(fetch).mockImplementationOnce(async () => json({ error: 'A club can show 6 photos. Remove one before adding another.' }, 409))
    const file = new File([new Uint8Array([1])], 'example.jpg', { type: 'image/jpeg' })
    fireEvent.change(within(part()).getByLabelText('Photo'), { target: { files: [file] } })
    fireEvent.change(document.getElementById('editor-photo-new') as HTMLInputElement, { target: { value: 'A made up photo' } })
    fireEvent.click(within(part()).getByRole('button', { name: 'Add a photo' }))
    await waitFor(() => expect(within(part()).getByRole('alert').textContent).toBe('Nothing was changed: A club can show 6 photos. Remove one before adding another.'))
    expect((document.getElementById('editor-photo-new') as HTMLInputElement).value).toBe('A made up photo')
  })

  it('shows photo 1 in the share preview by its caption only while the new club pages are on too, and the checklist gains "A photo"', async () => {
    await draw(true)
    // With the club pages off a real share would show no photo, so neither does the preview.
    expect(within(screen.getByRole('region', { name: 'When someone shares your page' })).queryByRole('img', { name: TWO[0].caption })).toBeNull()
    cleanup()
    Object.assign(flags, { newClubs: true, newLook: true })
    await draw(true)
    const share = screen.getByRole('region', { name: 'When someone shares your page' })
    const img = within(share).getByRole('img', { name: TWO[0].caption })
    expect([img.getAttribute('src'), img.getAttribute('width'), img.getAttribute('height')]).toEqual([TWO[0].url, '1200', '630'])
    expect([...checklist().querySelectorAll('li')].map((li) => li.textContent)).toEqual([
      'How the club meets, in your words: Done', 'A place pinned on the map: Done', 'Email for messages: Done', 'A photo: Done', 'Logo: Not yet', 'Club color: Done',
    ])
  })
})

describe('Cover and photos: what it asks first, where the focus goes, and while a call runs', () => {
  const rows = () => [...part().querySelectorAll<HTMLElement>('[data-slot="editor-photo"]')]

  it('names each description box for its photo, and hides the middle dot from screen readers', async () => {
    await draw(true)
    expect(screen.getByLabelText('Description of photo 1')).toBe(document.getElementById('editor-photo-1'))
    expect(screen.getByLabelText('Description of photo 2')).toBe(document.getElementById('editor-photo-2'))
    expect(screen.getByLabelText('Description of the new photo')).toBe(document.getElementById('editor-photo-new'))
    const dot = rows()[0].querySelector('p span[aria-hidden="true"]')
    expect(dot?.textContent).toBe(' ·')
  })

  it('sends nothing when Remove is declined', async () => {
    vi.mocked(window.confirm).mockReturnValue(false)
    await draw(true)
    fireEvent.click(within(rows()[0]).getByRole('button', { name: 'Remove: photo 1' }))
    expect(window.confirm).toHaveBeenCalledWith('Remove photo 1, "Two players at a board on club night", from your club\'s page? It will no longer show there.')
    await act(async () => {})
    expect(calls('DELETE')).toEqual([])
    expect(rows()).toHaveLength(2)
  })

  it('keeps the focus on the moved photo\'s button, or the other at an end, and puts it on the part\'s name after a removal', async () => {
    ownClock()
    await draw(true)
    within(rows()[0]).getByRole('button', { name: 'Move down: photo 1' }).focus()
    fireEvent.click(within(rows()[0]).getByRole('button', { name: 'Move down: photo 1' }))
    await drawn(() => expect(within(part()).getByRole('status').textContent).toBe('Photo order saved.'))
    await moveFocus()
    expect(document.activeElement?.getAttribute('data-photo-move')).toBe('1-up')
    fireEvent.click(within(rows()[1]).getByRole('button', { name: 'Remove: photo 2' }))
    await drawn(() => expect(within(part()).getByRole('status').textContent).toBe('Photo removed.'))
    await moveFocus()
    expect(document.activeElement?.id).toBe('editor-part-photos')
  })

  it('sends nothing for a second press while a call runs, and says the call is under way', async () => {
    let finish: (r: Response) => void = () => {}
    await draw(true)
    vi.mocked(fetch).mockImplementationOnce((url, init) => {
      asked.push({ call: `${init?.method ?? 'GET'} ${String(url)}`, body: init?.body, headers: {} })
      return new Promise<Response>((resolve) => { finish = resolve })
    })
    fireEvent.click(within(rows()[0]).getByRole('button', { name: 'Move down: photo 1' }))
    await waitFor(() => expect(within(part()).getByRole('status').textContent).toBe('Saving the order.'))
    expect(within(rows()[1]).getByRole('button', { name: 'Remove: photo 2' }).getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(within(rows()[1]).getByRole('button', { name: 'Remove: photo 2' }))
    fireEvent.click(within(rows()[0]).getByRole('button', { name: 'Save description: photo 1' }))
    fireEvent.click(within(part()).getByRole('button', { name: 'Add a photo' }))
    expect(window.confirm).not.toHaveBeenCalled()
    expect(asked.filter((a) => a.call.includes('/photos') && !a.call.startsWith('GET'))).toHaveLength(1)
    await act(async () => { finish(json({ photos: [TWO[1], TWO[0]] })) })
    await waitFor(() => expect(within(part()).getByRole('status').textContent).toBe('Photo order saved.'))
  })

  it('says so in words when the browser cannot open the chosen picture, and sends nothing', async () => {
    shrunk.unreadable = true
    await draw(true)
    fireEvent.change(within(part()).getByLabelText('Photo'), { target: { files: [new File([new Uint8Array([1])], 'example.heic', { type: 'image/heic' })] } })
    fireEvent.change(document.getElementById('editor-photo-new') as HTMLInputElement, { target: { value: 'A made up photo' } })
    fireEvent.click(within(part()).getByRole('button', { name: 'Add a photo' }))
    await waitFor(() => expect(within(part()).getByRole('alert').textContent).toBe('The photo was not added: That picture could not be opened. Choose a JPEG or PNG photo.'))
    expect(within(part()).getByText('That picture could not be opened. Choose a JPEG or PNG photo.')).toBeTruthy()
    expect(calls('POST')).toEqual([])
  })

  it('puts the focus on the sixth photo\'s description once it is added, and then shows the part full, with no Add a photo box', async () => {
    stored = [1, 2, 3, 4, 5].map((n) => photo(n, `Made up photo ${n}`))
    ownClock()
    await draw(true)
    fireEvent.change(within(part()).getByLabelText('Photo'), { target: { files: [new File([new Uint8Array([1])], 'example.jpg', { type: 'image/jpeg' })] } })
    fireEvent.change(document.getElementById('editor-photo-new') as HTMLInputElement, { target: { value: 'Made up photo 6' } })
    fireEvent.click(within(part()).getByRole('button', { name: 'Add a photo' }))
    await drawn(() => expect(within(part()).getByText('6 of 6 photos')).toBeTruthy())
    await moveFocus()
    expect(document.activeElement?.id).toBe('editor-photo-6')
    expect(screen.getByLabelText('Description of photo 6')).toBe(document.activeElement)
    expect(within(part()).getByText('6 of 6 photos')).toBeTruthy()
    expect(within(part()).getByText('Your club shows 6 photos, the most it can. Remove one to add another.')).toBeTruthy()
    expect(within(part()).queryByRole('button', { name: 'Add a photo' })).toBeNull()
    expect(document.getElementById('editor-photo-new')).toBeNull()
    expect(document.getElementById('editor-photo-file')).toBeNull()
  })
})

describe('with clubPhotos off', () => {
  it('draws nothing of the photos, asks for none, and keeps the checklist as it was', async () => {
    flags.clubPhotos = false
    await draw(true)
    expect(screen.queryByRole('group', { name: 'Cover and photos' })).toBeNull()
    expect(asked.filter((a) => a.call.includes('/photos'))).toEqual([])
    expect([...checklist().querySelectorAll('li')].map((li) => li.textContent)).toEqual([
      'How the club meets, in your words: Done', 'A place pinned on the map: Done', 'Email for messages: Done', 'Logo: Not yet', 'Club color: Done',
    ])
    expect(screen.queryByRole('button', { name: 'Help: Cover and photos' })).toBeNull()
  })

  it('draws nothing of them with clubKeepers off either', async () => {
    flags.clubKeepers = false
    await draw(true)
    expect(screen.queryByRole('group', { name: 'Cover and photos' })).toBeNull()
    expect(asked.filter((a) => a.call.includes('/photos'))).toEqual([])
  })
})
