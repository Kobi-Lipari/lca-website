// src/areas/workspace/components/CloseOutStage.tsx
//
// The close-out stage: the rating report's checks first, each with Passed in
// words or what to fix; then, once the report is loaded, the three files
// (UsChessUploadPanel), the report on screen and the CSV; then Mark as
// completed. The report is built on any event that is rated. Nothing here
// builds a file while a result is missing: the files wait for the checks.
import { CheckCircle2, Download, XCircle } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { UsChessUploadPanel } from '@/areas/events'
import type { ApiRatingReport } from '@/lib/api'
import type { RatingCheck } from '../consoleState'
import { RatingReportStep } from './RatingReportStep'

export function CloseOutStage({ tournamentId, checks, report, reportLoading, canEdit, finished, isRated, onLoadReport, onDownloadCsv, onFinish }: {
  tournamentId: string
  checks: readonly RatingCheck[]
  report: ApiRatingReport | null
  reportLoading: boolean
  canEdit: boolean
  finished: boolean
  isRated: boolean
  onLoadReport: () => void
  onDownloadCsv: () => void
  onFinish: (status: 'active' | 'completed') => void
}) {
  const resultsIn = checks.find((c) => c.key === 'results')?.passed ?? false
  return (
    <section aria-labelledby="closeout-h" className="space-y-4 rounded-xl border bg-card p-4">
      <h2 id="closeout-h" className="text-lg font-bold text-ink">Close-out</h2>
      {isRated ? (
        <>
          <p className="text-sm text-ink-muted">
            The US Chess rating report is due within 7 days of the last round. First the checks, then the files.
          </p>
          <ul className="space-y-2" aria-label="Checks before the files are built">
            {checks.map((c) => (
              <li key={c.key} className="flex items-start gap-2 text-sm">
                {c.passed
                  ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-ok-700" aria-hidden="true" />
                  : <XCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />}
                <span>
                  <span className="font-medium text-ink">{c.label}</span>
                  <span className="ml-2 text-ink-muted">{c.passed ? 'Passed' : c.fix}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" className="min-h-11" disabled={reportLoading || !resultsIn} onClick={onLoadReport}>
              {reportLoading ? 'Loading…' : report ? 'Refresh the report' : 'Build the report'}
            </Button>
            {report && (
              <Button type="button" variant="outline" className="min-h-11" onClick={onDownloadCsv}>
                <Download className="mr-1 size-4" aria-hidden="true" />Download CSV
              </Button>
            )}
          </div>
          {!resultsIn && <p className="text-sm text-ink-muted">No file is built while a result is missing. Enter it in its round first.</p>}
          {report && (
            <div className="space-y-6">
              <div className="space-y-6 [&_button]:min-h-11 [&_input]:min-h-11 [&_select]:min-h-11"><UsChessUploadPanel key={JSON.stringify(report.upload?.settings ?? null)} tournamentId={tournamentId} report={report} canEdit={canEdit} /></div>
              <RatingReportStep report={report} />
            </div>
          )}
        </>
      ) : (
        <p className="text-sm text-ink-muted">This event is not rated, so it has no rating report.</p>
      )}
      {canEdit && (
        <div className="border-t pt-4">
          <Button
            type="button"
            variant={finished ? 'outline' : 'gold'}
            className="min-h-11"
            disabled={!finished && !resultsIn}
            onClick={() => onFinish(finished ? 'active' : 'completed')}
          >
            {finished ? 'Reopen the event' : 'Mark as completed'}
          </Button>
        </div>
      )}
    </section>
  )
}
