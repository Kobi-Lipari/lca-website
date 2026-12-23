// @vitest-environment jsdom
//
// The fixes for layout shift (the speed report's fixes 1 and 4):
//
// - PageHold is as tall as the window under the header and marked
//   data-page-hold; src/index.css leaves the footer out while one is on the
//   page; the pages that wait for their data (the clubs directory, the
//   news pages, the champions page, the heritage layout's own wait) draw their
//   wait in one
// - the hero's Glass panel keeps one least height in all four states
//   (loading, failed, empty, with an event), so the panel does not grow when
//   the calendar arrives
// - the hero picture is a picture of the 640 and 1024 pixel AVIF and WebP
//   files, sized to the window, with its width and height, eager and fetched
//   at high priority
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { selectHomeHero } from '@domain/events/homeHero'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/areas/events/api', () => ({ getChampions: () => Promise.resolve({ champions: [], upcoming: [] }) }))
vi.mock('@/areas/clubs/api', () => ({ getClubs: () => Promise.resolve([]) }))
const { HomeTopV2 } = await import('@/components/home/HomeHero')
const { PageHold, HOLD_HEIGHT } = await import('@/components/layout/PageHold')

const ROOT = join(__dirname, '../..')
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')
const NOW = Date.parse('2026-12-11T18:00:00Z')
const EVENT: UnifiedTournament = {
  id: 'open', name: 'Fixture Memorial Open', start_date: '2027-01-16', end_date: '2027-01-18', organizer: null, city: 'New Orleans', state: 'LA', venue: null,
  rating_system: null, eligibility: null, contact: null, link: 'https://example.org/x', is_lca: 0, source: 'clearinghouse', sections: [],
}

afterEach(cleanup)

describe('PageHold', () => {
  it('is the window\'s height under the header, marked, with the page\'s words inside', () => {
    expect(HOLD_HEIGHT).toBe('min-h-[calc(100vh-var(--header-h,64px))]')
    const { container } = render(<PageHold as="section" className="px-4"><p>Loading…</p></PageHold>)
    const hold = container.firstElementChild as HTMLElement
    expect(hold.tagName).toBe('SECTION')
    expect(hold.hasAttribute('data-page-hold')).toBe(true)
    expect(hold.classList.contains(HOLD_HEIGHT)).toBe(true)
    expect(hold.classList.contains('px-4')).toBe(true)
    expect(hold.textContent).toBe('Loading…')
  })

  it('has a rule in src/index.css that leaves the footer out while one is anywhere in the main, and another while the heritage box is empty', () => {
    const css = read('src/index.css')
    expect(css).toMatch(/:root\[data-look="new"\] main:has\(\[data-page-hold\]\) ~ footer \{\s*display: none;\s*\}/)
    expect(css).toMatch(/:root\[data-look="new"\] main:has\(\[data-layout="heritage"\]:empty\) ~ footer \{\s*display: none;\s*\}/)
  })

  it('is what the pages that wait for their data draw', () => {
    for (const file of ['src/areas/clubs/components/DirectoryLoading.tsx', 'src/pages/NewsFeedPage.tsx', 'src/pages/ChampionsPage.tsx', 'src/layouts/HeritageLayout.tsx', 'src/components/SocialFeed.tsx']) {
      expect(read(file), file).toContain('<PageHold')
    }
    expect(read('src/pages/NewsPage.tsx')).toContain('<SocialFeed variant="full" limit={9} hold lead={FEATURES.newsLeadCard} />')
  })
})

describe('the hero\'s Glass panel', () => {
  const panel = (calendar: 'loading' | 'error' | 'ready', events: UnifiedTournament[]) => {
    const { container } = render(
      <MemoryRouter>
        <HomeTopV2 pick={selectHomeHero(events, NOW)} events={events} now={NOW} calendar={calendar} />
      </MemoryRouter>,
    )
    const el = container.querySelector('[data-slot="glass-panel"]') as HTMLElement
    cleanup()
    return el
  }

  it('keeps one least height while it loads, when it failed, when the calendar is empty and with an event', () => {
    const states = [panel('loading', []), panel('error', []), panel('ready', []), panel('ready', [EVENT])]
    for (const el of states) expect(el.classList.contains('min-h-[23.5rem]')).toBe(true)
  })
})

describe('the hero\'s picture', () => {
  it('is a picture of the 640 and 1024 pixel AVIF and WebP files, as wide as the window, with its shape, eager and fetched first', () => {
    const { container } = render(
      <MemoryRouter>
        <HomeTopV2 pick={selectHomeHero([EVENT], NOW)} events={[EVENT]} now={NOW} calendar="ready" />
      </MemoryRouter>,
    )
    const picture = container.querySelector('picture')!
    const [avif, webp] = Array.from(picture.querySelectorAll('source'))
    expect(avif.getAttribute('type')).toBe('image/avif')
    expect(webp.getAttribute('type')).toBe('image/webp')
    for (const [source, ext] of [[avif, 'avif'], [webp, 'webp']] as const) {
      expect(source.getAttribute('sizes')).toBe('100vw')
      const files = (source.getAttribute('srcset') ?? '').split(', ')
      expect(files).toHaveLength(2)
      expect(files[0]).toMatch(new RegExp(`LCA_Slide_3-640.*\\.${ext} 640w$`))
      expect(files[1]).toMatch(new RegExp(`LCA_Slide_3-1024.*\\.${ext} 1024w$`))
    }
    const img = picture.querySelector('img')!
    expect(img.getAttribute('width')).toBe('2048')
    expect(img.getAttribute('height')).toBe('1536')
    expect(img.getAttribute('loading')).toBe('eager')
    expect(img.getAttribute('fetchpriority')).toBe('high')
    expect(img.getAttribute('alt')).toBe('')
    expect(img.className).toContain('object-cover')
  })
})
