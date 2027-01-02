// @vitest-environment jsdom
//
// Latest (WS10): the one pin with its end date in words, rows grouped by month,
// a weekday on every date, the From switch and the category chips with their
// counts and their pressed state, a mirrored post marked and linked to Facebook,
// pictures that hold their box, and Load 10 more. Made-up posts throughout.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as Features from '../../src/lib/features'
import { CategoryChips } from '../../src/areas/events/components/CategoryChips'
import { shownSummary, shownTitle } from '../../domain/news/mirrorDisplay'
import { LatestList } from '../../src/areas/events/components/LatestList'
import { SourceFilter } from '../../src/areas/events/components/SourceFilter'
import { ROWS } from './news-fixtures'

// The list by month is the page with newsLeadCard off; the lead card and its list have their own file (news-lead-card.test.tsx).
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof Features>()
  return { ...real, FEATURES: { ...real.FEATURES, newsLeadCard: false } }
})

// The clock is held, so the year a date carries (only when it is not the current year) does not depend on the day the test runs.
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-11-15T18:00:00Z')) })
afterEach(() => { vi.useRealTimers() })

afterEach(cleanup)

const list = (over: Partial<Parameters<typeof LatestList>[0]> = {}) => render(
  <MemoryRouter>
    <LatestList pinned={null} items={[ROWS.lca, ROWS.mirrored, ROWS.promoted] as never} next={null} loadingMore={false} onLoadMore={() => {}} empty="Nothing here." {...over} />
  </MemoryRouter>,
)

describe('the list', () => {
  it('groups rows by month, newest first, each with its weekday date', () => {
    list()
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['October 2026', 'September 2026', 'August 2026'])
    const dates = [...document.querySelectorAll('time')].map((t) => t.textContent)
    expect(dates).toEqual(['Thu, Oct 1', 'Mon, Sep 28', 'Sun, Aug 30'])
    expect(dates.every((d) => /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), /.test(d ?? ''))).toBe(true)
  })

  it('shows the one pin above the list with its last day in words, and the pin is not read twice', () => {
    list({ pinned: ROWS.pinned as never })
    const pinned = screen.getByRole('list', { name: 'Pinned' })
    expect(within(pinned).getByText('Pinned until Sun, Oct 11')).toBeTruthy()
    expect(within(pinned).getByRole('link', { name: 'The annual meeting moves online' }).getAttribute('href')).toBe('/news/annual-meeting-online')
  })

  it('marks a mirrored post "Facebook ↗", links its title out, and gives every mirrored and promoted row a Facebook link', () => {
    list()
    const mirrored = screen.getByRole('link', { name: /Open tonight!/ })
    expect(mirrored.getAttribute('href')).toBe('https://www.facebook.com/example/posts/1')
    expect(mirrored.getAttribute('rel')).toContain('noopener')
    const facebookLinks = screen.getAllByRole('link', { name: 'Facebook ↗' })
    expect(facebookLinks).toHaveLength(2)
    expect(facebookLinks.map((a) => a.getAttribute('href'))).toEqual(['https://www.facebook.com/example/posts/1', 'https://www.facebook.com/example/posts/2'])
    // A promoted post's title goes to its own page.
    expect(screen.getByRole('link', { name: 'The Fall Open is Saturday' }).getAttribute('href')).toBe('/news/fall-open-saturday')
    // No Facebook script or frame is drawn.
    expect(document.querySelector('iframe, script')).toBeNull()
  })

  it('holds each picture\'s box and loads lazily below the first rows', () => {
    list({ items: [ROWS.lca, ROWS.mirrored, { ...ROWS.mirrored, id: 'f3', slug: 'fb-3', published_at: '2026-09-01' }] as never })
    const images = [...document.querySelectorAll('img')]
    expect(images).toHaveLength(3)
    for (const img of images) {
      expect(img.getAttribute('width')).toBe('160')
      expect(img.getAttribute('height')).toBe('120')
      expect(img.getAttribute('alt')).toBe('')
    }
    expect(images.map((i) => i.getAttribute('loading'))).toEqual(['eager', 'eager', 'lazy'])
  })

  it('says so when the filters leave nothing, and offers Load 10 more only with a next page', () => {
    const { unmount } = list({ items: [] })
    expect(screen.getByText('Nothing here.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Load 10 more' })).toBeNull()
    unmount()
    const more = vi.fn()
    list({ next: 'abc', onLoadMore: more })
    fireEvent.click(screen.getByRole('button', { name: 'Load 10 more' }))
    expect(more).toHaveBeenCalledOnce()
  })

  it('disables Load 10 more while it loads', () => {
    list({ next: 'abc', loadingMore: true })
    expect((screen.getByRole('button', { name: 'Loading…' }) as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('the chips', () => {
  const counts = { results: 2, announcements: 0, clubs: 1, scholastic: 0, board: 3 }
  it('show a count on each category and say which is on', () => {
    const change = vi.fn()
    render(<CategoryChips value="clubs" counts={counts} total={6} onChange={change} />)
    expect(screen.getByRole('group', { name: 'Category' })).toBeTruthy()
    const on = screen.getByRole('button', { name: /^Clubs/ })
    expect(on.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: /^All/ }).getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByRole('button', { name: /^Board/ }).textContent).toContain('3')
    fireEvent.click(screen.getByRole('button', { name: /^Board/ }))
    expect(change).toHaveBeenLastCalledWith('board')
    fireEvent.click(on)
    expect(change).toHaveBeenLastCalledWith(null)
    fireEvent.click(screen.getByRole('button', { name: /^All/ }))
    expect(change).toHaveBeenLastCalledWith(null)
  })

  it('the From switch has All, Facebook and LCA, one on', () => {
    const change = vi.fn()
    render(<SourceFilter value="facebook" counts={{ all: 5, facebook: 2, lca: 3 }} onChange={change} />)
    const buttons = screen.getAllByRole('button')
    expect(buttons.map((b) => b.textContent?.replace(/\s+/g, ' ').trim())).toEqual(['All 5', 'Facebook 2', 'LCA 3'])
    expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false'])
    fireEvent.click(buttons[2])
    expect(change).toHaveBeenCalledWith('lca')
  })
})

describe('a mirrored post with nothing new to say', () => {
  it('gives a plainer headline for the placeholders and leaves off a preview that repeats the headline', () => {
    expect(shownTitle({ title: 'Photo post', source: 'facebook' })).toBe('A photo from Facebook')
    expect(shownTitle({ title: 'Post from our Facebook page', source: 'facebook' })).toBe('A post on Facebook')
    expect(shownTitle({ title: 'Photo post', source: 'lca' })).toBe('Photo post')
    expect(shownSummary('Nice club', 'Nice club')).toBe('')
    expect(shownSummary('Ready to attack?', 'Ready to attack? Bring your knights.')).toBe('Bring your knights.')
    expect(shownSummary('Club night', 'Club night is on Tuesday.')).toBe('Club night is on Tuesday.')
    expect(shownSummary('A very long first sen…', 'A very long first sentence.')).toBe('A very long first sentence.')
  })
})
