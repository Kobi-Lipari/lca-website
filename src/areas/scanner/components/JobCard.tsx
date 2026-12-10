// src/areas/scanner/components/JobCard.tsx
//
// The reading job (WS15 part 2, Scan-G, as drawn). Scan this sheet answers
// at once with the sheet-sent card: "Sheet sent · 3:40 PM", that the sheet
// is read in the background, an email when it is ready and the draft in My
// games, with Scan the next sheet (gold) and Open My games. While the page
// stays open, one quiet card below it says where the reading is: the
// stages in words, each ticked as it finishes, "This usually takes 10 to
// 30 seconds." and that the person can leave. There is no live feed of the
// read: the card asks for the job's state about every 3 seconds while the
// page is visible and never while it is hidden (jobPolling.ts).
//
// Checking that every move is legal happens in the browser that opens the
// draft, so that stage reads "as you open the draft" and is never ticked
// here. The job's ends, each in words: Ready to check (with Check the
// moves), Unreadable (the sheet's notes, Nothing counted, Try another
// photo) and stopped (nothing counted, Try again, which sends the same
// pages again); and the connection lost, the session expired, or the job
// not found while asking.

import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { Check, CircleDot, Circle, CloudOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { STAGE_WORDS } from '@domain/scanner/words'
import type { ApiScanJobState } from '../api'
import { CAPTURE_WORDS as W, scansLeftLine } from '../captureWords'
import { useJobPolling } from '../jobPolling'
import { Notice, Panel } from './CaptureStates'
import { FOCUS_RING, TARGET } from './reviewClasses'

export interface SentJob {
  jobId: string
  gameIds: string[]
  scansLeftToday: number
  /** When the answer came, as epoch milliseconds. */
  sentAt: number
}

export interface JobCardProps {
  job: SentJob
  /** Scan the next sheet, and Try another photo after an unreadable sheet. */
  onScanNext: () => void
  /** Sends the same pages again after a reading that stopped. */
  onRetry?: () => void
  /** The call that asks where the job is; the area's getScanJob unless given. */
  read?: (jobId: string) => Promise<ApiScanJobState>
}

type StageMark = 'done' | 'now' | 'next'

/** Where each of the card's stages is, from the job's stage. */
function marks(stage: ApiScanJobState['stage'] | undefined): { reading: StageMark; matching: StageMark } {
  if (stage === 'matching') return { reading: 'done', matching: 'now' }
  if (stage === 'ready') return { reading: 'done', matching: 'done' }
  return { reading: 'now', matching: 'next' }
}

const MARK_WORDS: Record<StageMark, string> = { done: W.stageDone, now: W.stageNow, next: W.stageNext }

function StageLine({ words, mark, note }: { words: string; mark: StageMark; note?: string }) {
  const Icon = mark === 'done' ? Check : mark === 'now' ? CircleDot : Circle
  return (
    <li className="flex items-start gap-2 text-sm" data-stage-mark={mark}>
      <Icon className={cn('mt-0.5 size-4 flex-none', mark === 'next' ? 'text-ink-muted' : 'text-ink')} aria-hidden="true" />
      <span className={cn(mark === 'next' ? 'text-ink-muted' : 'text-ink')}>
        {words}
        {note && <span className="text-ink-muted"> · {note}</span>}
        <span className="text-ink-muted"> · {MARK_WORDS[mark]}</span>
      </span>
    </li>
  )
}

export function JobCard({ job, onScanNext, onRetry, read }: JobCardProps) {
  const { state, problem } = useJobPolling(job.jobId, read)
  const heading = useRef<HTMLHeadingElement>(null)
  const stage = state?.stage
  const stages = marks(stage)
  const firstGame = state?.gameIds[0] ?? job.gameIds[0]

  // The answer replaces the pages: the focus goes to its heading.
  useEffect(() => {
    heading.current?.focus()
  }, [])

  return (
    <div className="space-y-4" data-slot="job-card">
      <Panel>
        <h2 ref={heading} tabIndex={-1} className={cn('text-lg font-semibold text-ink', FOCUS_RING)}>
          {W.sheetSent} · {formatTime(job.sentAt)}
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-ink-muted">{W.readingInBackground}</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button type="button" variant="gold" className={TARGET} onClick={onScanNext}>
            {W.scanNext}
          </Button>
          <Button asChild variant="outline" className={TARGET}>
            <Link to="/dashboard/games">{W.openMyGames}</Link>
          </Button>
        </div>
        <p className="mt-4 text-xs text-ink-muted">{scansLeftLine(job.scansLeftToday)}</p>
      </Panel>

      <section aria-label="Where the reading is" className="rounded-xl border border-hairline bg-surface-2 p-4 sm:p-5" data-slot="job-stages">
        {stage === 'unreadable' ? (
          <>
            <Notice tone="warn" title={W.unreadable}>
              {(state?.notes.length ?? 0) > 0 && (
                <ul className="list-disc pl-5" data-slot="sheet-notes">
                  {state!.notes.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              )}
              <p>{W.nothingCountedShort}</p>
            </Notice>
            <Button type="button" variant="outline" className={cn('mt-3', TARGET)} onClick={onScanNext}>
              {W.tryAnotherPhoto}
            </Button>
          </>
        ) : stage === 'failed' ? (
          <>
            <Notice tone="warn" title={STAGE_WORDS.failed} />
            {onRetry && (
              <Button type="button" variant="outline" className={cn('mt-3', TARGET)} onClick={onRetry}>
                {W.tryAgain}
              </Button>
            )}
          </>
        ) : (
          <>
            <ol className="space-y-2">
              <StageLine words={W.stageReading} mark={stages.reading} />
              <StageLine words={W.stageMatching} mark={stages.matching} />
              <StageLine words={W.stageLegal} mark="next" note={W.stageLegalWhen} />
            </ol>
            {stage === 'ready' ? (
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                  <Check className="size-4" aria-hidden="true" /> {W.ready}
                </p>
                {firstGame && (
                  <Button asChild variant="outline" className={TARGET}>
                    <Link to={`/dashboard/games/${encodeURIComponent(firstGame)}`}>{W.checkTheMoves}</Link>
                  </Button>
                )}
              </div>
            ) : (
              <div className="mt-3 space-y-1 text-xs text-ink-muted">
                <p>{W.usualTime}</p>
                <p>{W.canLeave}</p>
              </div>
            )}
          </>
        )}

        {/* One quiet line for the screen reader: where the reading is now, or why the page cannot say. */}
        <p role="status" aria-live="polite" className={cn('mt-3 text-sm', !problem && 'sr-only')} data-slot="job-status">
          {problem === 'connection' ? (
            <span className="flex items-center gap-1.5 text-ink">
              <CloudOff className="size-4" aria-hidden="true" /> {W.connectionLost}
            </span>
          ) : problem === 'session' ? (
            <span className="text-ink">
              {W.jobSessionExpired}{' '}
              <Link to="/login" state={{ from: '/scanner' }} className="font-semibold underline underline-offset-2">
                {W.logInAgain}
              </Link>
            </span>
          ) : problem === 'notFound' ? (
            <span className="text-ink">{W.jobNotFound}</span>
          ) : (
            STAGE_WORDS[stage ?? 'reading']
          )}
        </p>
      </section>
    </div>
  )
}
