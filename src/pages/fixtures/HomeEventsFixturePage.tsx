// src/pages/fixtures/HomeEventsFixturePage.tsx
//
// A test page for the accessibility suite (npm run test:a11y), in the accessibility test build only, at
// /__fixtures/home-events-:scenario: the homepage's event list and side panel drawn from made-up events, clubs
// and champions on a fixed day, so axe and the keyboard specs read the same page on every run.
//   home-events-weekend  a Thursday before a weekend with a tournament, a blitz and a scholastic event
//   home-events-free     the Friday before a weekend with no tournament, so the clubs that meet show
//   home-events-busy     a Monday with an LCA event whose entries close on Thursday
//   home-events-empty    a calendar with nothing on it
// Nothing here asks the server for anything. Every name is made up.
import type { ApiChampion } from '@/areas/events/api'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'
import { HomeEventsSection } from '@/components/home/UpcomingList'

const base = { organizer: null, venue: null, rating_system: null, eligibility: null, contact: null, link: null }

const lca = (id: string, name: string, start: string, end: string | null, extra: Partial<UnifiedTournament> = {}): UnifiedTournament => ({
  ...base, id, name, start_date: start, end_date: end, city: 'New Orleans', state: 'LA', is_lca: 1, source: 'lca', registration_status: 'open', status: 'upcoming', sections: [], ...extra,
})

const partner = (id: string, name: string, start: string, city: string): UnifiedTournament => ({
  ...base, id, name, start_date: start, end_date: null, city, state: 'LA', is_lca: 0, source: 'clearinghouse', link: `https://example.org/${id}`, sections: [],
})

const JANUARY: UnifiedTournament[] = [
  lca('fx-open', 'Fixture Memorial Open', '2027-01-16', '2027-01-18'),
  lca('fx-blitz', 'Blitz at the Fixture Memorial', '2027-01-17', null),
  lca('fx-youth', 'Fixture Memorial Scholastic', '2027-01-17', null),
  partner('fx-youth-meet', 'Fixture Youth Chess January Meet', '2027-01-23', 'Lafayette'),
  partner('fx-march', 'Fixture March Meet', '2027-03-20', 'Baton Rouge'),
]

const CLUBS = [
  { id: 'fx-slidell', name: 'Fixture Slidell Club', meeting_schedule: 'Fridays 7:00 PM' },
  { id: 'fx-br', name: 'Fixture Baton Rouge Club', meeting_schedule: 'Saturdays 10:00 AM' },
  { id: 'fx-monroe', name: 'Fixture Monroe Club', meeting_schedule: 'Mon 5:30 PM & Sat 10:00 AM' },
]

const CHAMPIONS: ApiChampion[] = [
  { id: 'fx-c1', year: 2026, title: 'Louisiana State Champion', champion: 'Pat Example', notes: null, tournament_id: null, tournament_name: null, kind: 'state', photo_url: null },
  { id: 'fx-c0', year: 2025, title: 'Louisiana State Champion', champion: 'Sam Sample', notes: null, tournament_id: null, tournament_name: null, kind: 'state', photo_url: null },
]

const SCENARIOS: Record<string, { now: string; events: UnifiedTournament[] }> = {
  weekend: { now: '2027-01-14T18:00:00Z', events: JANUARY },
  free: { now: '2026-12-11T15:00:00Z', events: JANUARY },
  busy: {
    now: '2026-12-14T18:00:00Z',
    events: [
      lca('fx-winter', 'Fixture Winter Classic', '2026-12-19', '2026-12-20', { registration_closes_at: '2026-12-17 23:59' }),
      lca('fx-dec-youth', 'Fixture December Scholastic', '2026-12-20', null),
      ...JANUARY,
    ],
  },
  empty: { now: '2026-12-11T15:00:00Z', events: [] },
}

/** The scenario names the fixture route answers to, after "home-events-". */
export const HOME_EVENTS_SCENARIOS = Object.keys(SCENARIOS)

export function HomeEventsFixture({ scenario }: { scenario: string }) {
  const s = SCENARIOS[scenario]
  if (!s) return <h1>Fixture not found</h1>
  return (
    <div data-fixture="home-events" className="bg-ground">
      <h1 className="sr-only">Home events fixture</h1>
      <HomeEventsSection events={s.events} clubs={CLUBS} champions={CHAMPIONS} loading={false} now={new Date(s.now)} />
    </div>
  )
}
