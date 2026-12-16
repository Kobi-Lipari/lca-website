// Made-up answers of GET /api/news for the News page's tests (WS10).
import type { NewsFeedResponse } from '../../domain/contracts'

export const ROWS = {
  pinned: { id: 'p1', slug: 'annual-meeting-online', title: 'The annual meeting moves online', summary: 'Same day, new place.', image_url: null, category: 'board', source: 'lca', published_at: '2026-10-01', href: '/news/annual-meeting-online', facebook_url: null, pinned_until: '2026-10-11' },
  lca: { id: 'l1', slug: 'club-night', title: 'Club night moves to Thursday', summary: 'Bring a board.', image_url: '/club.jpg', category: 'clubs', source: 'lca', published_at: '2026-10-01', href: '/news/club-night', facebook_url: null },
  mirrored: { id: 'f1', slug: 'fb-1', title: 'Open tonight!', summary: 'Doors at 6.', image_url: '/news-photo.jpg', category: null, source: 'facebook', published_at: '2026-09-28', href: null, facebook_url: 'https://www.facebook.com/example/posts/1' },
  promoted: { id: 'f2', slug: 'fall-open-saturday', title: 'The Fall Open is Saturday', summary: '', image_url: null, category: 'announcements', source: 'facebook', published_at: '2026-08-30', href: '/news/fall-open-saturday', facebook_url: 'https://www.facebook.com/example/posts/2' },
} as const

export function feed(over: Partial<NewsFeedResponse['latest']> = {}): NewsFeedResponse {
  return {
    news: [],
    latest: {
      pinned: ROWS.pinned as never,
      items: [ROWS.lca, ROWS.mirrored, ROWS.promoted] as never,
      categories: { results: 0, announcements: 1, clubs: 1, scholastic: 0, board: 1 },
      sources: { all: 4, facebook: 2, lca: 2 },
      years: [2026, 2025],
      next: null,
      ...over,
    },
    recent: [
      { id: 'e1', name: 'Fall Sample Open', date: '2026-09-12', end_date: '2026-09-13', location: 'Baton Rouge, LA', is_state_championship: 0, winners: [{ section: 'Open', names: ['Avery Sample'] }], winners_line: 'Open: Avery Sample' },
    ],
    clubs: [
      { id: 'c1', club_id: 'club-1', club_name: 'Sample Chess Club', club_color: '#1f4e79', title: 'Open house', news_date: '2026-10-05', excerpt: 'Come play.' },
    ],
  }
}
