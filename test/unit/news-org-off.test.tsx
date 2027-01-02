// @vitest-environment jsdom
//
// The News page, a post's own page and the homepage's news band with the orgNews switch off, as the site ships it, and the
// same three with it on. With it off the association's own posts (the ones written in Admin under News posts) are not asked
// for and not drawn: the News page is the social feed alone, with no empty heading, the band on the home page is that feed
// alone, and a post's address reads as a missing page. With it on they are as they were. Every post here is made up and the
// answers are given in the test; nothing reaches a network.
import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const state = vi.hoisted(() => ({ orgNews: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy({ ...real.DECLARED_SWITCHES, homeV2: false, homeLighter: false, navyFamily: false, newsTidy: false }, {
      get: (target, name) => (name === 'orgNews' ? state.orgNews : name === 'feedStaleNote' || name === 'instagram' ? false : Reflect.get(target, name)),
    }),
  }
})
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
const api = vi.hoisted(() => ({ getPosts: vi.fn(), getPost: vi.fn(), clearinghouse: vi.fn() }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), getPosts: api.getPosts, getPost: api.getPost }))
vi.mock('@/areas/events/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/areas/events/api')>()),
  getPosts: api.getPosts, getClearinghouse: api.clearinghouse,
}))

const { NewsPage } = await import('@/pages/NewsPage')
const { NewsPostPage } = await import('@/pages/NewsPostPage')
const { NewHome } = await import('@/components/home/NewHome')

const POST = { id: 'p1', slug: 'fixture-announcement', title: 'Fixture announcement', summary: 'A made-up announcement.', image_url: null, link_url: null, link_label: null, pinned: 0, published_at: new Date().toISOString() }
const FACEBOOK = { posts: [{ id: 'f1', message: 'Club night moves to Thursday this week because the library is closed on Wednesday, so bring a board and a friend.', createdAt: '2026-12-07T18:00:00+0000', permalinkUrl: 'https://example.org/fb/1', imageUrl: null }] }
const auth = { user: null, member: null, role: 'member', managedClubs: [] } as unknown as AuthContextValue

/**
 * Lets the answers above arrive and be drawn. Each is given at once, so one turn of the timers inside act does it. A findBy
 * gives up after a second by the clock, which drawing the home page's band can outlast on a loaded machine.
 */
const answered = () => act(() => new Promise<void>((done) => { setTimeout(done, 0) }))

beforeEach(() => {
  state.orgNews = false
  api.getPosts.mockReset()
  api.getPost.mockReset()
  api.clearinghouse.mockReset()
  api.getPosts.mockResolvedValue([POST])
  api.getPost.mockResolvedValue(POST)
  api.clearinghouse.mockResolvedValue({ tournaments: [] })
  vi.stubGlobal('fetch', vi.fn(async (input: string) => new Response(JSON.stringify(input.startsWith('/api/facebook-posts') ? FACEBOOK : { posts: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } })))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the News page', () => {
  it('with orgNews off asks for no association post, draws none and is the social feed alone, with no empty heading', async () => {
    render(<MemoryRouter><NewsPage /></MemoryRouter>)
    await answered()
    // The post is the lead card: its words, cut between its title and its text.
    const lead = document.querySelector('[data-slot="news-lead"]')!
    expect(lead.textContent).toMatch(/Club night moves to Thursday this week/)
    expect(lead.querySelector('h3 a')!.getAttribute('href')).toMatch(/^https:/)
    expect(api.getPosts).not.toHaveBeenCalled()
    expect(screen.queryByText('Fixture announcement')).toBeNull()
    expect(screen.queryByText('LCA announcements')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Latest from Facebook' })).toBeTruthy()
    // Every heading on the page has something under it.
    const headings = screen.getAllByRole('heading', { level: 2 })
    expect(headings).toHaveLength(1)
    // No holding mark for a part that never arrives: the footer is not held back by posts that are not asked for.
    expect(document.querySelector('[data-page-hold]')).toBeNull()
  })

  it('with orgNews off and the feed empty says so in a line, with no empty block', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ posts: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } })))
    render(<MemoryRouter><NewsPage /></MemoryRouter>)
    await answered()
    expect(screen.getByText('No recent posts to show here. See everything on our Facebook page.')).toBeTruthy()
    expect(screen.queryByText('LCA announcements')).toBeNull()
  })

  it('with orgNews on asks for the posts and draws them under the feed, as it did', async () => {
    state.orgNews = true
    render(<MemoryRouter><NewsPage /></MemoryRouter>)
    await answered()
    expect(screen.getByText('Fixture announcement')).toBeTruthy()
    expect(api.getPosts).toHaveBeenCalledTimes(1)
    expect(screen.getByText('LCA announcements')).toBeTruthy()
  })
})

describe('a post\'s own page', () => {
  const open = () => render(<MemoryRouter initialEntries={['/news/fixture-announcement']}><Routes><Route path="/news/:slug" element={<NewsPostPage />} /></Routes></MemoryRouter>)

  it('with orgNews off and the server answering that it is not there reads as a missing page', async () => {
    api.getPost.mockRejectedValue(new Error('Post not found'))
    open()
    await answered()
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeTruthy()
    expect(screen.queryByText("This post isn't available.")).toBeNull()
    // The way out leads to the list of news, then Home, and the tab says what the page is.
    expect(screen.getByRole('link', { name: 'News' }).getAttribute('href')).toBe('/news')
    expect(screen.getByRole('link', { name: 'Home' }).getAttribute('href')).toBe('/')
    expect(document.title).toContain('Page not found')
  })

  it('with orgNews off still draws a post the server has a page for, such as a Facebook post given its own page', async () => {
    api.getPost.mockResolvedValue({ ...POST, title: 'A promoted story' })
    open()
    await answered()
    expect(screen.getByRole('heading', { level: 1, name: 'A promoted story' })).toBeTruthy()
  })

  it('with orgNews on keeps its own words for a post that is not there', async () => {
    state.orgNews = true
    api.getPost.mockRejectedValue(new Error('Post not found'))
    open()
    await answered()
    expect(screen.getByText("This post isn't available.")).toBeTruthy()
    expect(screen.queryByText('Page not found')).toBeNull()
  })
})

describe('the homepage\'s news band', () => {
  const draw = () => render(<AuthContext.Provider value={auth}><MemoryRouter><NewHome /></MemoryRouter></AuthContext.Provider>)

  it('with orgNews off asks for no association post and is the social feed alone', async () => {
    draw()
    await answered()
    expect(screen.getByText('Club night moves to Thursday this week because the library is closed on Wednesday, so bring a board and a friend.')).toBeTruthy()
    expect(api.getPosts).not.toHaveBeenCalled()
    expect(screen.queryByText('Fixture announcement')).toBeNull()
  })

  it('with orgNews on asks for the posts and lists them beside the feed, as it did', async () => {
    state.orgNews = true
    draw()
    await answered()
    expect(screen.getByText('Fixture announcement')).toBeTruthy()
    expect(api.getPosts).toHaveBeenCalledTimes(1)
  })
})
