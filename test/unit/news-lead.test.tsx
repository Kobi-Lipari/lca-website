// @vitest-environment jsdom
//
// The News page with newsLead on (src/pages/NewsPage.tsx, src/components/news/AssociationPosts.tsx and the list
// variant of src/components/SocialFeed.tsx): "From the association" first, the newest post as a card and older ones as
// rows, then "From our Facebook page" as a short list of dates and first sentences that open Facebook in a new tab, a
// post with no words reading "Photo post". With no association post the first block is left out; with the switch off the
// page is as it was. Every post here is made up, and both answers are given in the test.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { listTitle } from '@domain/news/newsTidy'
import type { SocialPost } from '@domain/news/socialFeed'

const flags = vi.hoisted(() => ({ newsLead: true, instagram: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy({ ...real.DECLARED_SWITCHES, homeV2: false, navyFamily: false }, {
      get: (target, name) => (name === 'newsLead' ? flags.newsLead : name === 'instagram' ? flags.instagram : name === 'feedStaleNote' ? false : Reflect.get(target, name)),
    }),
  }
})
const api = vi.hoisted(() => ({ getPosts: vi.fn() }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { NewsPage } = await import('@/pages/NewsPage')

const POST = (over: Record<string, unknown>) => ({
  id: 'p', slug: 'p', title: 'A post', summary: '', image_url: null, link_url: null, link_label: null, pinned: 0, published_at: '2026-12-12', ...over,
})
const NEWEST = POST({ id: 'p1', slug: 'fixture-state-dates', title: 'Fixture state championship: dates and place set', summary: 'A made up summary that says what happened.', image_url: 'https://example.org/lead.jpg', published_at: '2026-12-12' })
const OLDER = POST({ id: 'p2', slug: 'fixture-website-live', title: 'Fixture post: the new website is live', published_at: '2026-12-01' })

const FACEBOOK = [
  { id: 'a', message: 'Make a Move Monday! Trade one hour of screen time for one game of chess. Two players and 64 squares.', createdAt: '2026-12-07T18:00:00+0000', permalinkUrl: 'https://example.org/fb/a', imageUrl: null },
  { id: 'b', message: '', createdAt: '2026-12-05T18:00:00+0000', permalinkUrl: 'https://example.org/fb/b', imageUrl: 'https://example.org/fb/b.jpg' },
  { id: 'c', message: '', createdAt: '2026-12-04T18:00:00+0000', permalinkUrl: 'https://example.org/fb/c', imageUrl: 'https://example.org/fb/c.jpg', video: true },
  { id: 'd', message: 'The fellas', createdAt: '2026-12-03T18:00:00+0000', permalinkUrl: 'https://example.org/fb/d', imageUrl: null },
]

beforeEach(() => {
  flags.newsLead = true
  flags.instagram = false
  api.getPosts.mockReset()
  api.getPosts.mockResolvedValue([NEWEST, OLDER])
  vi.stubGlobal('fetch', vi.fn(async (input: string) => {
    const body = input.startsWith('/api/facebook-posts') ? { posts: FACEBOOK } : { posts: [] }
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const open = () => render(<MemoryRouter><NewsPage /></MemoryRouter>)

describe('listTitle', () => {
  const base: Pick<SocialPost, 'text' | 'linkTitle' | 'video' | 'images'> = { text: '', linkTitle: null, video: false, images: [] }
  it('is the first sentence, softened as a card title is', () => {
    expect(listTitle({ ...base, text: 'Make a Move Monday! Trade one hour of screen time.' })).toBe('Make a Move Monday!')
    expect(listTitle({ ...base, text: 'THE CLUB MEETS ON THURSDAY.' })).toBe('The club meets on thursday')
  })
  it('is the title of a shared link when the post has no words of its own', () => {
    expect(listTitle({ ...base, linkTitle: 'Round five, live' })).toBe('Round five, live')
  })
  it('is "Photo post" with no words, and "Video post" for a video', () => {
    expect(listTitle({ ...base, images: ['https://example.org/a.jpg'] })).toBe('Photo post')
    expect(listTitle({ ...base, images: ['https://example.org/a.jpg'], video: true })).toBe('Video post')
  })
})

describe('newsLead on', () => {
  it('opens with "From the association", then "From our Facebook page"', async () => {
    open()
    const first = await screen.findByRole('heading', { level: 2, name: 'From the association' })
    const second = await screen.findByRole('heading', { level: 2, name: 'From our Facebook page' })
    expect(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByRole('heading', { name: /Latest from Facebook/ })).toBeNull()
    expect(screen.queryByText('LCA announcements')).toBeNull()
  })

  it('draws the newest post as a card: date, title, summary, picture and one "Read the post" link', async () => {
    open()
    const card = (await screen.findByRole('heading', { level: 3, name: NEWEST.title as string })).closest('article') as HTMLElement
    expect(within(card).getByText('Sat, Dec 12')).toBeTruthy()
    expect(within(card).getByText('A made up summary that says what happened.')).toBeTruthy()
    expect(card.querySelector('img')?.getAttribute('src')).toBe('https://example.org/lead.jpg')
    const links = within(card).getAllByRole('link')
    expect(links).toHaveLength(1)
    expect(links[0].getAttribute('href')).toBe('/news/fixture-state-dates')
    expect(links[0].textContent).toContain('Read the post')
  })

  it('draws the older posts as rows, each a link to its page', async () => {
    open()
    const row = await screen.findByRole('link', { name: /Fixture post: the new website is live/ })
    expect(row.getAttribute('href')).toBe('/news/fixture-website-live')
    expect(row.closest('li')).not.toBeNull()
    expect(within(row).getByText('Tue, Dec 1')).toBeTruthy()
  })

  it('leaves the card without a picture box when the post has no picture', async () => {
    api.getPosts.mockResolvedValue([POST({ id: 'p3', slug: 'plain', title: 'A plain post' })])
    open()
    const card = (await screen.findByRole('heading', { level: 3, name: 'A plain post' })).closest('article') as HTMLElement
    expect(card.querySelector('img')).toBeNull()
  })

  it('leaves the first block out, with no empty box, when there are no association posts', async () => {
    api.getPosts.mockResolvedValue([])
    open()
    expect(await screen.findByRole('heading', { level: 2, name: 'From our Facebook page' })).toBeTruthy()
    await waitFor(() => expect(api.getPosts).toHaveBeenCalled())
    expect(screen.queryByRole('heading', { name: 'From the association' })).toBeNull()
    expect(document.querySelector('[data-slot="from-association"]')).toBeNull()
  })

  it('lists Facebook posts as a date and a first sentence, each opening Facebook in a new tab', async () => {
    open()
    const list = (await screen.findByRole('heading', { level: 2, name: 'From our Facebook page' })).parentElement as HTMLElement
    await waitFor(() => expect(list.querySelectorAll('[data-slot="list-row"]').length).toBe(4))
    const rows = [...list.querySelectorAll<HTMLAnchorElement>('[data-slot="list-row"]')]
    expect(rows.map((r) => r.getAttribute('href'))).toEqual(['https://example.org/fb/a', 'https://example.org/fb/b', 'https://example.org/fb/c', 'https://example.org/fb/d'])
    for (const r of rows) {
      expect(r.getAttribute('target')).toBe('_blank')
      expect(r.getAttribute('rel')).toBe('noopener noreferrer')
      expect(within(r).getByText(/opens in a new tab/).className).toContain('sr-only')
      expect(r.querySelector('svg[aria-hidden="true"]')).not.toBeNull()
    }
    expect(within(rows[0]).getByText('Mon, Dec 7')).toBeTruthy()
    expect(rows[0].textContent).toContain('Make a Move Monday!')
    // No card, no stretched box, no count line: every post is a row.
    expect(list.querySelector('[data-layout]')).toBeNull()
    expect(list.querySelector('[data-slot="thin-posts"]')).toBeNull()
  })

  it('names a post with no words "Photo post", a video "Video post", and keeps a few words as they are', async () => {
    open()
    await waitFor(() => expect(document.querySelectorAll('[data-slot="list-row"]').length).toBe(4))
    const rows = [...document.querySelectorAll<HTMLAnchorElement>('[data-slot="list-row"]')]
    expect(rows[1].textContent).toContain('Photo post')
    expect(rows[2].textContent).toContain('Video post')
    expect(rows[3].textContent).toContain('The fellas')
  })

  it('ends the list with a button to the Facebook page, in a new tab, and draws no unlabeled dot', async () => {
    open()
    const all = await screen.findByRole('link', { name: /See all posts on Facebook/ })
    expect(all.getAttribute('href')).toBe('https://www.facebook.com/LouisianaChessAssociation')
    expect(all.getAttribute('target')).toBe('_blank')
    expect(all.className).toContain('min-h-11')
    expect(document.querySelector('[data-slot="stale-feed-dot"]')).toBeNull()
  })

  it('says so, with a link to the Facebook page, when the posts cannot be read, and keeps the association block', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('made-up network failure') }))
    open()
    expect(await screen.findByRole('link', { name: 'visit our Facebook page' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: 'From the association' })).toBeTruthy()
  })

  it('names Instagram in the heading while its switch is on', async () => {
    flags.instagram = true
    open()
    expect(await screen.findByRole('heading', { level: 2, name: 'From our Facebook and Instagram pages' })).toBeTruthy()
  })

  it('draws nothing under the hero but a loading line until the association posts have answered', async () => {
    let answer!: (list: unknown[]) => void
    api.getPosts.mockReturnValue(new Promise((resolve) => { answer = resolve }))
    open()
    expect(screen.getByRole('status').textContent).toContain('Loading posts')
    expect(document.querySelector('section[hidden]')).not.toBeNull()
    answer([NEWEST])
    expect(await screen.findByRole('heading', { level: 2, name: 'From the association' })).toBeTruthy()
    expect(document.querySelector('section[hidden]')).toBeNull()
  })
})

describe('newsLead off', () => {
  it('is the page as it was: the feed first as cards, LCA announcements under it', async () => {
    flags.newsLead = false
    open()
    expect(await screen.findByRole('heading', { name: 'Latest from Facebook' })).toBeTruthy()
    expect(await screen.findByText('LCA announcements')).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'From the association' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'From our Facebook page' })).toBeNull()
    expect(document.querySelector('[data-slot="list-row"]')).toBeNull()
  })
})
