// src/areas/admin/components/AutomationHealth.tsx
//
// The health of the automations at a glance (WS08, Work-J): one row per scheduled job with its last run in words and
// its outcome beside its colour, never by colour alone. The heading reads "Automations · 1 needs a look" while any
// does. A failed or partial run has Mark seen, which takes it out of Needs attention; a missed run clears when the
// job runs again. `compact` is the home's card; the Site section draws the whole list.
import { useState } from 'react'
import { AlertTriangle, CheckCircle2, Clock, XCircle } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { adminMarkAutomationSeen } from '@/areas/admin/api'
import { formatDate, formatTime } from '@domain/format'
import { cn } from '@/lib/utils'
import type { AutomationRowShape, AutomationsResponse } from '@domain/contracts'

const OUTCOME: Record<AutomationRowShape['outcome'], { words: string; icon: typeof Clock; className: string }> = {
  ok: { words: 'OK', icon: CheckCircle2, className: 'bg-ok-100 text-ok-800' },
  partial: { words: 'Check', icon: AlertTriangle, className: 'bg-warn-100 text-warn-800' },
  failed: { words: 'Failed', icon: XCircle, className: 'bg-bad-100 text-bad-800' },
  missed: { words: 'Missed', icon: Clock, className: 'bg-warn-100 text-warn-800' },
}

/** "Ran Sat, Dec 5 · 6:00 AM", or "Didn't run since Sat, Dec 5 · 6:00 AM" for a missed job. */
function lastRunWords(job: AutomationRowShape): string {
  const when = `${formatDate(job.lastRunAt, { stored: 'utc' })} · ${formatTime(job.lastRunAt, { stored: 'utc' })}`
  return job.outcome === 'missed' ? `Didn't run since ${when}` : `Ran ${when}`
}

/** "41 sent, 2 failed", or the run's own line, or nothing. */
function countsWords(job: AutomationRowShape): string | null {
  if (job.sentCount !== null || job.failedCount !== null) {
    const parts = [job.sentCount !== null ? `${job.sentCount} sent` : null, job.failedCount ? `${job.failedCount} failed` : null].filter(Boolean)
    if (parts.length) return parts.join(', ')
  }
  return job.detail
}

interface Props {
  data: AutomationsResponse | null
  error?: string | null
  compact?: boolean
  onChanged?: () => void
  /** False for a view-only role, who reads and does not mark. */
  canMark?: boolean
}

export function AutomationHealth({ data, error, compact, onChanged, canMark = true }: Props) {
  const [failure, setFailure] = useState<string | null>(null)
  const [busy, setBusy] = useState<number | null>(null)

  async function mark(runId: number) {
    setBusy(runId)
    try {
      await adminMarkAutomationSeen(runId)
      setFailure(null)
      onChanged?.()
    } catch (err) {
      setFailure(err instanceof Error ? err.message : 'That could not be saved. Try again in a moment.')
    } finally {
      setBusy(null)
    }
  }

  const heading = data && data.needLook > 0 ? `Automations · ${data.needLook} needs a look` : 'Automations'
  const jobs = data?.jobs ?? []
  const shown = compact ? jobs.slice(0, 6) : jobs

  return (
    <section aria-labelledby="automations-heading" className="rounded-lg border bg-card p-4">
      <h2 id="automations-heading" className="text-base font-bold text-ink">{heading}</h2>
      {error && <p role="alert" className="mt-2 text-sm text-bad-800">{error}</p>}
      {failure && <p role="alert" className="mt-2 text-sm text-bad-800">{failure}</p>}
      {!data && !error && <p className="mt-2 text-sm text-ink-muted">Loading…</p>}
      {data && jobs.length === 0 && <p className="mt-2 text-sm text-ink-muted">No scheduled job has recorded a run yet.</p>}
      <ul className="mt-3 divide-y divide-hairline">
        {shown.map((job) => {
          const o = OUTCOME[job.outcome]
          const Icon = o.icon
          const counts = countsWords(job)
          return (
            <li key={job.job} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">{job.label}</p>
                <p className="text-sm text-ink-muted">{lastRunWords(job)}{counts ? ` · ${counts}` : ''}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className={cn('inline-flex h-6 items-center gap-1.5 rounded-sm px-2 text-xs font-medium', o.className)}>
                  <Icon className="size-3.5" aria-hidden="true" /> {o.words}
                </span>
                {canMark && job.needsLook && job.outcome !== 'missed' && (
                  <Button type="button" variant="outline" size="sm" className="min-h-11" disabled={busy === job.runId} onClick={() => void mark(job.runId)}>
                    Mark seen<span className="sr-only"> for {job.label}</span>
                  </Button>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
