// src/pages/fixtures/ResultReportsFixturePage.tsx
//
// /__fixtures/result-reports (accessibility test build only): Report your result's sheet, its card states and the
// director's queue, from made-up data, until the test servers can sign in. Calls resolve at once and send nothing.
import type { GameReportResponse, QueuedReport } from '../../../domain/contracts/resultReports'
import { ReportResultSheet } from '@/areas/live/components/ReportResultSheet'
import { ReportStatus } from '@/areas/live/components/ReportStatus'
import { ReportedResultsQueue } from '@/areas/live/components/ReportedResultsQueue'

const noop = async () => undefined

const WAITING: GameReportResponse = {
  gameId: 'g1', side: 'white', confirmed: false, result: null,
  reports: [{ result: '1-0', status: 'open', reportedAt: '2026-12-01 10:00:00', mine: true }],
}
const OPPONENT: GameReportResponse = {
  gameId: 'g2', side: 'black', confirmed: false, result: null,
  reports: [{ result: '1/2-1/2', status: 'open', reportedAt: '2026-12-01 10:00:00', mine: false }],
}
const CONFIRMED: GameReportResponse = { gameId: 'g3', side: 'white', confirmed: true, result: '1-0', reports: [] }

const QUEUE: QueuedReport[] = [
  { id: 1, gameId: 'g1', round: 2, board: 4, section: 'Open', whiteName: 'Player One', blackName: 'Player Two', reporterName: 'Player One', reporterSide: 'white', result: '1-0', reportedAt: '2026-12-01 10:00:00', disagrees: true },
  { id: 2, gameId: 'g5', round: 2, board: 7, section: 'U1200', whiteName: 'Player Five', blackName: 'Player Six', reporterName: 'Player Six', reporterSide: 'black', result: '1/2-1/2', reportedAt: '2026-12-01 10:02:00', disagrees: false },
]

export function ResultReportsFixture() {
  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-8">
      <h1 className="text-3xl font-bold text-ink">Result reports</h1>
      <ReportResultSheet side="white" opponentName="Player Two" onSend={noop} onCancel={() => undefined} />
      <section aria-labelledby="states-heading" className="space-y-4">
        <h2 id="states-heading" className="text-lg font-semibold text-ink">Card states</h2>
        <ReportStatus report={WAITING} opponentName="Player Two" />
        <ReportStatus report={OPPONENT} opponentName="Player One" onAgree={noop} onChange={() => undefined} />
        <ReportStatus report={CONFIRMED} opponentName="Player Two" />
      </section>
      <ReportedResultsQueue reports={QUEUE} onConfirm={noop} />
    </div>
  )
}
