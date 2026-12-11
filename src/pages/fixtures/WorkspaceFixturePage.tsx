// src/pages/fixtures/WorkspaceFixturePage.tsx
//
// Test pages for the accessibility suite, in the accessibility test build only
// (src/App.tsx registers them behind import.meta.env.MODE, with the scope
// fixtures): one console stage, the close-out stage and one setup step, drawn
// with fixed data, so the director's screens are read in every look until the
// test servers can sign in. /__fixtures/console, /__fixtures/console-closeout
// and /__fixtures/setup.
import { ConsoleAttentionList, ConsoleBackupPanel, ConsoleReadyPanel, EventConsole, PublishRoundControl, SetupChecklist, useEventConsole, type PublishApi, type SetupSource } from '@/areas/workspace'
import type { ApiManageRosterPlayer, ApiRatingReport, ApiTournamentGame } from '@/lib/api'
import { usePageTitle } from '@/hooks/usePageTitle'

const player = (n: number, name: string, over: Partial<ApiManageRosterPlayer> = {}): ApiManageRosterPlayer => ({
  registration_id: `fx-r-${n}`, member_id: `fx-m-${n}`, section: n % 2 ? 'Open' : 'Under 1200', payment_status: 'paid',
  bye_rounds: [], withdrawn_at: null, checked_in_at: null, full_name: name, uscf_id: `3000000${n}`, uscf_rating: 1000 + n * 90,
  ...over,
})

const ROSTER: ApiManageRosterPlayer[] = [
  player(1, 'Avery Fixture', { checked_in_at: '2026-10-24T14:02:00Z' }),
  player(2, 'Blake Sample', { checked_in_at: '2026-10-24T14:05:00Z' }),
  player(3, 'Casey Example'),
  player(4, 'Devon Placeholder', { uscf_id: null }),
  player(5, 'Emery Fictional', { bye_rounds: [1] }),
  player(6, 'Finley Testcase', { withdrawn_at: '2026-10-20T12:00:00Z' }),
]

const game = (n: number, over: Partial<ApiTournamentGame> = {}): ApiTournamentGame => ({
  id: `fx-g-${n}`, tournament_id: 'fx-console', round: 1, board: n, section: 'Open',
  white_member_id: `fx-m-${n * 2 - 1}`, black_member_id: `fx-m-${n * 2}`, result: 'pending', ...over,
} as ApiTournamentGame)

const GAMES = [game(1, { result: '1-0' }), game(2), game(3, { result: '1/2-1/2' })]

const INFO = { id: 'fx-console', name: 'Fixture Fall Open', date: '2026-10-24', timeControl: 'G/60+5', rounds: 3, status: 'active', isRated: true }

const REPORT = {
  tournament: { name: 'Fixture Fall Open', startDate: '2026-10-24', endDate: '2026-10-25', location: 'Baton Rouge', rounds: 3 },
  upload: undefined,
  sections: [{
    name: 'Open', timeControl: null, gradeMin: null, gradeMax: null,
    players: [
      { pairingNum: 1, name: 'Avery Fixture', uscfId: '30000001', state: 'LA', preRating: 1090, score: 2.5, rounds: [{ round: 1, code: 'W', opponentPairingNum: 2, color: 'W' }] },
    ],
  }],
  validationErrors: [],
} as unknown as ApiRatingReport

const SETUP: SetupSource = {
  name: 'Fixture Fall Open', date: '2026-10-24', endDate: '2026-10-25', location: 'Baton Rouge', venue: 'Fixture Convention Center',
  timeControl: 'G/60+5', rounds: 3, roundSchedule: [{ round: 1, date: '2026-10-24', time: '10:00' }],
  sections: [{ name: 'Open', entryFee: 40 }, { name: 'Under 1200', entryFee: 30 }], entryFee: 40, directors: 1, published: false,
}

const noop = () => {}

function Console({ stage }: { stage: 'checkin' | 'closeout' }) {
  return (
    <EventConsole
      info={INFO} sections={['Open', 'Under 1200']} roster={ROSTER} games={stage === 'closeout' ? GAMES : []}
      report={stage === 'closeout' ? REPORT : null} reportLoading={false} canEdit busy={false} saving={null} savedGameId={null}
      sync={{ waiting: 0, syncedAt: '2026-10-24T14:30:00Z' }} initialStage={stage}
      onCheckIn={noop} onCheckInMany={noop} onResult={noop} onSwap={noop} onPair={noop} onLoadReport={noop} onDownloadCsv={noop} onFinish={noop}
    />
  )
}

/** Fixed answers for the publish control: nothing is called, and the state lives in this page. */
function fixtureApi(): PublishApi {
  let published = false
  const answer = () => ({ round: 2, changed: true, resultsEntered: 0, liveState: 'live', currentRound: 2, sections: [{ id: 'fx-open', name: 'Open', published }, { id: 'fx-u12', name: 'Under 1200', published }] })
  return {
    get: async () => answer(),
    publish: async () => { published = true; return answer() },
    unpublish: async () => { published = false; return answer() },
  }
}
const PUBLISH_API = fixtureApi()

function PublishFixture() {
  return (
    <section aria-labelledby="round-h" className="space-y-3 rounded-xl border bg-card p-4">
      <h1 className="text-2xl font-bold text-ink">Fixture Fall Open</h1>
      <h2 id="round-h" className="text-lg font-bold text-ink">Round 2</h2>
      <PublishRoundControl tournamentId="fx-console" round={2} canEdit api={PUBLISH_API} />
      <p className="text-sm text-ink-muted">The line under the control, which must not move.</p>
    </section>
  )
}

/** The real hook with the outbox on, reading and saving through /api, which the browser spec answers. */
function LiveConsole() {
  const c = useEventConsole('fx-offline', { outbox: true, userId: 'public', userName: 'Dana Fixture', workerRoutes: ['/__fixtures/console-offline', '/__fixtures/print/fx-offline'] })
  if (c.loading) return <p>Loading the event…</p>
  if (!c.data) return <p role="alert">{c.error ?? 'Event not found'}</p>
  const t = c.data.tournament
  return (
    <div className="space-y-3">
      {c.offlineCopyAt && <p role="status">Offline copy from {c.offlineCopyAt}</p>}
      {c.refreshFailedAt && <p role="status">Could not refresh, showing the last copy.</p>}
      <ConsoleAttentionList entries={c.attention} onResolve={c.resolveConflict} onRetry={c.retryRefused} onDismiss={c.dismissRefused} />
      {c.keyboard && <ConsoleReadyPanel readiness={c.readiness} running={c.preparing} onRun={() => void c.getReady()} onUpdate={c.canUpdateNow ? () => void c.updateNow() : undefined} />}
      {c.keyboard && <ConsoleBackupPanel onFile={c.downloadEventFile} onCsv={c.downloadStandings} kept={c.keptFile} onKept={() => void c.downloadKeptFile()} />}
      {c.error && <p role="alert">{c.error}</p>}
      <EventConsole
        info={{ id: t.id, name: t.name, date: t.date, timeControl: t.time_control, rounds: t.rounds, status: t.status, isRated: Boolean(t.is_rated) }}
        sections={t.sections.map((s) => s.name)} roster={c.data.roster} games={c.data.games} report={c.report} reportLoading={c.reportLoading}
        canEdit busy={c.busy} saving={c.saving} savedGameId={c.savedGameId} waitingGames={c.waitingGames} waitingNotes={c.waitingNotes} keyboard={c.keyboard} sync={c.sync} initialStage="round-1"
        onCheckIn={c.checkIn} onCheckInMany={c.checkInMany} onResult={c.setResult} onSwap={c.swap}
        onPair={c.pairNext} onLoadReport={c.loadReport} onDownloadCsv={c.downloadCsv} onFinish={c.finish}
      />
    </div>
  )
}

export function WorkspaceFixturePage({ name }: { name: 'console' | 'console-closeout' | 'console-offline' | 'setup' | 'publish-round' }) {
  usePageTitle(`Fixture: ${name}`)
  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      {name === 'publish-round' ? <PublishFixture /> : name === 'console-offline' ? <LiveConsole /> : name === 'setup' ? <SetupChecklist eventId="fx-console" source={SETUP} initialStep="sections" /> : <Console stage={name === 'console' ? 'checkin' : 'closeout'} />}
    </div>
  )
}
