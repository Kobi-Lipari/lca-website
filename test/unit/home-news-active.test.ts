// The homepage News section's rules (src/components/home/newsActive.ts): the posts it is handed are the ones /api/posts
// still shows (each through its last day), so it keeps a published post of any age, the lead is the newest active post with a photo, In brief holds the rest, and with no
// active post there is no layout, so the section is not drawn.
import { describe, expect, it } from 'vitest'
import type { ApiPost } from '@/areas/events/api'
import { BRIEF_MAX, NEWS_ACTIVE_DAYS, activeNews, isLongPost, isNewsActive, layoutNews, postPath, sourceOf } from '@/components/home/newsActive'

const NOW = new Date('2026-12-11T18:00:00Z')

function post(id: string, published: string | null, extra: Partial<ApiPost> = {}): ApiPost {
  return { id, slug: `post-${id}`, title: `Post ${id}`, summary: '', image_url: null, link_url: null, link_label: null, pinned: 0, published_at: published, ...extra }
}

const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString()

describe('isNewsActive', () => {
  it('is the server\'s 30 days by default, read from the one place the news work keeps it', () => expect(NEWS_ACTIVE_DAYS).toBe(30))
  it('keeps a published post whatever its age, since /api/posts has already kept it through its last day', () => {
    expect(isNewsActive(post('a', daysAgo(0)), NOW)).toBe(true)
    expect(isNewsActive(post('b', daysAgo(30)), NOW)).toBe(true)
    expect(isNewsActive(post('c', daysAgo(90), { image_url: '/c.jpg' }), NOW)).toBe(true)
  })
  it('drops a post with no date, an unreadable date or a date in the future', () => {
    expect(isNewsActive(post('e', null), NOW)).toBe(false)
    expect(isNewsActive(post('f', 'not a date'), NOW)).toBe(false)
    expect(isNewsActive(post('g', daysAgo(-2)), NOW)).toBe(false)
  })
  it('reads a stored time with no zone as UTC', () => {
    expect(isNewsActive(post('h', '2026-12-10 12:00:00'), NOW)).toBe(true)
    expect(isNewsActive(post('i', '2026-10-01 12:00:00'), NOW)).toBe(true)
  })
})

describe('activeNews and layoutNews', () => {
  it('lists the posts it is given newest first, whatever order the list came in, leaving out one with no date', () => {
    const list = [post('undated', null), post('mid', daysAgo(5)), post('new', daysAgo(1))]
    expect(activeNews(list, NOW).map((p) => p.id)).toEqual(['new', 'mid'])
  })
  it('has no layout with no post, so nothing is drawn', () => {
    expect(layoutNews([], NOW)).toBeNull()
    expect(layoutNews([post('x', null)], NOW)).toBeNull()
  })
  it('leads with the newest active post that has a photo and puts the rest in brief', () => {
    const list = [post('a', daysAgo(1)), post('b', daysAgo(2), { image_url: '/b.jpg' }), post('c', daysAgo(3), { image_url: '/c.jpg' })]
    const layout = layoutNews(list, NOW)
    expect(layout?.lead?.id).toBe('b')
    expect(layout?.brief.map((p) => p.id)).toEqual(['a', 'c'])
  })
  it('has no lead when no active post has a photo, and keeps every post in brief', () => {
    const layout = layoutNews([post('a', daysAgo(1)), post('b', daysAgo(2))], NOW)
    expect(layout?.lead).toBeNull()
    expect(layout?.brief).toHaveLength(2)
  })
  it('leads with a photo post the server still shows, however old its own date, since its end date decides', () => {
    const layout = layoutNews([post('a', daysAgo(1)), post('b', daysAgo(45), { image_url: '/b.jpg' })], NOW)
    expect(layout?.lead?.id).toBe('b')
  })
  it('lists at most BRIEF_MAX posts in brief', () => {
    const list = Array.from({ length: 9 }, (_, i) => post(String(i), daysAgo(i + 1)))
    expect(layoutNews(list, NOW)?.brief).toHaveLength(BRIEF_MAX)
  })
})

describe('post words', () => {
  it('names the source: Facebook for a promoted story, LCA otherwise', () => {
    expect(sourceOf({ facebook_url: 'https://www.facebook.com/x' })).toBe('Facebook')
    expect(sourceOf({ facebook_url: null })).toBe('LCA')
    expect(sourceOf({})).toBe('LCA')
  })
  it('calls a summary over 160 characters long', () => {
    expect(isLongPost({ summary: 'a'.repeat(160) })).toBe(false)
    expect(isLongPost({ summary: 'a'.repeat(161) })).toBe(true)
  })
  it('takes the post address from the News entry', () => {
    expect(postPath({ slug: 'a b' })).toBe('/news/a%20b')
  })
})
