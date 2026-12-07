// @vitest-environment jsdom
//
// The home page's Instagram section (src/components/InstagramFeed.tsx): it
// asks /api/instagram-posts for six posts and draws each as a picture that
// opens its post on Instagram in a new tab, under an "Instagram" heading with
// a "Follow us" link to the account. While the posts load, when there are
// none, and when the answer is an error, it draws nothing at all. No request
// leaves the test: fetch is replaced with made-up answers.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { InstagramFeed } from '@/components/InstagramFeed'
import { photoName } from '@/lib/instagram'
import { INSTAGRAM_URL } from '@/lib/nav'

const POST = (n: number, extra: Record<string, unknown> = {}) => ({
  id: `fx-ig-${n}`, caption: `Sample post ${n}`, createdAt: '2026-11-28T18:00:00+0000',
  permalinkUrl: `https://example.org/p/${n}`, imageUrl: `https://example.org/ig/${n}.jpg`, kind: 'image', ...extra,
})

function answer(status: number, body: unknown) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

async function drawn(limit?: number) {
  const view = render(<InstagramFeed limit={limit} />)
  await act(async () => {})
  return view
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('InstagramFeed', () => {
  it('asks for six posts and draws each as a picture that opens the post in a new tab', async () => {
    const fetchMock = answer(200, { posts: [1, 2, 3, 4, 5, 6].map((n) => POST(n)) })
    await drawn()
    expect(fetchMock).toHaveBeenCalledWith('/api/instagram-posts?limit=6')
    const section = screen.getByRole('region', { name: 'Instagram' })
    const posts = within(section).getAllByRole('listitem').map((li) => within(li).getByRole('link'))
    expect(posts.map((a) => a.getAttribute('href'))).toEqual([1, 2, 3, 4, 5, 6].map((n) => `https://example.org/p/${n}`))
    for (const a of posts) {
      expect(a.getAttribute('target')).toBe('_blank')
      expect(a.getAttribute('rel')).toBe('noopener noreferrer')
    }
    expect(within(posts[0]).getByRole('img').getAttribute('alt')).toBe('Sample post 1')
    expect(within(posts[0]).getByRole('img').getAttribute('loading')).toBe('lazy')
    const follow = within(section).getByRole('link', { name: /^Follow us\s*on Instagram\s*$/ })
    expect(follow.getAttribute('href')).toBe(INSTAGRAM_URL)
    expect(follow.getAttribute('target')).toBe('_blank')
  })

  it('draws the kept posts the same way when the answer is stale', async () => {
    answer(200, { posts: [POST(1)], stale: true, cachedAt: '2026-11-28 00:13:46' })
    await drawn()
    expect(within(screen.getByRole('region', { name: 'Instagram' })).getAllByRole('listitem')).toHaveLength(1)
  })

  it('draws no more posts than asked for', async () => {
    answer(200, { posts: [1, 2, 3, 4].map((n) => POST(n)) })
    await drawn(3)
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
  })

  it.each([
    ['no posts', 200, { posts: [] }],
    ['a 502 with nothing kept', 502, { error: 'Instagram feed is not configured' }],
    ['the 404 of the switch off', 404, { error: 'Not found' }],
    ['an answer with no list', 200, {}],
  ])('draws nothing at all with %s', async (_name, status, body) => {
    answer(status, body)
    const { container } = await drawn()
    expect(container.innerHTML).toBe('')
  })

  it('draws nothing at all when the request fails, and nothing while it waits', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('made-up network failure') }))
    expect((await drawn()).container.innerHTML).toBe('')
    cleanup()
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
    expect((await drawn()).container.innerHTML).toBe('')
  })

  it('takes out a post whose picture does not load, and draws nothing once none is left', async () => {
    answer(200, { posts: [POST(1), POST(2)] })
    const { container } = await drawn()
    const pictures = screen.getAllByRole('img')
    act(() => { fireEvent.error(pictures[0]) })
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
    expect(within(screen.getByRole('listitem')).getByRole('link').getAttribute('href')).toBe('https://example.org/p/2')
    act(() => { fireEvent.error(screen.getByRole('img')) })
    expect(container.innerHTML).toBe('')
  })

  it('leaves out a post with no picture or no address', async () => {
    answer(200, { posts: [POST(1), { ...POST(2), imageUrl: undefined }, { ...POST(3), permalinkUrl: null }] })
    await drawn()
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
  })
})

describe('photoName', () => {
  it('reads a photo by its caption\'s first line, its spaces closed up', () => {
    expect(photoName({ caption: 'Club   night\nSecond line', kind: 'image' })).toBe('Club night')
  })

  it('skips blank lines at the start of a caption', () => {
    expect(photoName({ caption: '\n  \nWinners of the fall open', kind: 'image' })).toBe('Winners of the fall open')
  })

  it('cuts a long caption at a word near 120 letters', () => {
    const name = photoName({ caption: 'word '.repeat(60), kind: 'image' })
    expect(name.length).toBeLessThanOrEqual(121)
    expect(name.endsWith('word…')).toBe(true)
  })

  it('gives a plain stand-in when there is no caption', () => {
    expect(photoName({ caption: '', kind: 'image' })).toBe('A photo on LCA’s Instagram')
    expect(photoName({ caption: '  ', kind: 'video' })).toBe('A video on LCA’s Instagram')
    expect(photoName({ caption: '', kind: 'album' })).toBe('A photo on LCA’s Instagram')
  })
})
