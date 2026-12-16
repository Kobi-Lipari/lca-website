// src/pages/fixtures/SelfServeFixturePage.tsx
//
// A test page for the accessibility suite (npm run test:a11y), in the accessibility test build only, at
// /__fixtures/self-serve: the self-serve admin's two forms (an external tournament added by hand with its merged
// groups, and Invite a member) drawn from made-up data, so axe can read them in every look. Nothing here asks the
// server for anything. Every name and event is made up.
import { InviteMemberForm } from '@/areas/admin/components/InviteMemberForm'
import { ManualEventsPanel, type ManualEventsPreload } from '@/areas/admin/components/ManualEventsPanel'

const PRELOAD: ManualEventsPreload = {
  events: [{
    id: 'manual-fx-1', name: 'Bayou Spring Open', start_date: '2027-03-06', end_date: '2027-03-07', organizer: 'Made Up Chess Club',
    city: 'Lafayette', state: 'LA', venue: null, rating_system: null, eligibility: null, contact: null, link: 'https://example.org/bayou', reviewed_at: null, created_by_name: 'Pat Example',
  }],
  groups: [{
    kept: { id: 'ch-fx-1', name: 'Crescent City Open', start_date: '2027-05-01', city: 'Houma', state: 'LA', origin: 'feed' },
    merged: [{ id: 'manual-fx-2', name: 'Annual Crescent City Open', start_date: '2027-05-03', city: 'Houma', state: 'LA', origin: 'manual' }],
  }],
  possible: [[
    { id: 'manual-fx-3', name: 'Twin Open', start_date: '2027-06-01', city: 'Lafayette', state: 'LA', origin: 'manual' },
    { id: 'manual-fx-4', name: 'Twin Open', start_date: '2027-06-02', city: 'Lafayette', state: 'LA', origin: 'manual' },
  ]],
}

export function SelfServeFixture() {
  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-6">
      <h1 className="text-2xl font-bold text-ink">Self-serve admin</h1>
      <InviteMemberForm clubs={[{ id: 'fx-club', name: 'Fixture Chess Club' }]} />
      <ManualEventsPanel isAdmin preload={PRELOAD} />
    </div>
  )
}
