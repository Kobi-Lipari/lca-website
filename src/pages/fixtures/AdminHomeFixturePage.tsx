// src/pages/fixtures/AdminHomeFixturePage.tsx
//
// A test page for the accessibility suite (npm run test:a11y), in the accessibility test build only: ScopeFixturePage
// (src/pages/fixtures/ScopeFixturePage.tsx), which src/App.tsx registers behind import.meta.env.MODE, draws it for
// two names, so the site's routes and its lazy pages are as they were. /__fixtures/admin-home draws
// the admin home (WS08) with its grouped sidebar from made-up data, and /__fixtures/admin-queue the whole Needs
// attention table with the whole automations list, so axe can read them in every look until the test servers can
// sign in. /__fixtures/admin-health draws Site health (controlRoom) on its Summary tab, and admin-health-health,
// admin-health-controls and admin-health-wellness on each other tab. Nothing here asks the server for anything. Every name, ticket and job is made up.
import { homeGroups } from '@/areas/admin/adminGroups'
import { AdminHome } from '@/areas/admin/components/AdminHome'
import { AdminSidebar } from '@/areas/admin/components/AdminSidebar'
import { AdminGuide } from '@/areas/admin/components/AdminGuide'
import { AutomationHealth } from '@/areas/admin/components/AutomationHealth'
import { SiteHealth } from '@/areas/admin/components/SiteHealth'
import { AdminHelpContext } from '@/areas/admin/components/adminHelpContext'
import { QueueRecipients } from '@/areas/admin/components/QueueRecipients'
import { PageHelp } from '@/areas/admin/components/PageHelp'
import { NeedsAttentionQueue } from '@/areas/admin/components/NeedsAttentionQueue'
import type { ApiAuditEntry } from '@/areas/admin/api'
import type { QueueRecipientsChange, QueueRecipientsResponse } from '@/areas/admin/queueRecipientsApi'
import type { AutomationsResponse, ControlRoomResponse, QueueResponse } from '@domain/contracts'

/** A stored time this many days before now. */
function daysAgo(days: number, hour = 10): string {
  const d = new Date(Date.now() - days * 86_400_000)
  d.setUTCHours(hour, 0, 0, 0)
  return d.toISOString().slice(0, 19).replace('T', ' ')
}

const QUEUE: QueueResponse = {
  total: 6,
  counts: { automation_failure: 1, email_failure: 1, approval: 0, support: 2, board_ticket: 0, club_report: 1, rep_request: 0, listing_report: 1, event_report: 0, payout_request: 0, payment_review: 0 },
  items: [
    { kind: 'club_report', id: '1', source: 'Club report', title: 'Fixture Capital Chess Club', detail: 'The meeting night changed', since: daysAgo(16), href: '/admin/clubs' },
    { kind: 'support', id: 's1', source: 'Support ticket', title: 'Question about a fixture entry', detail: null, since: daysAgo(9), href: '/admin/support' },
    { kind: 'listing_report', id: 's2', source: 'Listing problem', title: 'Wrong date on a partner listing', detail: null, since: daysAgo(4), href: '/admin/support' },
    { kind: 'email_failure', id: 'c1', source: 'Failed email', title: 'Fixture newsletter', detail: '2 of 41 messages did not send', since: daysAgo(2), href: '/admin/email' },
    { kind: 'support', id: 's3', source: 'Support ticket', title: 'Fixture login question', detail: null, since: daysAgo(1), href: '/admin/support' },
    { kind: 'automation_failure', id: 'daily:emails', source: 'Automation', title: 'Daily emails', detail: '41 sent, 2 failed', since: daysAgo(0), href: '/admin/site' },
  ],
}

const AUTOMATIONS: AutomationsResponse = {
  needLook: 2,
  jobs: [
    { job: 'daily:emails', label: 'Daily emails', runId: 3, lastRunAt: daysAgo(0, 6), outcome: 'partial', sentCount: 41, failedCount: 2, detail: null, seen: false, needsLook: true },
    { job: 'club_monthly_check', label: 'Monthly club check emails', runId: 2, lastRunAt: daysAgo(40, 6), outcome: 'missed', sentCount: null, failedCount: null, detail: null, seen: false, needsLook: true },
    { job: 'clearinghouse_sync', label: 'Gulf South event sync', runId: 1, lastRunAt: daysAgo(0, 5), outcome: 'ok', sentCount: null, failedCount: null, detail: null, seen: false, needsLook: false },
  ],
}

const AUDIT: ApiAuditEntry[] = [
  { id: 'a1', actor_id: 'x', actor_email: null, action: 'automation_seen', target_member_id: null, target_label: 'clearinghouse_sync', detail: null, created_at: daysAgo(1, 14) },
  { id: 'a2', actor_id: 'x', actor_email: null, action: 'role_change', target_member_id: null, target_label: 'Fixture Member', detail: null, created_at: daysAgo(2, 14) },
]

/** Site health (controlRoom) from made-up data: two checks that need a look, one pause on, and numbers worth a look. */
const check = (id: ControlRoomResponse['health']['checks'][number]['id'], group: 'core' | 'connection', label: string, state: 'ok' | 'warn' | 'bad' | 'unknown', summary: string, since: string | null = null, fix: string[] = []) => ({ id, group, label, state, summary, since, fix })
const HEALTH: ControlRoomResponse = {
  checkedAt: daysAgo(0, 12),
  health: {
    overall: 'bad',
    needLook: 2,
    checks: [
      check('database', 'core', 'Database', 'ok', 'The database answered.'),
      check('jobs', 'core', 'Scheduled jobs', 'warn', '1 job needs a look: Monthly club check emails.', daysAgo(40, 6), ['Open Scheduled jobs and read the last run of each job named here.', 'A missed run clears when the job next runs.']),
      check('facebook', 'connection', 'Facebook', 'bad', 'Posts last read from Facebook 4 days ago. The site is showing the saved posts.', daysAgo(4, 6), ['Open the News page and see whether new Facebook posts show.', 'If they do not, the webmaster renews the saved sign-in in the host settings.']),
      check('instagram', 'connection', 'Instagram', 'unknown', 'Instagram posts are turned off in Site settings.'),
      check('email', 'connection', 'Email sending', 'ok', '412 sent in group email this week, 1 failed, 3 addresses bounced.'),
      check('mail_archive', 'connection', 'Mail archive', 'ok', 'Last letter filed 3 hours ago.'),
      check('payments', 'connection', 'Payments', 'ok', 'Last notice from the payment company 2 hours ago.'),
      check('sign_in', 'connection', 'Sign-in', 'unknown', 'Sign-in is run by a separate service and is not checked from this page yet.'),
      check('us_chess', 'connection', 'US Chess lookups', 'ok', 'Last US Chess lookup 2 days ago.'),
    ],
    limits: [
      { id: 'database_bytes', label: 'Database', unit: 'bytes', used: 222_298_112, limit: null },
      { id: 'mail_archive_bytes', label: 'Mail archive', unit: 'bytes', used: 48_000_000, limit: null },
      { id: 'emails_today', label: 'Emails sent today', unit: 'count', used: 41, limit: null },
    ],
  },
  wellness: {
    memberships: { active: 318, paid30: 14, lapsed30: 6, lapsing30: 9, weeks: [2, 1, 3, 2, 4, 3, 2, 5, 3, 4, 6, 4].map((paid, i) => ({ start: new Date(Date.now() - (83 - i * 7) * 86_400_000).toISOString().slice(0, 10), paid, lapsed: [1, 0, 2, 1, 1, 0, 2, 1, 3, 1, 1, 2][i] })) },
    events: [
      { id: 'fx-1', name: 'Fixture New Year Open', date: '2099-01-09', entries: 46, paid: 40, capacity: 80 },
      { id: 'fx-2', name: 'Fixture Winter Quads', date: '2099-02-07', entries: 8, paid: 8, capacity: null },
    ],
    stuckPayments: { count: 2, oldestSince: daysAgo(1, 9) },
    messages: { open: 5, waitingLong: 3, oldestSince: daysAgo(9) },
    stale: { clubs: 4, events: 2 },
  },
  controls: {
    scheduled: [{ name: 'tournamentResults', label: 'Results button on Tournaments', to: 'On', at: '2099-01-04 14:00:00', when: 'Sunday, January 4, 2099 at 8:00 AM' }],
    schedulable: [
      { name: 'tournamentResults', label: 'Results button on Tournaments', values: [{ value: 'on', words: 'On' }, { value: 'off', words: 'Off' }] },
      { name: 'paymentsPaused', label: 'Pause online payments', values: [{ value: 'on', words: 'On' }, { value: 'off', words: 'Off' }] },
    ],
    jobs: [{ job: 'daily:membership_expiry', label: 'Membership expiry sweep', what: 'Marks as expired every membership whose last day has passed. Running it again changes nothing.' }],
    holders: [
      { id: 'fx-a1', name: 'Fixture Webmaster', role: 'Admin', canChange: true, secondStep: true },
      { id: 'fx-a2', name: 'Fixture Secretary', role: 'Admin', canChange: true, secondStep: false },
      { id: 'fx-a3', name: 'Fixture Watcher', role: 'Observer (looks only)', canChange: false, secondStep: null },
    ],
    pauses: [
      { name: 'emailPaused', label: 'Pause all newsletter and group email', help: 'While paused, no newsletter or group email goes out, including sends already under way and letters scheduled for later.', visitorWords: null, ownWords: false, paused: true, changedAt: daysAgo(1, 22) },
      { name: 'paymentsPaused', label: 'Pause online payments', help: 'While paused, no new card checkout can be started for a membership, an entry or a donation.', visitorWords: 'Online payment is paused for a short while. Nothing has been charged. Please try again later.', ownWords: false, paused: false, changedAt: null },
    ],
  },
}

const noop = async () => undefined

/** The morning email's recipients as the fixture holds them: made up, and kept in the page, not saved. */
const OPTIONS = {
  roles: [{ value: 'lca_officer', label: 'LCA Officers' }, { value: 'lca_observer', label: 'LCA Observers' }],
  seats: [{ slug: 'president', label: 'President' }, { slug: 'treasurer', label: 'Treasurer' }, { slug: 'media-manager', label: 'Media manager' }],
}
let recipients: QueueRecipientsResponse = {
  admins: 2, people: 3, roles: [OPTIONS.roles[0]], seats: [], members: [{ id: 'fx-person-1', name: 'Fixture Member' }], options: OPTIONS,
}
const loadRecipients = async () => recipients
const saveRecipients = async (change: QueueRecipientsChange): Promise<QueueRecipientsResponse> => {
  recipients = {
    ...recipients,
    roles: OPTIONS.roles.filter((r) => change.roles.includes(r.value)),
    seats: OPTIONS.seats.filter((x) => change.seats.includes(x.slug)),
    members: change.members.map((id) => ({ id, name: recipients.members.find((m) => m.id === id)?.name ?? 'Fixture Person' })),
  }
  recipients.people = recipients.admins + recipients.roles.length + recipients.seats.length + recipients.members.length
  return recipients
}

/** The screens the guide describes, for the fixture: the rows homeGroups draws below, and the two pages without a row. */
const GUIDE_AVAILABLE = new Set<string>([...homeGroups('Group email', true, true, true, true, true).flatMap((g) => g.items.map((i) => i.id)), 'newsletter', 'site-settings'])

export function AdminHomeFixture({ view }: { view: 'home' | 'queue' | 'guide' | 'jobs' | 'health' | 'health-health' | 'health-controls' | 'health-wellness' }) {
  const state = { queue: QUEUE, automations: AUTOMATIONS, error: null, reload: noop }
  const groups = homeGroups('Group email', true, true, true, true, true)
  const current = view === 'queue' ? 'needs-attention' : view === 'guide' ? 'guide' : view === 'jobs' ? 'site' : view.startsWith('health') ? 'site-health' : 'home'
  return (
    <div>
      <h1 className="mx-auto max-w-6xl px-4 pt-6 text-3xl font-bold text-ink sm:px-6">{view === 'home' ? 'Admin home' : 'Admin panel'}</h1>
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:grid lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-8 lg:py-8">
      <AdminSidebar groups={groups} current={current} needsAttention={QUEUE.total} />
      <div className="min-w-0">
        {view === 'queue' ? (
          <>
            <NeedsAttentionQueue data={QUEUE} error={null} />
            <QueueRecipients load={loadRecipients} save={saveRecipients} />
            <div className="mt-6"><AutomationHealth data={AUTOMATIONS} onChanged={() => undefined} /></div>
          </>
        ) : view === 'guide' ? (
          <AdminGuide available={GUIDE_AVAILABLE} />
        ) : view.startsWith('health') ? (
          <>
            <div className="mb-5">
              <h2 className="text-xl font-bold text-ink">Site health</h2>
              <AdminHelpContext.Provider value><PageHelp id="site-health" /></AdminHelpContext.Provider>
            </div>
            <SiteHealth data={HEALTH} automations={AUTOMATIONS} canChange siteSettings secondStep initialTab={view === 'health' ? 'summary' : (view.slice('health-'.length) as 'health' | 'controls' | 'wellness')} recipients={<QueueRecipients load={loadRecipients} save={saveRecipients} />} />
          </>
        ) : view === 'jobs' ? (
          <>
            <div className="mb-5">
              <h2 className="text-xl font-bold text-ink">Scheduled jobs</h2>
              <AdminHelpContext.Provider value><PageHelp id="site" /></AdminHelpContext.Provider>
            </div>
            <AutomationHealth data={AUTOMATIONS} onChanged={() => undefined} />
          </>
        ) : (
          <AdminHome state={state} canMark viewOnly={false} audit={AUDIT} />
        )}
      </div>
    </div>
    </div>
  )
}

// The admin's Grand Prix series form (Phase 5, gpSeries), drawn at /__fixtures/series-admin by the same page.
export { SeriesAdminFixture } from '@/pages/fixtures/SeriesAdminFixturePage'
