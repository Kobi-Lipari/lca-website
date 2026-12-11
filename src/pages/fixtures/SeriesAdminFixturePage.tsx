// src/pages/fixtures/SeriesAdminFixturePage.tsx
//
// A test page for the accessibility suite (npm run test:a11y), in the accessibility test build only: ScopeFixturePage
// draws it at /__fixtures/series-admin. The admin's Grand Prix series form from made-up data, with a save that answers
// at once and asks the server for nothing, so axe can read it in every look until the test servers can sign in.
import { SeriesListEditor } from '@/areas/series/SeriesListPanel'
import type { SeriesEntry } from '@domain/series/list'

const SERIES: SeriesEntry[] = [
  { id: 1, name: 'Fixture Grand Prix', season: '2026-27', scoring: { placePoints: [10, 8, 6, 5], participation: 1, bestOf: 3, tieRule: 'share' }, events: ['fx-t-done'] },
]

const EVENTS = [
  { id: 'fx-t-open', name: 'Fixture Open Championship', date: '2026-12-05' },
  { id: 'fx-t-done', name: 'Fixture Summer Championship', date: '2026-06-20' },
  { id: 'fx-t-quads', name: 'Fixture Quads', date: '2026-03-14' },
]

export function SeriesAdminFixture() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
      <h1 className="mb-6 text-3xl font-bold text-ink">Admin panel</h1>
      <SeriesListEditor initial={SERIES} tournaments={EVENTS} onSave={async (list) => list.map((s, i) => ({ ...s, id: s.id || i + 1 }))} />
    </div>
  )
}
