// @vitest-environment jsdom
//
// The news feed on the page (src/components/SocialFeed.tsx), the homepage's
// news band and the News page: each post drawn as the card that suits it,
// Facebook alone with no error while Instagram is off or has no key, a feed
// that fails leaving the other, and the site's own news left out, with no
// empty box, when no post is showing. Every post here is made up, and the
// two feeds are answered here; nothing reaches Facebook or Instagram.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const flags = vi.hoisted(() => ({ instagram: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    // The band as the news work wrote it: the part switches at their declared values (off), as before homeV2.
    FEATURES: new Proxy({ ...real.DECLARED_SWITCHES, orgNews: true, homeV2: false, navyFamily: false, newsTidy: false }, {
      get: (target, name) => (name === 'instagram' ? flags.instagram : name === 'feedStaleNote' ? false : Reflect.get(target, name)),
    }),
  }
})
const api = vi.hoisted(() => ({ getPosts: vi.fn() }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { SocialFeed } = await import('@/components/SocialFeed')
const { NewsBand } = await import('@/components/home/NewsBand')
const { NewsPage } = await import('@/pages/NewsPage')

const LONG = 'The fall scholastic championship drew more than two hundred players from across the state this weekend, with sections from kindergarten through high school. '.repeat(3).trim()

const FACEBOOK = [
  { id: 'fx-photo', message: 'Photos from club night at the library, where twenty players of every age and rating met over the boards', createdAt: '2026-11-20T18:00:00+0000', permalinkUrl: 'https://example.org/fb/photo', imageUrl: 'https://example.org/fb/photo.jpg', linkTitle: null, linkUrl: null },
  { id: 'fx-album', message: 'Highlights from the state championship, with three rounds of games from the open section and the scholastic room', createdAt: '2026-11-19T18:00:00+0000', permalinkUrl: 'https://example.org/fb/album', imageUrl: 'https://example.org/fb/a1.jpg', images: ['https://example.org/fb/a1.jpg', 'https://example.org/fb/a2.jpg', 'https://example.org/fb/a3.jpg'], linkTitle: null, linkUrl: null },
  { id: 'fx-video', message: '', createdAt: '2026-11-18T18:00:00+0000', permalinkUrl: 'https://example.org/fb/video', imageUrl: 'https://example.org/fb/video.jpg', video: true, linkTitle: null, linkUrl: null },
  { id: 'fx-clip', message: 'Round five of the state championship, filmed from the main hall with a full replay of the last game', createdAt: '2026-11-17T20:00:00+0000', permalinkUrl: 'https://example.org/fb/clip', imageUrl: 'https://example.org/fb/clip.jpg', video: true, linkTitle: null, linkUrl: null },
  { id: 'fx-thin', message: 'The fellas', createdAt: '2026-11-17T19:00:00+0000', permalinkUrl: 'https://example.org/fb/thin', imageUrl: 'https://example.org/fb/thin.jpg', linkTitle: null, linkUrl: null },
  { id: 'fx-short', message: 'Club night moves to Thursday this week because the library is closed on Wednesday.', createdAt: '2026-11-17T18:00:00+0000', permalinkUrl: 'https://example.org/fb/short', imageUrl: null, linkTitle: null, linkUrl: null },
  { id: 'fx-long', message: LONG, createdAt: '2026-11-16T18:00:00+0000', permalinkUrl: 'https://example.org/fb/long', imageUrl: null, linkTitle: null, linkUrl: null },
  { id: 'fx-link', message: 'Watch round five of the state championship live, with commentary from the board and a replay https://example.org/v', createdAt: '2026-11-15T18:00:00+0000', permalinkUrl: 'https://example.org/fb/link', imageUrl: null, linkTitle: 'Round five, live', linkUrl: 'https://www.example.org/v' },
  { id: 'fx-empty', message: 'https://example.org/nothing', createdAt: '2026-11-14T18:00:00+0000', permalinkUrl: 'https://example.org/fb/empty', imageUrl: null, linkTitle: 'This content isn\'t available right now', linkUrl: null },
]

const INSTAGRAM = [
  { id: 'fx-ig-1', caption: 'A made-up Instagram photo of the blitz finals, taken just before the last round began on Sunday', createdAt: '2026-11-21T18:00:00+0000', permalinkUrl: 'https://example.org/ig/1', imageUrl: 'https://example.org/ig/1.jpg', kind: 'image' },
]

type Answer = { status: number; body: unknown } | 'throw'
const answers: { facebook: Answer; instagram: Answer } = { facebook: { status: 200, body: { posts: FACEBOOK } }, instagram: { status: 200, body: { posts: INSTAGRAM } } }
const asked: string[] = []

beforeEach(() => {
  flags.instagram = false
  asked.length = 0
  answers.facebook = { status: 200, body: { posts: FACEBOOK } }
  answers.instagram = { status: 200, body: { posts: INSTAGRAM } }
  api.getPosts.mockReset()
  vi.stubGlobal('fetch', vi.fn(async (input: string) => {
    asked.push(input)
    const answer = input.startsWith('/api/instagram-posts') ? answers.instagram : answers.facebook
    if (answer === 'throw') throw new Error('made-up network failure')
    return new Response(JSON.stringify(answer.body), { status: answer.status, headers: { 'Content-Type': 'application/json' } })
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const cardFor = (href: string) => document.querySelector(`a[href="${href}"]`) as HTMLAnchorElement | null

describe('the cards, by what each post has', () => {
  it('draws a photo, a gallery, a video, a short quote, a cut long text and a link, and leaves out a post with nothing to show', async () => {
    render(<SocialFeed variant="full" limit={9} />)
    await waitFor(() => expect(cardFor('https://example.org/fb/photo')).not.toBeNull())

    expect(cardFor('https://example.org/fb/photo')!.dataset.layout).toBe('photo')
    expect(cardFor('https://example.org/fb/photo')!.querySelectorAll('img')).toHaveLength(1)

    const album = cardFor('https://example.org/fb/album')!
    expect(album.dataset.layout).toBe('gallery')
    expect(album.querySelectorAll('img')).toHaveLength(3)
    expect(within(album).getByText('3 photos').className).toContain('sr-only')

    const video = cardFor('https://example.org/fb/clip')!
    expect(video.dataset.layout).toBe('photo')
    expect(within(video).getByText('Video').className).toContain('sr-only')

    const short = cardFor('https://example.org/fb/short')!
    expect(short.dataset.layout).toBe('text')
    expect(short.querySelector('img')).toBeNull()
    expect(within(short).getByText('Club night moves to Thursday this week because the library is closed on Wednesday.').className).toContain('text-lg')
    expect(within(short).queryByText(/Read more/)).toBeNull()

    const long = cardFor('https://example.org/fb/long')!
    expect(long.dataset.layout).toBe('long-text')
    expect(long.querySelector('img')).toBeNull()
    expect(within(long).getByText(/Read more on Facebook/)).toBeTruthy()
    expect(long.textContent).toContain('…')
    expect(long.textContent!.length).toBeLessThan(LONG.length)

    const link = cardFor('https://example.org/fb/link')!
    expect(link.dataset.layout).toBe('link')
    expect(within(link).getByText('Round five, live')).toBeTruthy()
    expect(within(link).getByText('example.org')).toBeTruthy()
    expect(link.textContent).not.toContain('https://')

    expect(cardFor('https://example.org/fb/empty')).toBeNull()
  })

  it('draws no card for a post with fewer than 12 words of its own, and counts such posts in one line under the cards', async () => {
    render(<SocialFeed variant="full" limit={9} />)
    await waitFor(() => expect(cardFor('https://example.org/fb/photo')).not.toBeNull())
    // A photo with a two word caption and a video with no words are not cards.
    expect(cardFor('https://example.org/fb/thin')).toBeNull()
    expect(cardFor('https://example.org/fb/video')).toBeNull()
    const line = document.querySelector('[data-slot="thin-posts"]')!
    expect(line.textContent).toBe('2 photo posts are on Facebook.')
    // The line sits under the cards, before the link to the page.
    const grid = document.querySelector('a[data-layout]')!.parentElement!
    expect(grid.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('opens every card\'s post in a new tab, newest first', async () => {
    render(<SocialFeed variant="full" limit={9} />)
    await waitFor(() => expect(cardFor('https://example.org/fb/photo')).not.toBeNull())
    const cards = [...document.querySelectorAll<HTMLAnchorElement>('a[data-layout]')]
    expect(cards.map((a) => a.getAttribute('href'))).toEqual([
      'https://example.org/fb/photo', 'https://example.org/fb/album', 'https://example.org/fb/clip',
      'https://example.org/fb/short', 'https://example.org/fb/long', 'https://example.org/fb/link',
    ])
    for (const a of cards) {
      expect(a.target).toBe('_blank')
      expect(a.rel).toContain('noopener')
    }
  })

  it('shows a small picture only beside the rows that have one in the narrow column', async () => {
    render(<SocialFeed variant="compact" limit={6} />)
    await waitFor(() => expect(cardFor('https://example.org/fb/photo')).not.toBeNull())
    expect(cardFor('https://example.org/fb/photo')!.querySelector('img')).not.toBeNull()
    expect(cardFor('https://example.org/fb/short')!.querySelector('img')).toBeNull()
    expect(within(cardFor('https://example.org/fb/video')!).getByText('Shared a video')).toBeTruthy()
  })
})

describe('Facebook and Instagram together', () => {
  it('asks only Facebook while the instagram switch is off', async () => {
    render(<SocialFeed variant="full" limit={9} />)
    await waitFor(() => expect(cardFor('https://example.org/fb/photo')).not.toBeNull())
    expect(asked.every((url) => url.startsWith('/api/facebook-posts'))).toBe(true)
    expect(screen.queryByText(/Instagram/)).toBeNull()
  })

  it('mixes Instagram in by date while the switch is on', async () => {
    flags.instagram = true
    render(<SocialFeed variant="full" limit={9} />)
    await waitFor(() => expect(cardFor('https://example.org/ig/1')).not.toBeNull())
    expect(document.querySelector('a[data-layout]')!.getAttribute('href')).toBe('https://example.org/ig/1')
    expect(screen.getByText('Follow us on Instagram')).toBeTruthy()
  })

  it.each([
    ['Instagram has no key yet (an empty list)', { status: 200, body: { posts: [] } }],
    ['Instagram fails', { status: 424, body: { error: 'Could not load Instagram posts' } }],
    ['Instagram does not answer', 'throw'],
  ] as const)('shows Facebook alone with no error when %s', async (_name, answer) => {
    flags.instagram = true
    answers.instagram = answer as Answer
    render(<SocialFeed variant="full" limit={9} />)
    await waitFor(() => expect(cardFor('https://example.org/fb/photo')).not.toBeNull())
    expect(screen.queryByText(/Couldn't load/)).toBeNull()
  })

  it('shows Instagram alone when Facebook fails', async () => {
    flags.instagram = true
    answers.facebook = { status: 424, body: { error: 'Could not load Facebook posts' } }
    render(<SocialFeed variant="full" limit={9} />)
    await waitFor(() => expect(cardFor('https://example.org/ig/1')).not.toBeNull())
    expect(screen.queryByText(/Couldn't load/)).toBeNull()
  })

  it('says so, with a link to the Facebook page, only when nothing could be read', async () => {
    answers.facebook = 'throw'
    render(<SocialFeed variant="full" limit={9} />)
    expect(await screen.findByText(/Couldn't load our posts right now/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'visit our Facebook page' })).toBeTruthy()
  })
})

const LCA_POST = { id: 'fx-post', slug: 'fixture-post', title: 'Fixture announcement', summary: 'A made-up announcement.', image_url: null, link_url: null, link_label: null, pinned: 0, published_at: '2026-11-20 18:00:00' }

describe('the homepage news band', () => {
  it('is the social feed alone, with no empty news box, when no LCA post is showing', async () => {
    render(<MemoryRouter><NewsBand posts={[]} loading={false} /></MemoryRouter>)
    expect(screen.getByRole('heading', { name: 'News' })).toBeTruthy()
    expect(screen.queryByText(/No news yet/)).toBeNull()
    await waitFor(() => expect(cardFor('https://example.org/fb/photo')!.dataset.layout).toBe('photo'))
  })

  it('puts the showing LCA posts beside the narrow feed', async () => {
    render(<MemoryRouter><NewsBand posts={[LCA_POST] as never} loading={false} /></MemoryRouter>)
    expect(screen.getByText('Fixture announcement')).toBeTruthy()
    await waitFor(() => expect(cardFor('https://example.org/fb/photo')).not.toBeNull())
    expect(cardFor('https://example.org/fb/photo')!.className).toContain('border-b')
  })
})

describe('the News page', () => {
  it('leaves out LCA announcements, with no empty box, when none is showing, and puts the feed first', async () => {
    api.getPosts.mockResolvedValue([])
    render(<MemoryRouter><NewsPage /></MemoryRouter>)
    await waitFor(() => expect(cardFor('https://example.org/fb/photo')).not.toBeNull())
    await waitFor(() => expect(api.getPosts).toHaveBeenCalled())
    expect(screen.queryByText('LCA announcements')).toBeNull()
    expect(screen.queryByText(/No announcements yet/)).toBeNull()
    expect(screen.getByRole('heading', { name: 'Latest from Facebook' })).toBeTruthy()
  })

  it('shows LCA announcements under the feed while one is showing', async () => {
    api.getPosts.mockResolvedValue([LCA_POST])
    render(<MemoryRouter><NewsPage /></MemoryRouter>)
    const announcement = await screen.findByText('Fixture announcement')
    const feedHeading = screen.getByRole('heading', { name: 'Latest from Facebook' })
    expect(feedHeading.compareDocumentPosition(announcement) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('names Instagram in the heading while its switch is on', async () => {
    flags.instagram = true
    api.getPosts.mockResolvedValue([])
    render(<MemoryRouter><NewsPage /></MemoryRouter>)
    expect(await screen.findByRole('heading', { name: 'Latest from Facebook and Instagram' })).toBeTruthy()
  })
})
