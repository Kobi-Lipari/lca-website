// @vitest-environment jsdom
//
// The search combobox and the /search page (WS02 step 10): ARIA 1.2 combobox
// roles, the arrow keys by aria-activedescendant, Enter, Escape, the
// announced count, and the page's chips; the server's answer is a stand-in.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SearchResponse } from '@domain/contracts/search'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const flags = vi.hoisted(() => ({ newLook: true, newNav: true, siteSearch: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  const switched = Object.fromEntries(Object.keys(flags).map((n) => [n, { get: () => flags[n as keyof typeof flags], enumerable: true }]))
  return { ...real, FEATURES: Object.defineProperties({ ...real.FEATURES }, switched) }
})
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
const ask = vi.hoisted(() => vi.fn())
vi.mock('@/lib/searchApi', () => ({ fetchSearch: ask }))

const { SearchCombobox } = await import('@/components/search/SearchCombobox')
const { SearchPage } = await import('@/pages/SearchPage')

const ANSWER: SearchResponse = {
  q: 'baton',
  groups: [
    { type: 'tournaments', label: 'Tournaments', items: [{ id: 't1', title: 'Baton Rouge Open', meta: 'Sat, Jan 9, 2027', href: '/tournaments/t1', tag: { label: 'Registration open', tone: 'open' } }] },
    { type: 'clubs', label: 'Clubs', items: [{ id: 'c1', title: 'Baton Rouge Chess Club', href: '/clubs/c1' }] },
  ],
}

const signedOut = { user: null, session: null, member: null, role: 'member', seats: [], managedClubs: [], isBoardMember: false, directedTournamentIds: [], loading: false } as unknown as AuthContextValue

function Where() {
  const l = useLocation()
  return <div data-testid="where">{l.pathname + l.search}</div>
}

function mount(ui: React.ReactNode, at = '/') {
  return render(
    <AuthContext.Provider value={signedOut}>
      <MemoryRouter initialEntries={[at]}>
        {ui}
        <Where />
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

let n = 0
beforeEach(() => {
  ask.mockReset()
  // Each test asks a different text, since the answers are kept for the visit.
  ask.mockImplementation(async (q: string) => ({ ...ANSWER, q }))
})
afterEach(cleanup)
const type = (box: HTMLElement, text: string) => fireEvent.change(box, { target: { value: text } })
const fresh = () => `qx${++n}` // distinct and matching no page or region

describe('SearchCombobox', () => {
  it('is a combobox that asks nothing under two letters', async () => {
    mount(<SearchCombobox />)
    const box = screen.getByRole('combobox', { name: 'Search the site' })
    expect(box.getAttribute('aria-expanded')).toBe('false')
    type(box, 'b')
    await new Promise((r) => setTimeout(r, 300))
    expect(ask).not.toHaveBeenCalled()
  })

  it('opens a listbox with the groups, announces the count and walks it with the arrows', async () => {
    mount(<SearchCombobox />)
    const box = screen.getByRole('combobox')
    type(box, fresh())
    await screen.findByRole('listbox')
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('2 results'))
    expect(box.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('group', { name: 'Tournaments' })).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Clubs' })).toBeTruthy()
    fireEvent.keyDown(box, { key: 'ArrowDown' })
    const first = screen.getAllByRole('option')[0]
    expect(box.getAttribute('aria-activedescendant')).toBe(first.id)
    expect(first.getAttribute('aria-selected')).toBe('true')
    expect(first.textContent).toContain('Registration open')
    fireEvent.keyDown(box, { key: 'ArrowUp' })
    const last = screen.getAllByRole('option').at(-1)!
    expect(last.textContent).toContain('See all results')
    expect(box.getAttribute('aria-activedescendant')).toBe(last.id)
  })

  it('follows the chosen row with Enter, and sends the text to /search when none is chosen', async () => {
    mount(<SearchCombobox />)
    const box = screen.getByRole('combobox')
    const text = fresh()
    type(box, text)
    await screen.findByRole('option', { name: /Baton Rouge Open/ })
    fireEvent.keyDown(box, { key: 'ArrowDown' })
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(screen.getByTestId('where').textContent).toBe('/tournaments/t1')
    cleanup()
    mount(<SearchCombobox />)
    const again = screen.getByRole('combobox')
    type(again, 'plain words')
    fireEvent.keyDown(again, { key: 'Enter' })
    expect(screen.getByTestId('where').textContent).toBe('/search?q=plain+words')
  })

  it('closes the list on Escape, then clears the text on the second press', async () => {
    mount(<SearchCombobox />)
    const box = screen.getByRole('combobox') as HTMLInputElement
    type(box, fresh())
    await screen.findByRole('listbox')
    fireEvent.keyDown(box, { key: 'Escape' })
    expect(screen.queryByRole('listbox')).toBeNull()
    fireEvent.keyDown(box, { key: 'Escape' })
    expect(box.value).toBe('')
  })

  it('offers the US Chess lookup for a name and never matches the name itself', async () => {
    ask.mockImplementation(async (q: string) => ({ q, groups: [] }))
    mount(<SearchCombobox />)
    const box = screen.getByRole('combobox')
    type(box, 'Paul Morphy')
    await screen.findByRole('listbox')
    const options = screen.getAllByRole('option')
    expect(options.map((o) => o.textContent)).toEqual([expect.stringContaining('Look up a rating on US Chess'), expect.stringContaining('See all results')])
    expect(options[0].textContent).toContain('opens another site')
    await waitFor(() => expect(screen.getByText(/No results for/)).toBeTruthy())
  })

  it('says so when the search cannot be reached', async () => {
    ask.mockRejectedValue(new Error('down'))
    mount(<SearchCombobox />)
    type(screen.getByRole('combobox'), fresh())
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Search is not available right now'))
  })

  it('shows the failure in words beside the list, and asks again from Try again with the focus on the box', async () => {
    ask.mockRejectedValueOnce(new Error('down'))
    mount(<SearchCombobox />)
    const box = screen.getByRole('combobox')
    type(box, fresh())
    const again = await screen.findByRole('button', { name: 'Try again' })
    expect(screen.getByText(/Search is not available right now\./)).toBeTruthy()
    fireEvent.click(again)
    expect(document.activeElement).toBe(box)
    await screen.findByRole('option', { name: /Baton Rouge Open/ })
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
    expect(ask).toHaveBeenCalledTimes(2)
  })

  it('says it is searching in words while the answer is on its way', async () => {
    let answer: (value: SearchResponse) => void = () => undefined
    ask.mockImplementation((q: string) => new Promise<SearchResponse>((done) => (answer = (r) => done({ ...r, q }))))
    mount(<SearchCombobox />)
    type(screen.getByRole('combobox'), fresh())
    expect(screen.getByText('Searching…')).toBeTruthy()
    await waitFor(() => expect(ask).toHaveBeenCalled())
    answer(ANSWER)
    await screen.findByRole('option', { name: /Baton Rouge Open/ })
    expect(screen.queryByText('Searching…')).toBeNull()
  })

  it('keeps the chosen row when the answer arrives after the keys moved to See all results', async () => {
    let answer: (value: SearchResponse) => void = () => undefined
    ask.mockImplementation((q: string) => new Promise<SearchResponse>((done) => (answer = (r) => done({ ...r, q }))))
    mount(<SearchCombobox />)
    const box = screen.getByRole('combobox')
    const text = fresh()
    type(box, text)
    fireEvent.keyDown(box, { key: 'ArrowDown' })
    const chosen = screen.getAllByRole('option')[0]
    expect(chosen.textContent).toContain('See all results')
    await waitFor(() => expect(ask).toHaveBeenCalled())
    answer(ANSWER)
    await screen.findByRole('option', { name: /Baton Rouge Open/ })
    const now = screen.getAllByRole('option').find((o) => o.getAttribute('aria-selected') === 'true')
    expect(now?.textContent).toContain('See all results')
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(screen.getByTestId('where').textContent).toBe(`/search?q=${text}`)
  })

  it('leaves an Enter that ends a composed word to the input method', async () => {
    mount(<SearchCombobox />)
    const box = screen.getByRole('combobox')
    type(box, 'plain words')
    fireEvent.keyDown(box, { key: 'Enter', isComposing: true })
    expect(screen.getByTestId('where').textContent).toBe('/')
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(screen.getByTestId('where').textContent).toBe('/search?q=plain+words')
  })
})

describe('SearchPage', () => {
  it('shows a chip per group in order, filters by type and lists real links', async () => {
    mount(
      <Routes>
        <Route path="/search" element={<SearchPage />} />
      </Routes>,
      `/search?q=${encodeURIComponent(fresh())}`,
    )
    await screen.findByRole('heading', { name: 'Tournaments', level: 2 })
    const chips = screen.getAllByRole('button', { pressed: false }).map((b) => b.textContent)
    expect(chips.indexOf('Tournaments')).toBeLessThan(chips.indexOf('Clubs and regions'))
    expect(screen.getByRole('link', { name: /Baton Rouge Open/ }).getAttribute('href')).toBe('/tournaments/t1')
    fireEvent.click(screen.getByRole('button', { name: 'Clubs and regions' }))
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Tournaments' })).toBeNull())
    expect(screen.getByTestId('where').textContent).toContain('type=clubs')
  })

  it('keeps the page out of search engines while it is drawn and puts the tag away after', () => {
    const view = mount(<Routes><Route path="/search" element={<SearchPage />} /></Routes>, '/search')
    expect(document.head.querySelector('meta[name="robots"][content="noindex, follow"]')).not.toBeNull()
    view.unmount()
    expect(document.head.querySelector('meta[name="robots"]')).toBeNull()
  })

  it('says what is wrong with a text that is too long, and offers Try again after a failure', async () => {
    mount(<Routes><Route path="/search" element={<SearchPage />} /></Routes>, `/search?q=${'ab '.repeat(30)}`)
    expect(screen.getByRole('status').textContent).toBe('Search for 2 to 64 letters or numbers.')
    cleanup()
    ask.mockRejectedValueOnce(new Error('down'))
    mount(<Routes><Route path="/search" element={<SearchPage />} /></Routes>, `/search?q=${fresh()}`)
    const again = await screen.findByRole('button', { name: 'Try again' })
    fireEvent.click(again)
    await screen.findByRole('link', { name: /Baton Rouge Open/ })
  })

  it('shows the not-found page with siteSearch off', () => {
    flags.siteSearch = false
    mount(<Routes><Route path="/search" element={<SearchPage />} /></Routes>, '/search')
    expect(screen.queryByRole('search')).toBeNull()
    flags.siteSearch = true
  })
})
