// src/pages/fixtures/HomeBandsFixturePage.tsx
//
// A test page for the accessibility suite (npm run test:a11y), in the accessibility test build only
// (ScopeFixturePage.tsx hands it these names): the homepage's new Start here band and News section, drawn
// by their own components from made-up posts and a fixed day, so they read the same on every run and need
// neither a switch nor a data request.
//   /__fixtures/home-doors         the three door cards
//   /__fixtures/home-news          News with a lead, In brief (a long post, a post that links out) and Instagram photos
//   /__fixtures/home-news-empty    News with only posts older than 30 days: the section draws nothing
import { DoorsBandV2 } from '@/components/home/DoorsBand'
import { NewsBandV2 } from '@/components/home/NewsBand'
import type { ApiPost } from '@/areas/events/api'
import type { InstagramPost } from '@domain/contracts'

/** The day the fixtures read as today. */
const NOW = new Date('2026-12-11T18:00:00Z')

const photo = (fill: string) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="${fill}"/></svg>`)}`

function post(id: string, published: string, extra: Partial<ApiPost>): ApiPost {
  return { id, slug: `fixture-${id}`, title: `Fixture post ${id}`, summary: '', image_url: null, link_url: null, link_label: null, pinned: 0, published_at: published, ...extra }
}

const FACEBOOK = 'https://www.facebook.com/LouisianaChessAssociation'

const POSTS: ApiPost[] = [
  post('short', '2026-12-07T15:00:00Z', { title: 'Make a Move Monday' }),
  post('lead', '2026-12-05T15:00:00Z', { title: 'Club night at the fixture club', image_url: photo('#1a2744'), facebook_url: `${FACEBOOK}/posts/1` }),
  post('link', '2026-12-04T15:00:00Z', { title: 'Check out the fixture chess house', link_url: 'https://example.org/fixture-house' }),
  post('long', '2026-12-03T15:00:00Z', {
    title: 'Club leaders, the fixture calendar is taking shape',
    summary: 'If your club plans a rated event between January and June, send us the date, place and time control so we can list it here and on the site. Listing early helps players plan travel and gives scholastic families more notice before entries open.',
    facebook_url: `${FACEBOOK}/posts/2`,
  }),
]

const OLD: ApiPost[] = [
  post('old-1', '2026-10-01T15:00:00Z', { title: 'An old fixture post', image_url: photo('#c8a94a') }),
  post('old-2', '2026-09-20T15:00:00Z', { title: 'An older fixture post' }),
]

const INSTAGRAM: InstagramPost[] = ['#1a2744', '#c8a94a', '#5d6272', '#8a6d1e', '#2f3442', '#0d1322'].map((fill, i) => ({
  id: `fixture-ig-${i}`, imageUrl: photo(fill), permalinkUrl: `https://www.instagram.com/p/fixture${i}/`, caption: `Fixture photo ${i + 1}`,
})) as InstagramPost[]

export function HomeBandsFixture({ name }: { name: 'home-doors' | 'home-news' | 'home-news-empty' }) {
  return (
    <div data-fixture={name}>
      <h1 className="mx-auto max-w-[1120px] px-4 py-6 text-2xl font-bold text-ink sm:px-7">Fixture: {name}</h1>
      {name === 'home-doors' && <DoorsBandV2 />}
      {name === 'home-news' && <NewsBandV2 posts={POSTS} loading={false} now={NOW} instagram={INSTAGRAM} instagramLive />}
      {name === 'home-news-empty' && (
        <>
          <NewsBandV2 posts={OLD} loading={false} now={NOW} />
          <p data-fixture-end className="mx-auto max-w-[1120px] px-4 py-6 text-ink-muted sm:px-7">The page continues here, with no News section above.</p>
        </>
      )}
    </div>
  )
}
