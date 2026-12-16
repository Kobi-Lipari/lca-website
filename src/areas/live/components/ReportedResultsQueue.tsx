// src/areas/live/components/ReportedResultsQueue.tsx
//
// The director's Reported results queue (WS07, resultReports): each open report with its board, both players, what
// was reported and one Confirm button, quick to tap on a tablet. A board whose players reported different things is
// marked in words, never by colour alone. A report is a steer: nothing here sets a result until the director taps.
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import type { QueuedReport, ReportedResult } from '../../../../domain/contracts/resultReports'
import { REPORT_WORDS, resultText } from '../reportWords'

export interface ReportedResultsQueueProps {
  reports: QueuedReport[]
  /** Confirms the result for a game; a rejection's message is shown beside the report. */
  onConfirm: (gameId: string, result: ReportedResult) => Promise<void>
}

export function ReportedResultsQueue({ reports, onConfirm }: ReportedResultsQueueProps) {
  const [busy, setBusy] = useState<number | null>(null)
  const [failed, setFailed] = useState<{ id: number; message: string } | null>(null)

  async function confirm(report: QueuedReport) {
    setBusy(report.id)
    setFailed(null)
    try {
      await onConfirm(report.gameId, report.result)
    } catch (err) {
      setFailed({ id: report.id, message: err instanceof Error && err.message ? err.message : REPORT_WORDS.failed })
    } finally {
      setBusy(null)
    }
  }

  return (
    <section aria-labelledby="reported-results-heading" className="space-y-3">
      <h2 id="reported-results-heading" className="text-lg font-semibold text-ink">
        Reported results <span className="text-muted-foreground">({reports.length})</span>
      </h2>
      {reports.length === 0 ? (
        <p className="text-sm text-muted-foreground">{REPORT_WORDS.nothing}</p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border bg-card text-card-foreground">
          {reports.map((report) => (
            <li key={report.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
              <div className="min-w-0 space-y-1 text-sm">
                <p className="font-medium text-ink">
                  Board {report.board}, round {report.round}, {report.section}
                </p>
                <p className="text-muted-foreground">
                  {report.whiteName} (White) vs {report.blackName} (Black)
                </p>
                <p>
                  {report.reporterName} reported <span className="font-mono font-semibold">{resultText(report.result)}</span>
                  {report.disagrees ? <span className="ml-2 rounded border border-border px-1.5 py-0.5 text-xs font-medium text-ink">Players disagree</span> : null}
                </p>
                {failed?.id === report.id ? <p role="alert" className="text-destructive">{failed.message}</p> : null}
              </div>
              <Button
                type="button"
                className="min-h-11 px-4"
                disabled={busy === report.id}
                aria-label={`Confirm ${resultText(report.result)} for board ${report.board}, ${report.section}`}
                onClick={() => void confirm(report)}
              >
                Confirm {resultText(report.result)}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
