// @vitest-environment jsdom
//
// The homepage's new Start here band and News section, drawn by their own components with the switches
// homeDoorsV2 and homeNewsV2 on, and the band and section as they were with them off. Posts and people are made up.
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import type { ApiPost } from '@/areas/events/api'

const flags = vi.hoisted(() => ({ homeLighter: false, homeDoorsV2: true, homeNewsV2: true, clubKeepers: true, instagram: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (typeof key === 'string' && key in flags ? flags[key as keyof typeof flags] : Reflect.get(target, key)),
    }),
  }
})

import { DoorsBand } from '@/components/home/DoorsBand'
import { NewsBand } from '@/components/home/NewsBand'

const NOW = new Date('2026-12-11T18:00:00Z')
const ago = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString()

function auth(over: Partial<AuthContextValue> = {}): AuthContextValue {
  return { user: null, member: null, role: 'member', managedClubs: [], ...over } as unknown as AuthContextValue
}

function doors(value: AuthContextValue = auth()) {
  return render(
    <AuthContext.Provider value={value}>
      <MemoryRouter><DoorsBand /></MemoryRouter>
    </AuthContext.Provider>,
  )
}

function post(id: string, published: string | null, extra: Partial<ApiPost> = {}): ApiPost {
  return { id, slug: `s-${id}`, title: `Title ${id}`, summary: '', image_url: null, link_url: null, link_label: null, pinned: 0, published_at: published, ...extra }
}

function news(posts: ApiPost[], loading = false, instagram?: Parameters<typeof NewsBand>[0]['instagram']) {
  return render(<MemoryRouter><NewsBand posts={posts} loading={loading} now={NOW} instagram={instagram} /></MemoryRouter>)
}

beforeEach(() => { flags.homeDoorsV2 = true; flags.homeNewsV2 = true; flags.clubKeepers = true; flags.instagram = false })
afterEach(cleanup)

describe('Start here, with homeDoorsV2 on', () => {
  it('has the heading, three cards and the lines of the spec', () => {
    doors()
    expect(screen.getByRole('heading', { level: 2, name: 'Where do you want to start?' })).toBeTruthy()
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['I want to play', 'My child plays', 'I run a club or tournament'])
    for (const line of [
      'Find a game near you, from club nights to rated weekends.',
      'Chess for students and families, kindergarten through grade 12.',
      'List events, update your club and reach new players.',
    ]) expect(screen.getByText(line)).toBeTruthy()
  })

  it('has the nine links with their addresses taken from the navigation model', () => {
    doors()
    const href = (name: string, nth = 0) => screen.getAllByRole('link', { name: new RegExp(`^${name}`) })[nth].getAttribute('href')
    expect(href('Find a tournament')).toBe('/tournaments')
    expect(href('Find a club')).toBe('/clubs')
    expect(href('Join LCA')).toBe('/membership')
    expect(href('Scholastic tournaments')).toBe('/tournaments?type=scholastic')
    expect(href('Scholastic programs')).toBe('/scholastic')
    expect(href('Find a club', 1)).toBe('/clubs')
    expect(href('Run a tournament')).toBe('/run-a-tournament')
    expect(href('List or update your club')).toBe('/contact?subject=club')
    expect(href('Suggest a club')).toBe('/clubs/suggest')
    expect(screen.getAllByRole('link')).toHaveLength(9)
  })

  it('sends a signed-in club keeper straight to the club editor and everyone else to the contact form', () => {
    doors(auth({ user: { id: 'u1' } as never, role: 'club_rep', member: { club_id: 'club-9' } as never }))
    expect(screen.getByRole('link', { name: /^List or update your club/ }).getAttribute('href')).toBe('/my/club/club-9')
    cleanup()
    doors(auth({ user: { id: 'u2' } as never, role: 'member', member: { club_id: null } as never }))
    expect(screen.getByRole('link', { name: /^List or update your club/ }).getAttribute('href')).toBe('/contact?subject=club')
  })

  it('keeps a keeper on the contact form while clubKeepers is off', () => {
    flags.clubKeepers = false
    doors(auth({ role: 'club_rep', member: { club_id: 'club-9' } as never }))
    expect(screen.getByRole('link', { name: /^List or update your club/ }).getAttribute('href')).toBe('/contact?subject=club')
  })

  it('says nothing about a card or a printed item, and uses no dash in a sentence', () => {
    const { container } = doors()
    const text = container.textContent ?? ''
    expect(text).not.toMatch(/\bcards?\b|print|mail(ed)?\b/i)
    expect(text).not.toMatch(/[–—]| - /)
  })

  it('draws the band as it was with the switch off', () => {
    flags.homeDoorsV2 = false
    doors()
    expect(screen.getByText('Find a game near you.')).toBeTruthy()
  })
})

describe('News, with homeNewsV2 on', () => {
  it('draws nothing at all while it loads, and with no post (the server sends none past their last day)', () => {
    const empty = news([], false)
    expect(empty.container.innerHTML).toBe('')
    cleanup()
    expect(news([post('a', ago(1))], true).container.innerHTML).toBe('')
    cleanup()
    expect(screen.queryByRole('heading', { name: 'News' })).toBeNull()
  })

  it('draws the lead with its photo, the line under it and In brief', () => {
    const fb = 'https://www.facebook.com/LouisianaChessAssociation/posts/1'
    news([
      post('short', ago(4), { title: 'Make a Move Monday' }),
      post('lead', ago(6), { title: 'The lead photo post', image_url: '/lead.jpg', facebook_url: fb }),
    ])
    expect(screen.getByRole('heading', { level: 2, name: 'News' })).toBeTruthy()
    const lead = screen.getByRole('heading', { level: 3, name: 'The lead photo post' })
    expect(lead.closest('article')?.querySelector('img')?.getAttribute('src')).toBe('/lead.jpg')
    expect(within(lead.closest('article') as HTMLElement).getByText(/^Facebook · /)).toBeTruthy()
    const view = screen.getByRole('link', { name: /^View on Facebook →/ })
    expect(view.getAttribute('href')).toBe(fb)
    expect(view.getAttribute('target')).toBe('_blank')
    expect(screen.getByText(/^Photo post/)).toBeTruthy()
    expect(screen.getByRole('heading', { level: 3, name: 'In brief' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Make a Move Monday' }).getAttribute('href')).toBe('/news/s-short')
  })

  it('cuts a long post to three lines with a way to read the rest on Facebook', () => {
    const fb = 'https://www.facebook.com/LouisianaChessAssociation/posts/2'
    news([post('long', ago(3), { title: 'Club leaders, the calendar', summary: 'x'.repeat(200), facebook_url: fb })])
    const rest = screen.getByRole('link', { name: /^Read the rest on Facebook →/ })
    expect(rest.getAttribute('href')).toBe(fb)
    expect(screen.getByText('x'.repeat(200)).className).toContain('line-clamp-3')
  })

  it('marks a post that links out with ↗ and sends the reader to the link in a new tab', () => {
    news([post('link', ago(2), { title: 'Check out the Chess House', link_url: 'https://example.org/house' })])
    const link = screen.getByRole('link', { name: /Check out the Chess House/ })
    expect(link.getAttribute('href')).toBe('https://example.org/house')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.textContent).toContain('↗')
  })

  it('has the Follow links, Facebook always and Instagram only with its switch on, and no Instagram photos while it is off', () => {
    const photos = [{ id: 'p1', imageUrl: '/i.jpg', permalinkUrl: 'https://www.instagram.com/p/1/' }] as never
    news([post('a', ago(1))], false, photos)
    expect(screen.getByRole('link', { name: /^Facebook/ }).getAttribute('href')).toBe('https://www.facebook.com/LouisianaChessAssociation')
    expect(screen.queryByRole('link', { name: /^Instagram/ })).toBeNull()
    expect(screen.queryByText('From Instagram')).toBeNull()
  })

  it('draws the Instagram row and link while the instagram switch is on', () => {
    flags.instagram = true
    const photos = [1, 2, 3, 4, 5, 6, 7].map((n) => ({ id: `p${n}`, imageUrl: `/i${n}.jpg`, permalinkUrl: `https://www.instagram.com/p/${n}/`, caption: `Photo ${n}` })) as never
    news([post('a', ago(1))], false, photos)
    expect(screen.getByRole('link', { name: /^Instagram/ }).getAttribute('href')).toBe('https://www.instagram.com/chesslouisiana/')
    expect(screen.getByText('From Instagram')).toBeTruthy()
    expect(screen.getByRole('link', { name: /^Follow on Instagram →/ })).toBeTruthy()
    expect(document.querySelectorAll('ul img')).toHaveLength(6)
  })

  it('uses no dash in a sentence', () => {
    const { container } = news([post('a', ago(1), { image_url: '/a.jpg' }), post('b', ago(2), { summary: 'y'.repeat(200), facebook_url: 'https://www.facebook.com/x' })])
    expect(container.textContent).not.toMatch(/[–—]| - /)
  })

  it('draws the band as it was with the switch off', () => {
    flags.homeNewsV2 = false
    news([], false)
    // With no post showing the old band is the social feed itself (the news work): its heading and the All news link, no empty box.
    expect(screen.getByRole('heading', { name: 'News' })).toBeTruthy()
    expect(screen.getByRole('link', { name: /All news/ })).toBeTruthy()
    expect(screen.queryByText(/No news yet/)).toBeNull()
  })
})
