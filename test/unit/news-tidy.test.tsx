// @vitest-environment jsdom
//
// The tidier news feed (the newsTidy switch, domain/news/newsTidy.ts and src/components/SocialFeed.tsx): which posts
// show and in what order, each card's own first sentence as its title, a small source tag and a plain date in place of
// the "Facebook" label, and picture addresses that have expired never asked for. Every post here is made up.
import { cleanup, render, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DECLARED_SWITCHES } from '@/lib/features'
import { cardTitle, hasRealText, isBareDomain, isThin, ownWords, plainDay, splitThin, thinLine, tidyFeed, unshout, wordCount } from '@domain/news/newsTidy'
import { pictureExpired, pictureExpiresAt } from '@domain/news/pictureExpiry'
import { fromFacebook, type SocialPost } from '@domain/news/socialFeed'
import { withoutExpiredPictures } from '../../functions/api/facebook-posts'

const flags = vi.hoisted(() => ({ newsTidy: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy({ ...real.DECLARED_SWITCHES, homeV2: false, navyFamily: false }, {
      get: (target, name) => (name === 'newsTidy' ? flags.newsTidy : name === 'instagram' || name === 'feedStaleNote' ? false : Reflect.get(target, name)),
    }),
  }
})
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
const { SocialFeed } = await import('@/components/SocialFeed')

const post = (over: Partial<SocialPost>): SocialPost => ({
  key: 'facebook:x', source: 'facebook', text: 'Club night moves to Thursday this week.', createdAt: '2026-12-12T18:00:00+0000',
  permalinkUrl: 'https://example.org/fb/x', images: [], video: false, linkTitle: null, linkUrl: null, ...over,
})

describe('posts with too few words to be a card', () => {
  const twelve = 'one two three four five six seven eight nine ten eleven twelve'
  it('counts the words of the post\'s own text, leaving out a bare web address', () => {
    expect(wordCount(post({ text: twelve }))).toBe(12)
    expect(wordCount(post({ text: `${twelve} facebook.com` }))).toBe(12)
    expect(wordCount(post({ text: '' }))).toBe(0)
  })
  it('is thin below 12 words and a card from 12', () => {
    expect(isThin(post({ text: 'one two three four five six seven eight nine ten eleven' }))).toBe(true)
    expect(isThin(post({ text: twelve }))).toBe(false)
  })
  it('splits a feed in its own order', () => {
    const a = post({ key: 'facebook:a', text: twelve })
    const b = post({ key: 'facebook:b', text: 'The fellas' })
    const c = post({ key: 'facebook:c', text: `${twelve} more` })
    const { cards, thin } = splitThin([a, b, c])
    expect(cards.map((p) => p.key)).toEqual(['facebook:a', 'facebook:c'])
    expect(thin.map((p) => p.key)).toEqual(['facebook:b'])
  })
  it('says how many there are and where, in one plain line', () => {
    const photo = post({ images: ['https://example.org/1.jpg'] })
    const words = post({ text: 'Short one' })
    expect(thinLine([])).toBe('')
    expect(thinLine([photo, photo])).toBe('2 photo posts are on Facebook.')
    expect(thinLine([photo])).toBe('1 photo post is on Facebook.')
    expect(thinLine([photo, words])).toBe('2 short posts are on Facebook.')
    expect(thinLine([photo, post({ source: 'instagram', images: ['https://example.org/2.jpg'] })])).toBe('2 photo posts are on Facebook and Instagram.')
  })
})

describe('the switch', () => {
  it('is declared on, so the tidier feed is the one the site shows', () => {
    expect(DECLARED_SWITCHES.newsTidy).toBe(true)
  })
})

describe('which posts show', () => {
  it('recognizes a bare web address, alone or with its path', () => {
    for (const w of ['facebook.com', 'www.facebook.com', 'https://example.org/x', 'example.org/page.']) expect(isBareDomain(w)).toBe(true)
    for (const w of ['Thursday', 'hello.', 'Mr.', 'round-5']) expect(isBareDomain(w)).toBe(false)
  })
  it('keeps a post with words of its own and leaves out one that is only a link, only a domain, or has no words', () => {
    expect(hasRealText(post({ text: 'Results from the Bayou Open are posted.' }))).toBe(true)
    expect(hasRealText(post({ text: 'facebook.com' }))).toBe(false)
    expect(hasRealText(post({ text: 'www.example.org/results' }))).toBe(false)
    expect(hasRealText(post({ text: '' }))).toBe(false)
    expect(hasRealText(post({ text: '!!! ???' }))).toBe(false)
    expect(hasRealText(post({ text: 'Wow' }))).toBe(false)
    expect(ownWords('Watch this facebook.com now')).toBe('Watch this now')
  })
  it('puts posts LCA wrote itself first, then posts that share a link, each newest first', () => {
    const own = post({ key: 'facebook:own-old', createdAt: '2026-12-01T10:00:00+0000' })
    const ownNew = post({ key: 'facebook:own-new', createdAt: '2026-12-10T10:00:00+0000' })
    const shared = post({ key: 'facebook:shared', createdAt: '2026-12-11T10:00:00+0000', linkTitle: 'Round five, live', linkUrl: 'https://example.org/v' })
    const bare = post({ key: 'facebook:bare', text: 'facebook.com', createdAt: '2026-12-12T10:00:00+0000' })
    expect(tidyFeed([bare, own, shared, ownNew]).map((p) => p.key)).toEqual(['facebook:own-new', 'facebook:own-old', 'facebook:shared'])
  })
})

describe('the title', () => {
  it('is the first sentence, with runs of ! taken off both ends', () => {
    expect(cardTitle('The fellas!!!!').title).toBe('The fellas')
    expect(cardTitle('!!!! Big news this week!!!! Come see the new boards.').title).toBe('Big news this week')
    expect(cardTitle('Club night moves to Thursday. Bring a set and a clock.')).toEqual({ title: 'Club night moves to Thursday', rest: 'Bring a set and a clock.' })
    expect(cardTitle('Who is coming Saturday??').title).toBe('Who is coming Saturday?')
  })
  it('never repeats the title in the words after it, and cuts a long first sentence at a whole word', () => {
    const long = 'The fall scholastic championship drew more than two hundred players from across the state this weekend with sections for every grade. Thank you all.'
    const { title, rest } = cardTitle(long)
    expect(title.endsWith('…')).toBe(true)
    expect(title.length).toBeLessThanOrEqual(92)
    expect(`${title.slice(0, -1)} ${rest}`.replace(/\s+/g, ' ')).toContain('Thank you all.')
    expect(cardTitle('Just one line').rest).toBe('')
  })
  it('sets shouting in sentence case and keeps the names that are capitals', () => {
    expect(unshout('CLUB NIGHT MOVES TO THURSDAY')).toBe('Club night moves to thursday')
    expect(unshout('LCA CLUB NIGHT MOVES TO THURSDAY')).toBe('LCA club night moves to thursday')
    expect(unshout('Club night is on Thursday')).toBe('Club night is on Thursday')
    expect(cardTitle('GREAT DAY AT THE LCA OPEN!!!!').title).toBe('Great day at the LCA open')
  })
})

describe('the plain date', () => {
  const now = Date.parse('2026-12-15T12:00:00Z')
  it('carries the weekday and leaves the year out for this year and the next', () => {
    expect(plainDay('2026-12-12T18:00:00+0000', now)).toBe('Saturday, December 12')
    expect(plainDay('2027-03-06T18:00:00+0000', now)).toBe('Saturday, March 6')
    expect(plainDay('2024-03-02T18:00:00+0000', now)).toBe('Saturday, March 2, 2024')
    expect(plainDay('not a date', now)).toBe('')
  })
})

describe('pictures that have expired', () => {
  const nowMs = Date.parse('2026-12-15T12:00:00Z')
  const at = (s: string) => Math.floor(Date.parse(s) / 1000).toString(16)
  const past = `https://scontent.xx.fbcdn.net/v/t39/a.jpg?oh=00_x&oe=${at('2026-12-01T00:00:00Z')}`
  const future = `https://scontent.xx.fbcdn.net/v/t39/b.jpg?oh=00_x&oe=${at('2027-01-20T00:00:00Z')}`
  it('reads the time an address stops working, and says nothing about one that carries none', () => {
    expect(pictureExpiresAt(past)).toBe(Math.floor(Date.parse('2026-12-01T00:00:00Z') / 1000) * 1000)
    expect(pictureExpired(past, nowMs)).toBe(true)
    expect(pictureExpired(future, nowMs)).toBe(false)
    expect(pictureExpired('https://example.org/photo.jpg?oe=1', nowMs)).toBe(false)
    expect(pictureExpired('https://scontent.xx.fbcdn.net/v/t39/c.jpg', nowMs)).toBe(false)
  })
  it('takes an expired picture out of a post before the page can ask for it, and marks that it was there', () => {
    // A post is read against the clock, so the clock is held where the other cases stand: before the second picture's last day.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(nowMs)
    const gone = fromFacebook({ id: '1', message: 'Photos from club night', createdAt: '2026-11-20T18:00:00+0000', permalinkUrl: 'https://example.org/fb/1', imageUrl: past })
    expect(gone.images).toEqual([])
    expect(gone.pictureGone).toBe(true)
    const kept = fromFacebook({ id: '2', message: 'Photos', createdAt: '2026-11-20T18:00:00+0000', permalinkUrl: 'https://example.org/fb/2', imageUrl: future })
    expect(kept.images).toEqual([future])
    expect(kept.pictureGone).toBeUndefined()
    vi.useRealTimers()
  })
  it('is taken out of a saved copy of the feed on the server as well', () => {
    const saved = { id: '1', message: 'Photos', createdAt: '2026-11-20T18:00:00+0000', permalinkUrl: 'https://example.org/fb/1', imageUrl: past, images: [past, future, future + '2'] }
    const out = withoutExpiredPictures(saved, nowMs)
    expect(out.imageUrl).toBeNull()
    expect(out.images).toEqual([future, future + '2'])
    expect(withoutExpiredPictures({ ...saved, images: [past, future] }, nowMs).images).toBeUndefined()
  })
})

const FEED = [
  { id: 'a', message: 'THE FELLAS!!!! Club night was a blast. Thanks to all who came.', createdAt: '2026-12-12T18:00:00+0000', permalinkUrl: 'https://example.org/fb/a', imageUrl: null },
  { id: 'b', message: 'facebook.com', createdAt: '2026-12-13T18:00:00+0000', permalinkUrl: 'https://example.org/fb/b', imageUrl: null },
  { id: 'c', message: 'Photos from the library, where players of every age took part in the monthly rapid event on Saturday', createdAt: '2026-12-11T18:00:00+0000', permalinkUrl: 'https://example.org/fb/c', imageUrl: 'https://scontent.xx.fbcdn.net/v/c.jpg?oe=60000000' },
  { id: 'd', message: '', createdAt: '2026-12-14T18:00:00+0000', permalinkUrl: 'https://example.org/fb/d', imageUrl: 'https://example.org/d.jpg' },
  { id: 'e', message: 'Watch round five of the state championship live, with commentary from the board and a replay afterward', createdAt: '2026-12-14T19:00:00+0000', permalinkUrl: 'https://example.org/fb/e', imageUrl: null, linkTitle: 'Round five, live', linkUrl: 'https://example.org/v' },
]

beforeEach(() => {
  flags.newsTidy = true
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ posts: FEED }), { status: 200, headers: { 'Content-Type': 'application/json' } })))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const cardFor = (href: string) => document.querySelector(`a[href="${href}"]`) as HTMLAnchorElement | null

describe('the feed on the page, with newsTidy on', () => {
  it('hides the bare domain, the post with no words and keeps the rest, LCA\'s own first', async () => {
    render(<SocialFeed variant="full" limit={9} />)
    await waitFor(() => expect(cardFor('https://example.org/fb/a')).not.toBeNull())
    expect(cardFor('https://example.org/fb/b')).toBeNull()
    expect(cardFor('https://example.org/fb/d')).toBeNull()
    expect([...document.querySelectorAll<HTMLAnchorElement>('a[data-layout]')].map((a) => a.getAttribute('href'))).toEqual([
      'https://example.org/fb/a', 'https://example.org/fb/c', 'https://example.org/fb/e',
    ])
  })
  it('lets each card be as tall as its own words, and says nothing under the cards when no post was left out for being short', async () => {
    render(<SocialFeed variant="full" limit={9} />)
    await waitFor(() => expect(cardFor('https://example.org/fb/a')).not.toBeNull())
    expect(cardFor('https://example.org/fb/a')!.parentElement!.className).toContain('items-start')
    expect(document.querySelector('[data-slot="thin-posts"]')).toBeNull()
  })
  it('shows each card\'s own first sentence as its title, softened', async () => {
    render(<SocialFeed variant="full" limit={9} />)
    await waitFor(() => expect(cardFor('https://example.org/fb/a')).not.toBeNull())
    const a = cardFor('https://example.org/fb/a')!
    expect(a.querySelector('[data-slot="card-title"]')!.textContent).toBe('The fellas')
    expect(a.textContent).toContain('Club night was a blast.')
    expect(a.textContent).not.toContain('!!!!')
  })
  it('replaces the "Facebook · date" label with a source tag (mark and name) and a plain date', async () => {
    render(<SocialFeed variant="full" limit={9} />)
    await waitFor(() => expect(cardFor('https://example.org/fb/a')).not.toBeNull())
    const a = cardFor('https://example.org/fb/a')!
    const tag = a.querySelector('[data-slot="source-tag"]')!
    expect(tag).not.toBeNull()
    // The source's name is written out beside its mark, not only for a screen reader.
    expect(within(tag as HTMLElement).getByText('Facebook').className).not.toContain('sr-only')
    expect(tag.querySelector('svg')).not.toBeNull()
    expect(a.textContent).toContain('Saturday, December 12')
    expect(a.textContent).not.toMatch(/Facebook ·/)
  })
  it('never asks for an expired picture, and shows a neutral tile in its place', async () => {
    render(<SocialFeed variant="full" limit={9} />)
    await waitFor(() => expect(cardFor('https://example.org/fb/c')).not.toBeNull())
    const c = cardFor('https://example.org/fb/c')!
    expect(c.querySelector('img')).toBeNull()
    expect(c.querySelector('[data-slot="picture-tile"]')).not.toBeNull()
    expect(document.querySelector('img[src*="fbcdn"]')).toBeNull()
  })
})

describe('the feed with newsTidy off', () => {
  it('is as it was: the bare domain stays hidden only as a link-less post, and the "Facebook" label shows', async () => {
    flags.newsTidy = false
    render(<SocialFeed variant="full" limit={9} />)
    await waitFor(() => expect(cardFor('https://example.org/fb/a')).not.toBeNull())
    expect(cardFor('https://example.org/fb/a')!.textContent).toContain('Facebook')
    expect(cardFor('https://example.org/fb/a')!.querySelector('[data-slot="source-tag"]')).toBeNull()
    // A photo with no words, and a post that is only a web address, are no cards, with the tidier feed off as on: they are counted in the line under the cards.
    expect(cardFor('https://example.org/fb/d')).toBeNull()
    expect(document.querySelector('[data-slot="thin-posts"]')!.textContent).toBe('2 short posts are on Facebook.')
  })
})
