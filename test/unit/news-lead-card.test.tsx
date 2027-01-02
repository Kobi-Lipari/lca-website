// @vitest-environment jsdom
//
// The News page as one lead card and a short list of older posts (newsLeadCard), on both News pages: the newNews page's Latest
// list and the older page's Facebook feed. Titles lose their emoji; where saved posts are being served, the older page says so in
// the lead card's footer. With the switch off both are as they were. Every post here is made up; nothing reaches a network.
import { act, cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LatestRow, PinnedRow } from '@domain/contracts'
import { withoutEmoji } from '@/lib/utils'

const flags = vi.hoisted(() => ({ newsLeadCard: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy({ ...real.DECLARED_SWITCHES }, {
      get: (target, name) => (name === 'newsLeadCard' ? flags.newsLeadCard : name === 'instagram' || name === 'orgNews' ? false : name === 'feedStaleNote' || name === 'newsTidy' ? true : Reflect.get(target, name)),
    }),
  }
})
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/siteSettings', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/siteSettings')>()), useSiteSwitch: () => false, useSiteAllows: () => true }))

const { LatestList } = await import('@/areas/events/components/LatestList')
const { SocialFeed } = await import('@/components/SocialFeed')

const answered = () => act(() => new Promise<void>((done) => { setTimeout(done, 0) }))

const row = (over: Partial<LatestRow>): LatestRow => ({
  id: 'r', slug: 'r', title: 'A made-up post', summary: '', image_url: null, category: null, source: 'facebook',
  published_at: '2026-12-01T18:00:00Z', href: null, facebook_url: 'https://example.org/fb/r', ...over,
})
const ROWS: LatestRow[] = [
  row({ id: 'a', title: 'Club night moves ♟️ to Thursday 👇', summary: 'Bring a board and a friend.', image_url: '/a.jpg', facebook_url: 'https://example.org/fb/a' }),
  row({ id: 'b', title: 'Results from the Fixture Open 🏆', source: 'lca', href: '/news/results', facebook_url: null }),
  row({ id: 'c', title: '🎉🎉', facebook_url: 'https://example.org/fb/c' }),
]
const list = (pinned: PinnedRow | null = null, items: LatestRow[] = ROWS) =>
  render(<MemoryRouter><LatestList pinned={pinned} items={items} next="more" loadingMore={false} onLoadMore={() => {}} empty="Nothing here." /></MemoryRouter>).container

const post = (id: string, message: string, over: Record<string, unknown> = {}) => ({ id, message, createdAt: `2026-12-0${id}T18:00:00+0000`, permalinkUrl: `https://example.org/fb/${id}`, imageUrl: null, ...over })
const FEED = [
  post('3', 'Make a move Monday ♟️! Trade one hour of screen time for one game of chess with a friend this week 👇'),
  post('2', 'Scholastic sign up is open 🎉. Entries close on Friday, so send yours in before the end of the week.'),
  post('1', 'The library room is closed on Wednesday, so club night moves to Thursday; bring a board and a friend.'),
]
const serve = (savedAt: string | null) => vi.stubGlobal('fetch', vi.fn(async (input: string) =>
  new Response(JSON.stringify(input.startsWith('/api/facebook-posts') ? { posts: FEED, ...(savedAt ? { stale: true, cachedAt: savedAt } : {}) } : { posts: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } })))

async function feed() {
  const view = render(<MemoryRouter><SocialFeed variant="full" limit={9} lead={flags.newsLeadCard} /></MemoryRouter>)
  await answered()
  return view.container
}
const lead = (c: HTMLElement) => c.querySelector<HTMLElement>('[data-slot="news-lead"]')!

beforeEach(() => { flags.newsLeadCard = true; serve(null) })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('a title without its emoji', () => {
  it.each([
    ['Club night moves ♟️ to Thursday 👇', 'Club night moves to Thursday'],
    ['🎉 Sign up is open 🎉!', 'Sign up is open!'],
    ['The family 👨‍👩‍👧‍👦 section 👍🏽', 'The family section'],
    ['Louisiana 🇺🇸 open 1️⃣', 'Louisiana open 1'],
    ['US Chess® rated, © 2026, #1 on K-12', 'US Chess® rated, © 2026, #1 on K-12'],
    ['🎉🎉', ''],
  ])('%s reads as %s', (from, to) => {
    expect(withoutEmoji(from)).toBe(to)
  })
})

describe('the newNews page\'s list with newsLeadCard on', () => {
  it('draws the newest post as one lead card and the others as a short list, titles without emoji', () => {
    const c = list()
    expect(within(lead(c)).getByRole('heading', { level: 3 }).textContent).toBe('Club night moves to Thursday ↗ (on Facebook, opens in a new tab)')
    expect(lead(c).textContent).toContain('Bring a board and a friend.')
    expect(lead(c).querySelector('img')?.getAttribute('src')).toBe('/a.jpg')
    expect(within(lead(c).querySelector('footer')!).getByRole('link', { name: 'Facebook ↗' }).getAttribute('href')).toBe('https://example.org/fb/a')
    const older = within(screen.getByRole('list', { name: 'More news' })).getAllByRole('link')
    expect(older.map((l) => [l.textContent, l.getAttribute('href')])).toEqual([
      ['Results from the Fixture Open', '/news/results'],
      // A post from Facebook names its source beside the date, as it did in the list by month.
      ['Facebook ↗', 'https://example.org/fb/c'],
      // A title of emoji alone still names what it opens.
      ['Facebook post ↗ (on Facebook, opens in a new tab)', 'https://example.org/fb/c'],
    ])
    expect(screen.getByRole('button', { name: 'Load 10 more' })).toBeTruthy()
  })

  it('leads with the newest post that has a photo, near the top, lists the others under More news, and draws a photo beside each row that has one', () => {
    const c = list(null, [
      row({ id: 'n', title: 'Proud of this club!', facebook_url: 'https://example.org/fb/n' }),
      row({ id: 'p', title: 'Fixture Open this weekend', image_url: '/p.jpg', facebook_url: 'https://example.org/fb/p' }),
      row({ id: 'q', title: 'Results are up', image_url: '/q.jpg', facebook_url: 'https://example.org/fb/q' }),
    ])
    expect(lead(c).querySelector('img')?.getAttribute('src')).toBe('/p.jpg')
    // The newer post is under the lead, so the list does not call its posts older.
    expect(screen.getByRole('heading', { level: 2, name: 'More news' })).toBeTruthy()
    const rows = within(screen.getByRole('list', { name: 'More news' })).getAllByRole('listitem')
    expect(rows.map((li) => li.querySelector('img')?.getAttribute('src') ?? null)).toEqual([null, '/q.jpg'])
    // A picture that does not load goes with its box, and the lead is then the newest post as it is.
    act(() => { lead(c).querySelector('img')!.dispatchEvent(new Event('error')) })
    act(() => { c.querySelectorAll('img').forEach((img) => img.dispatchEvent(new Event('error'))) })
    act(() => { c.querySelectorAll('img').forEach((img) => img.dispatchEvent(new Event('error'))) })
    expect(c.querySelector('img')).toBeNull()
    expect(within(lead(c)).getByRole('heading', { level: 3 }).textContent).toMatch(/^Proud of this club!/)
  })

  it.each([
    ['a photo of about the box\'s shape', 1500, 1000, true],
    ['a square logo', 800, 800, false],
    ['a tall poster', 850, 1100, false],
    ['a wide banner', 1600, 500, false],
  ])('the lead picture: %s, %i by %i, fills the box: %s', (_name, width, height, fills) => {
    const c = list()
    const img = lead(c).querySelector('img')!
    expect(img.className).toContain('object-contain')
    Object.defineProperties(img, { naturalWidth: { value: width }, naturalHeight: { value: height } })
    act(() => { img.dispatchEvent(new Event('load')) })
    expect(img.className).toContain(fills ? 'object-cover' : 'object-contain')
  })

  it('leaves a post with no words out of the list and shows its photo under it, a link to the post', () => {
    const c = list(null, [...ROWS, row({ id: 'w', title: 'Photo post', image_url: '/w.jpg', facebook_url: 'https://example.org/fb/w' }), row({ id: 'x', title: 'Post from our Facebook page' })])
    expect(c.textContent).not.toMatch(/A photo from Facebook|A post on Facebook/)
    expect(within(screen.getByRole('list', { name: 'More news' })).getAllByRole('listitem')).toHaveLength(2)
    const photos = screen.getByRole('region', { name: 'Photos from Facebook' })
    const links = within(photos).getAllByRole('link')
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['https://example.org/fb/w'])
    expect(links[0].querySelector('img')!.getAttribute('alt')).toMatch(/^Photo posted .*\(on Facebook, opens in a new tab\)$/)
  })

  it('leads with the pinned post, says how long it stays, and lists every other', () => {
    const c = list({ ...row({ id: 'p', title: 'Annual meeting 📌', source: 'lca', href: '/news/meeting', facebook_url: null }), pinned_until: null })
    expect(within(lead(c)).getByRole('heading', { level: 3 }).textContent).toBe('Annual meeting')
    expect(lead(c).textContent).toContain('Pinned')
    expect(within(screen.getByRole('list', { name: 'More news' })).getAllByRole('listitem')).toHaveLength(3)
  })

  it('keeps its own words when there is nothing to show', () => {
    const c = list(null, [])
    expect(c.textContent).toContain('Nothing here.')
    expect(lead(c)).toBeNull()
  })

  it('with the switch off is the dated list by month, emoji and all', () => {
    flags.newsLeadCard = false
    const c = list()
    expect(lead(c)).toBeNull()
    expect(screen.queryByRole('list', { name: 'More news' })).toBeNull()
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['December 2026'])
    expect(c.textContent).toContain('Club night moves ♟️ to Thursday 👇')
  })
})

describe('the older News page\'s feed with newsLeadCard on', () => {
  it('draws the first post as one lead card and the others as a short list, titles without emoji', async () => {
    const c = await feed()
    const title = within(lead(c)).getByRole('heading', { level: 3 }).textContent!
    expect(title).toMatch(/^Make a move Monday/)
    expect(title).not.toMatch(/♟/)
    expect(within(lead(c).querySelector('footer')!).getByRole('link', { name: 'Read more on Facebook' }).getAttribute('href')).toBe('https://example.org/fb/3')
    const older = within(screen.getByRole('list', { name: 'Older posts' })).getAllByRole('link')
    expect(older.map((l) => l.getAttribute('href'))).toEqual(['https://example.org/fb/2', 'https://example.org/fb/1'])
    for (const link of older) expect(link.textContent).not.toMatch(/\p{Extended_Pictographic}/u)
    // Fresh posts: nothing says they may be out of date.
    expect(c.querySelector('[data-slot="stale-feed-dot"]')).toBeNull()
  })

  it('says in the lead card\'s footer, and there alone, that saved posts may be out of date', async () => {
    serve('2026-12-05T12:00:00Z')
    const c = await feed()
    const notes = c.querySelectorAll('[data-slot="stale-feed-dot"]')
    expect(notes).toHaveLength(1)
    expect(lead(c).querySelector('footer')!.contains(notes[0])).toBe(true)
    expect(screen.getByRole('button', { name: 'Facebook posts may be out of date' })).toBeTruthy()
  })

  it('with the switch off draws the cards as before, the note under them', async () => {
    flags.newsLeadCard = false
    serve('2026-12-05T12:00:00Z')
    const c = await feed()
    expect(lead(c)).toBeNull()
    expect(screen.queryByRole('list', { name: 'Older posts' })).toBeNull()
    expect(c.querySelectorAll('[data-layout]')).toHaveLength(3)
    expect(c.querySelectorAll('[data-slot="stale-feed-dot"]')).toHaveLength(1)
  })
})
