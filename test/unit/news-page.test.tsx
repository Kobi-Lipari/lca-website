// @vitest-environment jsdom
//
// The News page with newNews on (WS10): Latest, Recent tournaments and From the
// clubs, the filters in the address, Load 10 more, Browse by year, and the rail.
// No standings table or crosstable is ever on /news, Follow on Facebook stays,
// and every mirrored and promoted post carries a link to Facebook. The server's
// answers are made up and given in the test; nothing reaches a network.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { feed, ROWS } from './news-fixtures'

const api = vi.hoisted(() => ({ getNewsFeed: vi.fn() }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { NewsFeedPage } = await import('@/pages/NewsFeedPage')

function Where() {
  const l = useLocation()
  return <output data-testid="where">{l.pathname}{l.search}</output>
}
const open = (url = '/news') => render(<MemoryRouter initialEntries={[url]}><NewsFeedPage /><Where /></MemoryRouter>)

beforeEach(() => {
  api.getNewsFeed.mockReset()
  api.getNewsFeed.mockResolvedValue(feed())
})
afterEach(cleanup)

describe('the page', () => {
  it('draws Latest, Recent tournaments and From the clubs under one heading each, and the rail', async () => {
    open()
    expect(await screen.findByRole('heading', { level: 2, name: 'Latest' })).toBeTruthy()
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
    await screen.findByRole('heading', { name: 'Latest' })
    const rows = [...document.querySelectorAll('li[data-source="facebook"]')]
    expect(rows).toHaveLength(2)
    for (const row of rows) expect(within(row as HTMLElement).getByRole('link', { name: 'From our Facebook page ↗' }).getAttribute('href')).toMatch(/^https:\/\/www\.facebook\.com\//)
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
    await screen.findByRole('heading', { name: 'Latest' })
    expect(screen.queryByRole('heading', { name: 'Recent tournaments' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'From the clubs' })).toBeNull()
  })

  it('says so, in words, when the news cannot be loaded', async () => {
    api.getNewsFeed.mockRejectedValue(new Error('offline'))
    open()
    expect((await screen.findByRole('alert')).textContent).toContain('could not be loaded')
  })
})

describe('the filters', () => {
  it('read the address, ask the server for them, and write the address when a chip is pressed', async () => {
    open('/news?category=clubs&source=lca')
    await screen.findByRole('heading', { name: 'Latest' })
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
    await screen.findByRole('heading', { name: 'Latest' })
    expect(api.getNewsFeed).toHaveBeenLastCalledWith({ source: 'all', category: undefined, year: null })
  })

  it('hide Recent tournaments and From the clubs when a year is browsed, and offer All years', async () => {
    open('/news?year=2025')
    await screen.findByRole('heading', { name: 'Latest' })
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
