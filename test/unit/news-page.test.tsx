// @vitest-environment jsdom
//
// The News page with newNews on (WS10): Latest, Recent tournaments and From the
// clubs, the filters in the address, Load 10 more, Browse by year, and the rail.
// No standings table or crosstable is ever on /news, Follow on Facebook stays,
// and every mirrored and promoted post carries a link to Facebook. The server's
// answers are made up and given in the test; nothing reaches a network.
import './holdLookOff'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { feed, ROWS } from './news-fixtures'

const api = vi.hoisted(() => ({ getNewsFeed: vi.fn() }))
// orgNews decides whether the association's own posts show: on, the From switch and every category chip are drawn as designed;
// off, the page is the Facebook posts alone (the describe at the end).
const flags = vi.hoisted(() => ({ orgNews: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: new Proxy(real.FEATURES, { get: (target, key) => (key === 'orgNews' ? flags.orgNews : Reflect.get(target, key)) }) }
})
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { NewsFeedPage } = await import('@/pages/NewsFeedPage')

function Where() {
  const l = useLocation()
  return <output data-testid="where">{l.pathname}{l.search}</output>
}
const open = (url = '/news') => render(<MemoryRouter initialEntries={[url]}><NewsFeedPage /><Where /></MemoryRouter>)

beforeEach(() => {
  flags.orgNews = true
  api.getNewsFeed.mockReset()
  api.getNewsFeed.mockResolvedValue(feed())
})
afterEach(cleanup)

describe('the page', () => {
  it('keeps the heading Latest where no story leads', async () => {
    const empty = feed()
    api.getNewsFeed.mockResolvedValue({ ...empty, latest: { ...empty.latest, pinned: null, items: [] } })
    open()
    expect(await screen.findByRole('heading', { level: 2, name: 'Latest' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: /Top story|More news/ })).toBeNull()
  })

  it('draws the top story, Recent tournaments and From the clubs under one heading each, and the rail', async () => {
    open()
    expect(await screen.findByRole('heading', { level: 2, name: 'Top story' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: 'Recent tournaments' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: 'From the clubs' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('News')
    const follow = screen.getByRole('link', { name: /Follow on Facebook/ })
    expect(follow.getAttribute('href')).toBe('https://www.facebook.com/LouisianaChessAssociation')
    expect(screen.getByRole('link', { name: /News feed \(RSS\)/ }).getAttribute('href')).toBe('/news/rss.xml')
  })

  it('shows no standings table and no crosstable, and each tournament card goes to the event\'s own results page', async () => {
    open()
    await screen.findByRole('heading', { name: 'Recent tournaments' })
    expect(document.querySelector('table')).toBeNull()
    expect(screen.queryByText(/crosstable/i)).toBeNull()
    const link = screen.getByRole('link', { name: 'Full results: Fall Sample Open →' })
    expect(link.getAttribute('href')).toBe('/tournaments/e1')
    expect(screen.getByText('Open: Avery Sample')).toBeTruthy()
    expect(screen.getByText('Sat, Sep 12 – Sun, Sep 13, 2026 · Baton Rouge, LA')).toBeTruthy()
  })

  it('carries a link to Facebook on every mirrored and every promoted post', async () => {
    open()
    await screen.findByRole('heading', { name: 'Top story' })
    const rows = [...document.querySelectorAll('li[data-source="facebook"]')]
    expect(rows).toHaveLength(2)
    for (const row of rows) expect(within(row as HTMLElement).getByRole('link', { name: 'Facebook ↗' }).getAttribute('href')).toMatch(/^https:\/\/www\.facebook\.com\//)
  })

  it('gives each club its colour dot beside its name, and the name always shows', async () => {
    open()
    const club = await screen.findByRole('link', { name: 'Sample Chess Club' })
    expect(club.getAttribute('href')).toBe('/clubs/club-1')
    const dot = club.previousElementSibling as HTMLElement
    expect(dot.getAttribute('aria-hidden')).toBe('true')
    expect(dot.style.backgroundColor).toBe('rgb(31, 78, 121)')
    expect(screen.getByRole('link', { name: 'Post your club’s news' })).toBeTruthy()
  })

  it('leaves out a section with nothing in it, with no empty frame', async () => {
    api.getNewsFeed.mockResolvedValue({ ...feed(), recent: [], clubs: [] })
    open()
    await screen.findByRole('heading', { name: 'Top story' })
    expect(screen.queryByRole('heading', { name: 'Recent tournaments' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'From the clubs' })).toBeNull()
  })

  it('says so, in words, when the news cannot be loaded', async () => {
    api.getNewsFeed.mockRejectedValue(new Error('offline'))
    open()
    expect((await screen.findByRole('alert')).textContent).toContain('could not be loaded')
  })

  it('names the Facebook page as the place to look when the news cannot be loaded, as a link that opens safely', async () => {
    api.getNewsFeed.mockRejectedValue(new Error('offline'))
    open()
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe('The news could not be loaded right now. Try again in a moment, or see our posts on Facebook (opens in a new tab).')
    const link = within(alert).getByRole('link', { name: /Facebook/ })
    expect(link.getAttribute('href')).toBe('https://www.facebook.com/LouisianaChessAssociation')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
  })

  it('says there is nothing yet, with a link to Facebook, when the list is empty and no filter is set; and says no story matches when one is', async () => {
    api.getNewsFeed.mockResolvedValue(feed({ pinned: null, items: [], categories: { results: 0, announcements: 0, clubs: 0, scholastic: 0, board: 0 }, sources: { all: 0, facebook: 0, lca: 0 }, years: [] }))
    open()
    const empty = await screen.findByText(/No posts to show yet/)
    expect(empty.textContent).toBe('No posts to show yet. Our latest are on Facebook (opens in a new tab).')
    const link = within(empty).getByRole('link', { name: /Facebook/ })
    expect([link.getAttribute('href'), link.getAttribute('target'), link.getAttribute('rel')]).toEqual(['https://www.facebook.com/LouisianaChessAssociation', '_blank', 'noopener noreferrer'])
    cleanup()
    open('/news?category=clubs')
    expect(await screen.findByText('No stories match these filters.')).toBeTruthy()
  })

  it('says it is loading while the first answer is on its way', async () => {
    api.getNewsFeed.mockReturnValue(new Promise(() => {}))
    open()
    expect((await screen.findAllByRole('status')).map((n) => n.textContent)).toContain('Loading…')
  })

  it('keeps the Follow block off a narrow screen while the first answer is on its way, so it cannot jump when a short list arrives, and shows it once the list is in', async () => {
    let answer: (value: unknown) => void = () => {}
    api.getNewsFeed.mockReturnValue(new Promise((resolve) => { answer = resolve }))
    open()
    const rail = screen.getByRole('complementary', { name: 'Follow the LCA' })
    expect(rail.className.split(' ')).toContain('max-lg:hidden')
    answer(feed())
    await screen.findByRole('heading', { level: 2, name: 'Recent tournaments' })
    expect(rail.className.split(' ')).not.toContain('max-lg:hidden')
  })

  it('shows the Follow block at every width when the news cannot be loaded', async () => {
    api.getNewsFeed.mockRejectedValue(new Error('offline'))
    open()
    await screen.findByRole('alert')
    expect(screen.getByRole('complementary', { name: 'Follow the LCA' }).className.split(' ')).not.toContain('max-lg:hidden')
  })
})

describe('the chips', () => {
  it('are 48 pixels high, so the button in each is 44 or more in dark mode, where the border is 2 pixels; the category chips and the From switch alike', async () => {
    open()
    await screen.findByRole('group', { name: 'Category' })
    const chips = [...document.querySelectorAll('[data-slot="filter-chip"]')]
    expect(chips.length).toBeGreaterThan(6)
    for (const chip of chips) expect(chip.className, chip.textContent ?? '').toContain('h-12')
  })
})

describe('the filters', () => {
  it('read the address, ask the server for them, and write the address when a chip is pressed', async () => {
    open('/news?category=clubs&source=lca')
    await screen.findByRole('heading', { name: 'Top story' })
    expect(api.getNewsFeed).toHaveBeenLastCalledWith({ source: 'lca', category: 'clubs', year: null })
    expect(screen.getByRole('button', { name: /^Clubs/ }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: /^LCA/ }).getAttribute('aria-pressed')).toBe('true')

    fireEvent.click(screen.getByRole('button', { name: /^Facebook/ }))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/news?category=clubs&source=facebook'))
    await waitFor(() => expect(api.getNewsFeed).toHaveBeenLastCalledWith({ source: 'facebook', category: 'clubs', year: null }))

    fireEvent.click(within(screen.getByRole('group', { name: 'From' })).getByRole('button', { name: /^All/ }))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/news?category=clubs'))
    fireEvent.click(within(screen.getByRole('group', { name: 'Category' })).getByRole('button', { name: /^Clubs/ }))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/news'))
  })

  it('treat a word that is not a filter as none', async () => {
    open('/news?category=weather&source=twitter&year=abc')
    await screen.findByRole('heading', { name: 'Top story' })
    expect(api.getNewsFeed).toHaveBeenLastCalledWith({ source: 'all', category: undefined, year: null })
  })

  it('hide Recent tournaments and From the clubs when a year is browsed, and offer All years', async () => {
    open('/news?year=2025')
    await screen.findByRole('heading', { name: 'Top story' })
    expect(api.getNewsFeed).toHaveBeenLastCalledWith({ source: 'all', category: undefined, year: 2025 })
    expect(screen.queryByRole('heading', { name: 'Recent tournaments' })).toBeNull()
    expect(screen.getByRole('link', { name: 'All years' }).getAttribute('href')).toBe('/news')
    expect(screen.getByRole('link', { name: '2025' }).getAttribute('aria-current')).toBe('page')
  })

  it('Browse by year links each year in the address', async () => {
    open()
    const nav = await screen.findByRole('navigation', { name: 'Browse by year' })
    expect(within(nav).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/news?year=2026', '/news?year=2025'])
  })
})

describe('Load 10 more', () => {
  it('asks with the cursor, adds the rows under the others and drops the button when there are no more', async () => {
    api.getNewsFeed.mockResolvedValueOnce(feed({ next: 'cursor-1' }))
    api.getNewsFeed.mockResolvedValueOnce({ ...feed({ items: [{ ...ROWS.lca, id: 'l9', slug: 'older', title: 'An older story', published_at: '2026-07-04' }] as never, pinned: null, next: null }), recent: [], clubs: [] })
    open()
    fireEvent.click(await screen.findByRole('button', { name: 'Load 10 more' }))
    expect(await screen.findByRole('link', { name: 'An older story' })).toBeTruthy()
    expect(api.getNewsFeed).toHaveBeenLastCalledWith({ source: 'all', category: undefined, year: null, cursor: 'cursor-1' })
    expect(screen.getByRole('link', { name: 'Club night moves to Thursday' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Load 10 more' })).toBeNull()
    expect(screen.getAllByRole('heading', { name: 'Recent tournaments' })).toHaveLength(1)
  })
})

describe('with orgNews off: the Facebook posts alone', () => {
  const NO_CATEGORIES = { results: 0, announcements: 0, clubs: 0, scholastic: 0, board: 0 }
  const facebookOnly = (over = {}) => feed({ pinned: null, items: [ROWS.mirrored, ROWS.promoted] as never, categories: NO_CATEGORIES, sources: { all: 2, facebook: 2, lca: 0 }, ...over })
  beforeEach(() => { flags.orgNews = false })

  it('draws no From switch, since there is one source, and no category chips while no post has a category', async () => {
    api.getNewsFeed.mockResolvedValue(facebookOnly())
    open()
    await screen.findByRole('heading', { name: 'Top story' })
    await screen.findByRole('link', { name: /Open tonight!/ })
    expect(screen.queryByRole('group', { name: 'From' })).toBeNull()
    expect(screen.queryByRole('group', { name: 'Category' })).toBeNull()
    expect(screen.queryByRole('button', { name: /^LCA/ })).toBeNull()
  })

  it('draws the category chips again once a post has a category', async () => {
    api.getNewsFeed.mockResolvedValue(facebookOnly({ categories: { ...NO_CATEGORIES, announcements: 1 } }))
    open()
    expect(await screen.findByRole('group', { name: 'Category' })).toBeTruthy()
    expect(screen.queryByRole('group', { name: 'From' })).toBeNull()
  })

  it('keeps the chips while one is chosen, so it can be put down, and reads an address that names the other source as none', async () => {
    api.getNewsFeed.mockResolvedValue(facebookOnly())
    open('/news?category=clubs&source=lca')
    await screen.findByRole('heading', { name: 'Top story' })
    expect(api.getNewsFeed).toHaveBeenLastCalledWith({ source: 'all', category: 'clubs', year: null })
    expect(screen.getByRole('button', { name: /^Clubs/ }).getAttribute('aria-pressed')).toBe('true')
  })

  it('shows each Facebook post as a row that opens Facebook, and a promoted one as a story of its own', async () => {
    api.getNewsFeed.mockResolvedValue(facebookOnly())
    open()
    const row = await screen.findByRole('link', { name: /Open tonight!/ })
    expect(row.getAttribute('href')).toBe('https://www.facebook.com/example/posts/1')
    expect(row.getAttribute('target')).toBe('_blank')
    expect(row.getAttribute('rel')).toBe('noopener noreferrer')
    expect(screen.getByRole('link', { name: 'The Fall Open is Saturday' }).getAttribute('href')).toBe('/news/fall-open-saturday')
    expect([...document.querySelectorAll('[data-source]')].map((li) => li.getAttribute('data-source'))).toEqual(['facebook', 'facebook'])
  })
})
