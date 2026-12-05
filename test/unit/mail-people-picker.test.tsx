// @vitest-environment jsdom
//
// The people picker's search (src/areas/admin/mail/PeoplePicker.tsx), in both its looks: it asks the server's
// names-only search (searchMailPeople) a quarter of a second after the last key and from two characters, drops an
// answer that comes after a newer search, adds the next page with "Show more" (its words "Loading..." while it reads,
// the focus on the first new member once the last page is in), says when nobody matches, and says a refusal: in
// Group email's own words, and on the letter in the server's. The server is stood in for through the mocked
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

/** Eight made-up members, found by name. */
const PEOPLE = Array.from({ length: 8 }, (_, i) => ({ id: `member-${i + 1}`, name: `Player ${['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'][i]}` }))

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
const matchNames = () => [...document.querySelectorAll('button[data-match]')].map((b) => b.textContent?.replace(/Add$/, '').trim())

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
    if (look === 'letter') expect(more.className).toContain('min-h-11')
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

describe('without typed addresses (the Media manager seat)', () => {
  it('offers no address to add, and an address typed finds no one', async () => {
    api.searchMailPeople.mockResolvedValue({ people: [], more: false })
    render(<Picker look="letter" typedAllowed={false} />)
    type('guest@example.org')
    await wait(PAUSED)
    expect(screen.queryByRole('button', { name: /Add guest@example.org/ })).toBeNull()
    expect(screen.getByText('No members match "guest@example.org".')).toBeTruthy()
  })
})
