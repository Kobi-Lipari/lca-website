// src/pages/fixtures/HomeTopFixturePage.tsx
//
// A test page for the accessibility suite (npm run test:a11y), at
// /__fixtures/home-top, in the accessibility test build only. It draws the
// homepage's new top section (HomeTopV2) and its trust line from made-up
// events and figures, on a fixed day, so the page reads the same on every run
// and does not depend on the switches homeTopV2 and homeTrustLine, which stay
// off in the app. /__fixtures/home-top-quiet draws it with nothing listed.
// /__fixtures/home-sponsors draws it with two made-up sponsors in the panel (sponsors), /__fixtures/home-sponsors-one with
// one; their logos are a drawn placeholder, and no real sponsor is named. The address may add ?look=1 and ?photo=1, which draw the top
// with heroLook and heroPhoto, as the app ships it (test/a11y/home-site-photo.spec.ts reads it with a site photo on).
import { selectHomeHero } from '@domain/events/homeHero'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'
import { HomeTopV2 } from '@/components/home/HomeHero'
import { TrustLine } from '@/components/home/TrustLine'
import type { PublicSponsors } from '@domain/settings/sponsors'

/** Friday, Dec 11, 2026, noon in Louisiana. */
const FIXTURE_NOW = Date.parse('2026-12-11T18:00:00Z')

function made(id: string, name: string, start: string, end: string | null, over: Partial<UnifiedTournament> = {}): UnifiedTournament {
  return {
    id, name, start_date: start, end_date: end, organizer: null, city: 'New Orleans', state: 'LA', venue: 'Fixture Hall',
    rating_system: null, eligibility: null, contact: null, link: 'https://example.org/fixture', is_lca: 0, source: 'clearinghouse', sections: [], ...over,
  }
}

const EVENTS: UnifiedTournament[] = [
  made('fx-open', 'Fixture Memorial Open', '2027-01-16', '2027-01-18'),
  made('fx-blitz', 'Fixture Blitz Night', '2027-01-17', null),
  made('fx-kids', 'Fixture Scholastic', '2027-01-17', null),
  made('fx-bayou', 'Fixture Bayou Classic', '2027-01-23', null, { city: 'Lafayette' }),
  made('fx-north', 'Fixture North Open', '2027-02-06', null, { city: 'Shreveport' }),
]

/** A drawn placeholder logo, as a picture the page carries itself: wide (600 by 150) or square (200 by 200), the word LOGO beside or under a shape. */
const placeholderLogo = (fill: string, shape: 'wide' | 'square') =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    shape === 'wide'
      ? `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="150" viewBox="0 0 600 150"><rect x="10" y="15" width="120" height="120" rx="22" fill="${fill}"/><circle cx="70" cy="75" r="30" fill="#fff"/><text x="160" y="95" font-family="Arial, sans-serif" font-size="60" font-weight="700" fill="#1A2744">WIDE LOGO</text></svg>`
      : `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><rect x="30" y="10" width="140" height="110" rx="24" fill="${fill}"/><circle cx="100" cy="65" r="34" fill="#fff"/><text x="100" y="172" text-anchor="middle" font-family="Arial, sans-serif" font-size="40" font-weight="700" fill="#1A2744">LOGO</text></svg>`,
  )}`

const SPONSORS: PublicSponsors = {
  eventSeconds: 10,
  sponsorSeconds: 6,
  randomOrder: false,
  items: [
    { name: 'Sample Sponsor One', link: 'https://example.org/sponsor-one', logo: placeholderLogo('#2B5BA8', 'wide'), message: 'A sample line of up to ninety characters about the sponsor.', label: 'Official sponsor' },
    { name: 'Sample Sponsor Two', link: 'https://example.org/sponsor-two', logo: placeholderLogo('#B0452F', 'square'), message: '', label: 'Sponsor' },
  ],
}

export function HomeTopFixture({ quiet = false, sponsors = 0 }: { quiet?: boolean; sponsors?: 0 | 1 | 2 }) {
  const events = quiet ? [] : EVENTS
  const pick = selectHomeHero(events, FIXTURE_NOW)
  return (
    <div data-fixture={quiet ? 'home-top-quiet' : sponsors ? 'home-sponsors' : 'home-top'}>
      <HomeTopV2 look={new URLSearchParams(window.location.search).get('look') === '1'} photo={new URLSearchParams(window.location.search).get('photo') === '1'} sponsorRandom={() => 0} pick={pick} events={events} now={FIXTURE_NOW} sponsors={sponsors ? { ...SPONSORS, randomOrder: new URLSearchParams(window.location.search).get('order') === 'random', items: SPONSORS.items.slice(0, sponsors) } : undefined} trust={<TrustLine figures={{ champions: 88, clubs: 27 }} />} />
    </div>
  )
}
