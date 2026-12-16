// src/areas/live/components/ReportStatus.tsx
//
// The reported states of a "Your game" card (WS07, resultReports), for both players. Before any report it draws
// nothing; after the player's own report it reads "Reported, awaiting TD" and what they reported; the opponent's
// report is shown with "That's right" and "Report something else"; once the TD confirms, both cards read
// "Confirmed by TD". The words come from reportWords.ts; the card owns the game and the calls.
import { Button } from '@/components/ui/button'
import type { GameReportResponse, ReportedResult } from '../../../../domain/contracts/resultReports'
import { REPORT_WORDS, resultText, resultWords } from '../reportWords'

export interface ReportStatusProps {
  report: GameReportResponse
  opponentName: string
  /** The player agrees with what their opponent reported: sends the same result. */
  onAgree?: (result: ReportedResult) => Promise<void> | void
  /** The player wants to report something else: the card opens the sheet. */
  onChange?: () => void
}

export function ReportStatus({ report, opponentName, onAgree, onChange }: ReportStatusProps) {
  if (report.confirmed) {
    const result = report.result as ReportedResult | null
    return (
      <p role="status" className="text-sm font-medium text-ink">
        {REPORT_WORDS.confirmed}
        {result ? <span className="font-mono">{`: ${resultText(result)}`}</span> : null}
      </p>
    )
  }

  const mine = report.reports.find((r) => r.mine && r.status === 'open')
  const theirs = report.reports.find((r) => !r.mine && r.status === 'open')
  if (!mine && !theirs) return null

  return (
    <div className="space-y-2 text-sm" role="status">
      {mine ? (
        <>
          <p className="font-medium text-ink">{REPORT_WORDS.awaiting}</p>
          <p className="text-muted-foreground">
            You reported: <span className="font-mono">{resultText(mine.result)}</span> · Waiting for the TD
          </p>
        </>
      ) : null}
      {theirs ? (
        <div className="space-y-2">
          <p className="text-muted-foreground">
            {opponentName} reported <span className="font-mono">{resultText(theirs.result)}</span>, {resultWords(report.side === 'white' ? 'black' : 'white', theirs.result)} for them.
          </p>
          <div className="flex flex-wrap gap-2">
            {onAgree && !mine ? (
              <Button type="button" className="min-h-11 px-4" onClick={() => void onAgree(theirs.result)}>{REPORT_WORDS.agree}</Button>
            ) : null}
            {onChange ? (
              <Button type="button" variant="outline" className="min-h-11 px-4" onClick={onChange}>{REPORT_WORDS.other}</Button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}
