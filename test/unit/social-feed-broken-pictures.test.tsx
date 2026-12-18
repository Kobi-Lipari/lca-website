// @vitest-environment jsdom
//
// A picture on the news feed that fails to load (an expired Facebook CDN address): its frame is taken
// out so the card is words alone, a photo-only post with no other picture is dropped, and an album
// keeps the pictures that did load. Every post is made up; nothing reaches Facebook.
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { withoutBroken, type SocialPost } from '@domain/news/socialFeed'

// The feed as it was, before the tidier feed (newsTidy) leaves out a post with no words; that switch's own test is news-tidy.test.tsx.
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: new Proxy(real.FEATURES, { get: (target, key) => (key === 'newsTidy' ? false : Reflect.get(target, key)) }) }
})
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
const { SocialFeed } = await import('@/components/SocialFeed')

const FACEBOOK = [
  { id: 'a', message: 'Club night at the library, where twenty players of every age and rating met over the boards', createdAt: '2026-11-20T18:00:00+0000', permalinkUrl: 'https://example.org/fb/a', imageUrl: 'https://example.org/fb/a.jpg' },
  { id: 'b', message: '', createdAt: '2026-11-19T18:00:00+0000', permalinkUrl: 'https://example.org/fb/b', imageUrl: 'https://example.org/fb/b.jpg' },
  { id: 'c', message: 'Highlights from the state championship, with three rounds of games from the open section and the scholastic room', createdAt: '2026-11-18T18:00:00+0000', permalinkUrl: 'https://example.org/fb/c', imageUrl: 'https://example.org/fb/c1.jpg', images: ['https://example.org/fb/c1.jpg', 'https://example.org/fb/c2.jpg'] },
]

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async (input: string) =>
    new Response(JSON.stringify(input.startsWith('/api/facebook-posts') ? { posts: FACEBOOK } : { posts: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } })))
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const card = (id: string) => document.querySelector(`a[href="https://example.org/fb/${id}"]`) as HTMLAnchorElement | null
const img = (src: string) => document.querySelector(`img[src="${src}"]`) as HTMLImageElement

describe('a picture that fails to load', () => {
  it('leaves a text-only card in the full feed, draws no card for a photo with no words, and keeps a gallery\'s other pictures', async () => {
    render(<SocialFeed variant="full" limit={9} />)
    await waitFor(() => expect(card('a')).not.toBeNull())
    // A photo with no words is no card to begin with (it is counted in the line under the cards).
    expect(card('b')).toBeNull()

    fireEvent.error(img('https://example.org/fb/a.jpg'))
    fireEvent.error(img('https://example.org/fb/c1.jpg'))

    await waitFor(() => expect(card('a')!.dataset.layout).toBe('text'))
    expect(card('a')!.querySelector('img')).toBeNull()
    expect(card('a')!.textContent).toContain('Club night at the library')
    expect(card('b')).toBeNull()
    expect(card('c')!.dataset.layout).toBe('photo')
    expect(card('c')!.querySelectorAll('img')).toHaveLength(1)
  })

  it('does the same in the narrow column', async () => {
    render(<SocialFeed variant="compact" limit={5} />)
    await waitFor(() => expect(card('a')).not.toBeNull())
    fireEvent.error(img('https://example.org/fb/a.jpg'))
    fireEvent.error(img('https://example.org/fb/b.jpg'))
    await waitFor(() => expect(card('a')!.querySelector('img')).toBeNull())
    expect(card('a')!.textContent).toContain('Club night at the library')
    expect(card('b')).toBeNull()
  })
})

describe('withoutBroken', () => {
  const post = (over: Partial<SocialPost>): SocialPost => ({
    key: 'facebook:x', source: 'facebook', text: '', createdAt: '2026-11-20T18:00:00Z', permalinkUrl: 'https://example.org/x',
    images: [], video: false, linkTitle: null, linkUrl: null, ...over,
  })
  it('keeps a post untouched when none of its pictures failed, and drops one left empty', () => {
    const keep = post({ images: ['https://example.org/1.jpg'] })
    expect(withoutBroken([keep], new Set())[0]).toBe(keep)
    expect(withoutBroken([keep], new Set(['https://example.org/other.jpg']))[0]).toBe(keep)
    expect(withoutBroken([keep], new Set(['https://example.org/1.jpg']))).toEqual([])
    const words = post({ text: 'Hello', images: ['https://example.org/1.jpg'] })
    expect(withoutBroken([words], new Set(['https://example.org/1.jpg']))[0].images).toEqual([])
  })
})

describe('the homepage news lead', () => {
  it('takes its photo out when the picture fails to load, leaving the story\'s words', async () => {
    const { NewsBandV2 } = await import('@/components/home/NewsBand')
    const post = { id: 1, slug: 'lead', title: 'Club night at the library', summary: '', image_url: 'https://example.org/lead.jpg', link_url: null, link_label: null, pinned: 0, published_at: '2026-12-05T15:00:00Z', facebook_url: null } as never
    const { container } = render(<MemoryRouter><NewsBandV2 posts={[post]} loading={false} now={new Date('2026-12-06T12:00:00Z')} instagramLive={false} /></MemoryRouter>)
    const lead = container.querySelector('img[src="https://example.org/lead.jpg"]') as HTMLImageElement
    expect(lead).not.toBeNull()
    fireEvent.error(lead)
    expect(container.querySelector('article img')).toBeNull()
    expect(container.querySelector('article')!.textContent).toContain('Club night at the library')
  })
})
