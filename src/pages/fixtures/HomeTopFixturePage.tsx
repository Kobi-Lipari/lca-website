// src/pages/fixtures/HomeTopFixturePage.tsx
//
// A test page for the accessibility suite (npm run test:a11y), at
// /__fixtures/home-top, in the accessibility test build only. It draws the
// homepage's new top section (HomeTopV2) and its trust line from made-up
// events and figures, on a fixed day, so the page reads the same on every run
// and does not depend on the switches homeTopV2 and homeTrustLine, which stay
// off in the app. /__fixtures/home-top-quiet draws it with nothing listed.
import { selectHomeHero } from '@domain/events/homeHero'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'
import { HomeTopV2 } from '@/components/home/HomeHero'
import { TrustLine } from '@/components/home/TrustLine'

/** Friday, Dec 11, 2026, noon in Louisiana. */
export const FIXTURE_NOW = Date.parse('2026-12-11T18:00:00Z')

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

export function HomeTopFixture({ quiet = false }: { quiet?: boolean }) {
  const events = quiet ? [] : EVENTS
  const pick = selectHomeHero(events, FIXTURE_NOW)
  return (
    <div data-fixture={quiet ? 'home-top-quiet' : 'home-top'}>
      <HomeTopV2 pick={pick} events={events} now={FIXTURE_NOW} trust={<TrustLine figures={{ champions: 88, clubs: 27 }} />} />
    </div>
  )
}
