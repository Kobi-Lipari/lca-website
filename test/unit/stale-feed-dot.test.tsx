// @vitest-environment jsdom
//
// The yellow dot a home page feed shows while it serves its saved posts
// (feedStaleNote): a real button, whose note opens on hover, on focus and on
// a tap, and closes on Escape and when the pointer leaves; "Let the webmaster
// know" posts the feed's name and nothing else to /api/feed-stale-report and
// then thanks the visitor. The Facebook feed and the Instagram section draw
// it only with the switch on and only while their answer is the saved copy.
// No request leaves the test: fetch is replaced with made-up answers.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const flags = vi.hoisted(() => ({ feedStaleNote: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      get feedStaleNote() {
        return flags.feedStaleNote
      },
    },
  }
})

const { StaleFeedDot } = await import('@/components/StaleFeedDot')
const { FacebookFeed } = await import('@/components/FacebookFeed')
const { InstagramFeed } = await import('@/components/InstagramFeed')
const { SocialFeed } = await import('@/components/SocialFeed')

const SAVED = '2026-11-28 00:13:46'
const NOTE = "Showing saved posts from Friday, November 27. The live feed isn't updating."
const THANKS = 'Thanks, the webmaster has been told.'

type Reply = { status: number; body: unknown }
function answers(byPath: Record<string, Reply | (() => Promise<Response>)>) {
  const calls: Array<{ url: string; init?: RequestInit }> = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init })
    const key = Object.keys(byPath).find((k) => url.startsWith(k))
    if (!key) throw new Error(`no made-up answer for ${url}`)
    const reply = byPath[key]
    if (typeof reply === 'function') return reply()
    return new Response(JSON.stringify(reply.body), { status: reply.status, headers: { 'Content-Type': 'application/json' } })
  }))
  return calls
}

const dot = () => screen.getByRole('button', { name: 'This feed is not updating' })
const note = () => document.getElementById(dot().getAttribute('aria-controls')!)!

beforeEach(() => {
  flags.feedStaleNote = true
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('StaleFeedDot', () => {
  it('is a button with its note closed at first', () => {
    render(<StaleFeedDot feed="facebook" cachedAt={SAVED} />)
    expect(dot().getAttribute('aria-expanded')).toBe('false')
    expect(note().hidden).toBe(true)
    expect(note().textContent).toContain(NOTE)
  })

  it('opens on hover and closes when the pointer leaves', () => {
    render(<StaleFeedDot feed="facebook" cachedAt={SAVED} />)
    const wrapper = dot().parentElement!
    fireEvent.mouseEnter(wrapper)
    expect(note().hidden).toBe(false)
    expect(dot().getAttribute('aria-expanded')).toBe('true')
    fireEvent.mouseLeave(wrapper)
    expect(note().hidden).toBe(true)
  })

  it('opens on focus, and Escape closes it and leaves the focus on the dot', () => {
    render(<StaleFeedDot feed="facebook" cachedAt={SAVED} />)
    act(() => dot().focus())
    expect(note().hidden).toBe(false)
    fireEvent.keyDown(within(note()).getByRole('button', { name: 'Let the webmaster know' }), { key: 'Escape' })
    expect(note().hidden).toBe(true)
    expect(document.activeElement).toBe(dot())
  })

  it('stays open on a tap that hovers and focuses the dot just before its click, as a phone does', () => {
    render(<StaleFeedDot feed="facebook" cachedAt={SAVED} />)
    fireEvent.mouseEnter(dot().parentElement!)
    act(() => dot().focus())
    fireEvent.click(dot())
    expect(note().hidden).toBe(false)
  })

  it('closes when the focus moves on to something else on the page', () => {
    render(<><StaleFeedDot feed="facebook" cachedAt={SAVED} /><button type="button">Elsewhere</button></>)
    act(() => dot().focus())
    expect(note().hidden).toBe(false)
    act(() => within(note()).getByRole('button', { name: 'Let the webmaster know' }).focus())
    expect(note().hidden).toBe(false)
    act(() => screen.getByRole('button', { name: 'Elsewhere' }).focus())
    expect(note().hidden).toBe(true)
  })

  it('opens and closes on a tap', () => {
    render(<StaleFeedDot feed="facebook" cachedAt={SAVED} />)
    fireEvent.click(dot())
    expect(note().hidden).toBe(false)
    fireEvent.click(dot())
    expect(note().hidden).toBe(true)
  })

  it('sends the feed\'s name and nothing else, then thanks the visitor', async () => {
    const calls = answers({ '/api/feed-stale-report': { status: 200, body: { told: true } } })
    render(<StaleFeedDot feed="instagram" cachedAt={SAVED} />)
    fireEvent.click(dot())
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Let the webmaster know' }))
    })
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe('/api/feed-stale-report')
    expect(calls[0].init?.method).toBe('POST')
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ feed: 'instagram' })
    expect(within(note()).getByRole('status').textContent).toBe(THANKS)
    expect(screen.queryByRole('button', { name: 'Let the webmaster know' })).toBeNull()
  })

  it('says it did not go through, and keeps the action, when the report fails', async () => {
    answers({ '/api/feed-stale-report': { status: 500, body: { error: 'made-up failure' } } })
    render(<StaleFeedDot feed="facebook" cachedAt={SAVED} />)
    fireEvent.click(dot())
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Let the webmaster know' }))
    })
    expect(note().textContent).toContain('That did not go through. Please try again later.')
    expect(screen.getByRole('button', { name: 'Let the webmaster know' })).toBeTruthy()
  })
})

const FB_POSTS = [{ id: 'fx-fb-1', message: 'A made-up post', createdAt: '2026-11-20T15:30:00Z', permalinkUrl: 'https://example.org/fb1', imageUrl: null }]
const IG_POSTS = [{ id: 'fx-ig-1', caption: 'A made-up photo', createdAt: '2026-11-20T15:30:00Z', permalinkUrl: 'https://example.org/p/1', imageUrl: 'https://example.org/ig/1.jpg', kind: 'image' }]

async function drawn(node: React.ReactNode) {
  render(node)
  await act(async () => {})
}

describe('the dot with words', () => {
  it('carries its words beside the dot, and the words are the name of the button', () => {
    render(<StaleFeedDot feed="facebook" cachedAt={SAVED} label="Facebook posts may be out of date" />)
    const button = screen.getByRole('button', { name: 'Facebook posts may be out of date' })
    expect(button.textContent).toBe('Facebook posts may be out of date')
    expect(button.getAttribute('aria-label')).toBeNull()
    expect(button.className).toContain('min-h-11')
  })

  it('is what the News page\'s feed draws beside its links while it shows saved posts, and nothing while the feed is live', async () => {
    const posts = [{ id: 'fx-fb-1', message: 'A made-up post for tests: club night moves to Thursday this week, 7:00 PM.', createdAt: '2026-11-20T15:30:00Z', permalinkUrl: 'https://example.org/fb1', imageUrl: null }]
    answers({ '/api/facebook-posts': { status: 200, body: { posts, stale: true, cachedAt: SAVED } } })
    await drawn(<SocialFeed variant="full" limit={9} />)
    expect(screen.getByRole('button', { name: 'Facebook posts may be out of date' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'This feed is not updating' })).toBeNull()
    cleanup()
    answers({ '/api/facebook-posts': { status: 200, body: { posts } } })
    await drawn(<SocialFeed variant="full" limit={9} />)
    expect(screen.queryByRole('button', { name: /out of date/ })).toBeNull()
  })
})

describe('the feeds draw the dot only while they show saved posts, with the switch on', () => {
  it.each([
    ['Facebook', () => <FacebookFeed variant="compact" limit={5} />, '/api/facebook-posts', FB_POSTS],
    ['Instagram', () => <InstagramFeed limit={6} />, '/api/instagram-posts', IG_POSTS],
  ] as const)('%s: the dot with the saved copy, with the note naming its day', async (_name, feed, path, posts) => {
    answers({ [path]: { status: 200, body: { posts, stale: true, cachedAt: SAVED } } })
    await drawn(feed())
    expect(note().textContent).toContain(NOTE)
  })

  it.each([
    ['Facebook', () => <FacebookFeed variant="compact" limit={5} />, '/api/facebook-posts', FB_POSTS],
    ['Instagram', () => <InstagramFeed limit={6} />, '/api/instagram-posts', IG_POSTS],
  ] as const)('%s: no dot while the feed is live', async (_name, feed, path, posts) => {
    answers({ [path]: { status: 200, body: { posts } } })
    await drawn(feed())
    expect(screen.queryByRole('button', { name: 'This feed is not updating' })).toBeNull()
  })

  it.each([
    ['Facebook', () => <FacebookFeed variant="compact" limit={5} />, '/api/facebook-posts', FB_POSTS],
    ['Instagram', () => <InstagramFeed limit={6} />, '/api/instagram-posts', IG_POSTS],
  ] as const)('%s: no dot with the switch off, even with the saved copy', async (_name, feed, path, posts) => {
    flags.feedStaleNote = false
    answers({ [path]: { status: 200, body: { posts, stale: true, cachedAt: SAVED } } })
    await drawn(feed())
    expect(screen.queryByRole('button', { name: 'This feed is not updating' })).toBeNull()
  })

  it('keeps the Facebook header as it was with the switch off: "Follow us" the header\'s last child', async () => {
    flags.feedStaleNote = false
    answers({ '/api/facebook-posts': { status: 200, body: { posts: FB_POSTS, stale: true, cachedAt: SAVED } } })
    await drawn(<FacebookFeed variant="compact" limit={5} />)
    const follow = screen.getByRole('link', { name: /Follow us/ })
    expect(follow.parentElement!.lastElementChild).toBe(follow)
    expect(follow.parentElement!.children).toHaveLength(2)
  })
})
