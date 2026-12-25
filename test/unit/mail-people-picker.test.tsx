// @vitest-environment jsdom
//
// The people picker's search (src/areas/admin/mail/PeoplePicker.tsx), in both its looks: it asks the server's
// names-only search (searchMailPeople) a quarter of a second after the last key and from two characters, never for
// words with an @, drops an answer that comes after a newer search, adds the next page with "Show more" (44 pixels
// tall, "Loading..." while it reads, repeat members added once, a failure kept under the members shown with the way to
// try again, the focus on the first new member once the last page is in, or on the box when it added none), draws no
// empty list when everyone found is already picked, says where it stands in one status line, shows a same-name hint
// under the name, and says a refusal: in Group email's own words, and on the letter in the server's. The server is stood in for through the mocked
// '@/lib/api'. Every name here is made up.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiCampaignRecipient } from '@/lib/api'
import { ApiError } from '@/lib/http'

const api = vi.hoisted(() => ({ searchMailPeople: vi.fn() }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { PeoplePicker, SEARCH_PAGE, SEARCH_PAUSE_MS } = await import('@/areas/admin/mail/PeoplePicker')

const wait = (ms: number) => act(async () => new Promise((resolve) => setTimeout(resolve, ms)))
const PAUSED = SEARCH_PAUSE_MS + 50

/** Eight made-up members, found by name; the first with a same-name hint, as the server gives one. */
const PEOPLE: Array<{ id: string; name: string; hint?: string }> = Array.from({ length: 8 }, (_, i) => ({
  id: `member-${i + 1}`,
  name: `Player ${['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'][i]}`,
  ...(i === 0 ? { hint: 'pat.le•••' } : {}),
}))

function Picker({ look, typedAllowed = true }: { look: 'today' | 'letter'; typedAllowed?: boolean }) {
  const [picked, setPicked] = useState<ApiCampaignRecipient[]>([])
  const [typed, setTyped] = useState<string[]>([])
  const [search, setSearch] = useState('')
  return (
    <PeoplePicker look={look} picked={picked} setPicked={setPicked} typed={typed} setTyped={setTyped} search={search} setSearch={setSearch} typedAllowed={typedAllowed} boxId="box" />
  )
}

const box = () => document.getElementById('box') as HTMLInputElement ?? (screen.getByRole('textbox') as HTMLInputElement)
const type = (words: string) => fireEvent.change(screen.getByRole('textbox'), { target: { value: words } })
const matchNames = () => [...document.querySelectorAll('button[data-match]')].map((b) => b.querySelector('span span')?.textContent)
const said = () => document.querySelector('[data-slot="people-search-said"]') as HTMLElement

beforeEach(() => {
  api.searchMailPeople.mockReset().mockImplementation(async (words: string, page: { limit?: number; offset?: number } = {}) => {
    const all = PEOPLE.filter((p) => p.name.toLowerCase().includes(words.toLowerCase()))
    const from = page.offset ?? 0
    const to = from + (page.limit ?? SEARCH_PAGE)
    return { people: all.slice(from, to), more: all.length > to }
  })
})
afterEach(() => {
  cleanup()
})

describe.each(['today', 'letter'] as const)('the %s look', (look) => {
  it('asks after a pause, from two characters, six at a time', async () => {
    render(<Picker look={look} />)
    type('P')
    await wait(PAUSED)
    expect(api.searchMailPeople).not.toHaveBeenCalled()
    type('Pl')
    type('Pla')
    type('Player')
    await wait(PAUSED)
    // Only the last words were asked for: the keys before the pause asked nothing.
    expect(api.searchMailPeople.mock.calls).toEqual([['Player', { limit: SEARCH_PAGE }]])
    expect(matchNames()).toEqual(PEOPLE.slice(0, 6).map((p) => p.name))
  })

  it('drops an answer that comes after a newer search', async () => {
    let first: (value: unknown) => void = () => {}
    api.searchMailPeople.mockImplementationOnce(() => new Promise((resolve) => { first = resolve }))
    render(<Picker look={look} />)
    type('Player T')
    await wait(PAUSED)
    type('Player F')
    await wait(PAUSED)
    expect(matchNames()).toEqual(['Player Four', 'Player Five'])
    await act(async () => first({ people: [{ id: 'member-2', name: 'Player Two' }], more: false }))
    expect(matchNames()).toEqual(['Player Four', 'Player Five'])
  })

  it('adds the next page with Show more, says Loading while it reads, and gives the focus to the first new member at the end', async () => {
    let later: (value: unknown) => void = () => {}
    render(<Picker look={look} />)
    type('Player')
    await wait(PAUSED)
    const more = screen.getByRole('button', { name: 'Show more' })
    expect(more.className).toContain('min-h-11')
    api.searchMailPeople.mockImplementationOnce(() => new Promise((resolve) => { later = resolve }))
    fireEvent.click(more)
    expect(screen.getByRole('button', { name: 'Loading...' }).getAttribute('aria-disabled')).toBe('true')
    // A second press while it reads asks nothing more.
    fireEvent.click(screen.getByRole('button', { name: 'Loading...' }))
    expect(api.searchMailPeople).toHaveBeenLastCalledWith('Player', { limit: SEARCH_PAGE, offset: 6 })
    expect(api.searchMailPeople).toHaveBeenCalledTimes(2)
    await act(async () => later({ people: PEOPLE.slice(6), more: false }))
    expect(matchNames()).toEqual(PEOPLE.map((p) => p.name))
    expect(screen.queryByRole('button', { name: /Show more|Loading/ })).toBeNull()
    expect(document.activeElement?.textContent).toContain('Player Seven')
  })

  it('leaves out the people picked already, and says when nobody matches', async () => {
    render(<Picker look={look} />)
    type('Player Two')
    await wait(PAUSED)
    fireEvent.click(screen.getByRole('button', { name: /Player Two/ }))
    type('Player Two')
    await wait(PAUSED)
    expect(matchNames()).toEqual([])
    expect(screen.getByText('No members match "Player Two".')).toBeTruthy()
  })

  it('says a refusal where the search answers', async () => {
    api.searchMailPeople.mockRejectedValue(new ApiError('Two-factor sign-in is required to send group email. Set it up in your account security settings.', 403))
    render(<Picker look={look} />)
    type('Player')
    await wait(PAUSED)
    if (look === 'today') expect(screen.getByText('Failed to load members')).toBeTruthy()
    else expect(screen.getByRole('alert').textContent).toBe('The member list could not be searched. Two-factor sign-in is required to send group email. Set it up in your account security settings.')
    expect(screen.queryByText(/No members match/)).toBeNull()
  })

  it('offers a typed address for those who may add one, and asks no search for it', async () => {
    render(<Picker look={look} />)
    type('guest@example.org')
    await wait(PAUSED)
    expect(api.searchMailPeople).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Add guest@example.org' }))
    expect(screen.getByRole('button', { name: 'Remove guest@example.org' })).toBeTruthy()
    expect(box().value).toBe('')
  })
})

describe.each(['today', 'letter'] as const)('the %s look, typed and pasted addresses', (look) => {
  it('takes "Name <address>" without the brackets, and does not count the names as mistakes', async () => {
    render(<Picker look={look} />)
    type('Guest One <Guest.One@example.org>; guest.two@example.org,')
    fireEvent.click(screen.getByRole('button', { name: 'Add guest.one@example.org, guest.two@example.org' }))
    expect(screen.getByRole('button', { name: 'Remove guest.one@example.org' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Remove guest.two@example.org' })).toBeTruthy()
    expect(document.querySelector('[data-slot="people-left-out"]')).toBeNull()
  })

  it('says what it left out when words typed with the addresses are no address', async () => {
    render(<Picker look={look} />)
    type('guest@example.org, nope, guest@')
    fireEvent.click(screen.getByRole('button', { name: 'Add guest@example.org' }))
    expect(document.querySelector('[data-slot="people-left-out"]')?.textContent).toBe('Added the addresses. Left out what is not an email address: nope, guest@')
    type('pl')
    expect(document.querySelector('[data-slot="people-left-out"]')).toBeNull()
  })

  it('puts the focus back in the box after an address or a member is added', async () => {
    render(<Picker look={look} />)
    type('guest@example.org')
    fireEvent.click(screen.getByRole('button', { name: 'Add guest@example.org' }))
    await wait(10)
    expect(document.activeElement).toBe(box())
    box().blur()
    type('Player O')
    await wait(PAUSED)
    fireEvent.click(document.querySelector('button[data-match]') as HTMLButtonElement)
    await wait(10)
    expect(document.activeElement).toBe(box())
  })
})

describe('the letter look, removing people', () => {
  it('gives the focus to the next Remove, the one before for the last, and the box when nobody is left', async () => {
    render(<Picker look="letter" />)
    type('a@example.org b@example.org c@example.org')
    fireEvent.click(screen.getByRole('button', { name: /^Add a@example.org/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove a@example.org' }))
    await wait(10)
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Remove b@example.org')
    fireEvent.click(screen.getByRole('button', { name: 'Remove c@example.org' }))
    await wait(10)
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Remove b@example.org')
    fireEvent.click(screen.getByRole('button', { name: 'Remove b@example.org' }))
    await wait(10)
    expect(document.activeElement).toBe(box())
  })
})

describe.each(['today', 'letter'] as const)('the %s look, more', (look) => {
  it('never sends words with an @, and says nobody matches', async () => {
    render(<Picker look={look} />)
    for (const words of ['player.two@', '@example', 'Player@']) {
      type(words)
      await wait(PAUSED)
      expect(said().textContent, words).toBe(`No members match "${words}".`)
    }
    expect(api.searchMailPeople).not.toHaveBeenCalled()
  })

  it('says where the search stands in one status line that stays on the page', async () => {
    let first: (value: unknown) => void = () => {}
    api.searchMailPeople.mockImplementationOnce(() => new Promise((resolve) => { first = resolve }))
    render(<Picker look={look} />)
    const line = said()
    expect(line.getAttribute('role')).toBe('status')
    expect(line.textContent).toBe('')
    type('Player')
    await wait(PAUSED)
    expect(said()).toBe(line)
    expect(line.textContent).toBe('Searching...')
    await act(async () => first({ people: PEOPLE.slice(0, 6), more: true }))
    expect(line.textContent).toBe('6 members found.')
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }))
    await wait(30)
    expect(line.textContent).toBe('More members added.')
    type('Nobody here')
    await wait(PAUSED)
    expect(said()).toBe(line)
    expect(line.textContent).toBe('No members match "Nobody here".')
  })

  it('keeps the members shown when Show more fails, says why under them, and tries again', async () => {
    render(<Picker look={look} />)
    type('Player')
    await wait(PAUSED)
    api.searchMailPeople.mockRejectedValueOnce(new ApiError('Sample refusal from the server.', 500))
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }))
    await wait(30)
    expect(matchNames()).toHaveLength(6)
    expect(screen.getByRole('alert').textContent).toBe('More members could not be loaded. Sample refusal from the server. Press Show more to try again.')
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }))
    await wait(30)
    expect(matchNames()).toEqual(PEOPLE.map((p) => p.name))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('adds a member a page repeats once', async () => {
    render(<Picker look={look} />)
    type('Player')
    await wait(PAUSED)
    api.searchMailPeople.mockResolvedValueOnce({ people: [PEOPLE[5], PEOPLE[6], PEOPLE[7]], more: false })
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }))
    await wait(30)
    expect(matchNames()).toEqual(PEOPLE.map((p) => p.name))
  })

  it('draws no empty list when everyone found is already picked: a line says so beside Show more', async () => {
    api.searchMailPeople.mockImplementation(async (_words: string, page: { offset?: number } = {}) =>
      page.offset ? { people: PEOPLE.slice(6), more: false } : { people: PEOPLE.slice(0, 1), more: true })
    render(<Picker look={look} />)
    type('Player')
    await wait(PAUSED)
    fireEvent.click(screen.getByRole('button', { name: /Player One/ }))
    type('Player')
    await wait(PAUSED)
    expect(document.querySelector('button[data-match]')).toBeNull()
    expect(document.querySelector('ul[id$="-matches"], div[id$="-matches"]')).toBeNull()
    expect(said().textContent).toBe('Everyone found so far is already in To.')
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }))
    await wait(30)
    expect(matchNames()).toEqual(['Player Seven', 'Player Eight'])
  })

  it('gives the focus to the box when the last page adds no member to show', async () => {
    render(<Picker look={look} />)
    type('Player')
    await wait(PAUSED)
    api.searchMailPeople.mockResolvedValueOnce({ people: [PEOPLE[0]], more: false })
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }))
    await wait(30)
    expect(document.activeElement).toBe(screen.getByRole('textbox'))
  })

  it('shows a same-name hint under the name, in the matches and among the people picked', async () => {
    render(<Picker look={look} />)
    type('Player One')
    await wait(PAUSED)
    const match = screen.getByRole('button', { name: /Player One/ })
    expect(match.textContent).toContain('pat.le•••')
    fireEvent.click(match)
    expect(screen.getByText('pat.le•••')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Remove Player One' })).toBeTruthy()
  })
})

describe('without typed addresses (the Media manager seat)', () => {
  it('offers no address to add, and an address typed finds no one, with nothing asked of the server', async () => {
    render(<Picker look="letter" typedAllowed={false} />)
    type('guest@example.org')
    await wait(PAUSED)
    expect(screen.queryByRole('button', { name: /Add guest@example.org/ })).toBeNull()
    expect(screen.getByText('No members match "guest@example.org".')).toBeTruthy()
    expect(api.searchMailPeople).not.toHaveBeenCalled()
  })
})
