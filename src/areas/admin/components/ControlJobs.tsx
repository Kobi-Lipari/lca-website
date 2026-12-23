// src/areas/admin/components/ControlJobs.tsx
//
// The "Run a job by hand" card of Site health's Controls tab (controlRoom, jobRuns): the short list of scheduled jobs
// that are safe to repeat. An LCA admin signed in with the second sign-in step gets Run now on each, which opens a
// confirm step saying what the job does; nothing runs until the confirm button is pressed. The answer says how the run
// went, in words, and the server records the run and writes its line in the log. Everyone else reads, with no button.
import { useState } from 'react'

import { adminRunJob } from '@/areas/admin/api'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { ControlRoomRunResponse, RunnableJobShape } from '@domain/contracts'

const OUTCOME_WORDS: Record<ControlRoomRunResponse['outcome'], string> = { ok: 'Ran', partial: 'Ran with some failures', failed: 'Did not run' }

interface Props {
  jobs: RunnableJobShape[]
  /** Why the person cannot run a job, in words, or null when they can. */
  cannotChange: string | null
  /** Called after a run, so the scheduled jobs list reads again. */
  onRan: () => void
}

export function ControlJobs({ jobs, cannotChange, onRan }: Props) {
  const [asking, setAsking] = useState<RunnableJobShape | null>(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const [last, setLast] = useState<ControlRoomRunResponse | null>(null)

  const close = () => {
    if (busy) return
    setAsking(null)
    setFailure(null)
  }

  async function confirm() {
    if (!asking) return
    setBusy(true)
    try {
      setLast(await adminRunJob(asking.job))
      setAsking(null)
      setFailure(null)
      onRan()
    } catch (err) {
      setFailure(err instanceof Error ? err.message : 'The job could not be started.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="control-jobs-h" className="rounded-lg border bg-card p-4">
      <h2 id="control-jobs-h" className="text-base font-bold text-ink">Run a job by hand</h2>
      <p className="text-sm text-ink-muted">Only jobs that are safe to repeat are listed. Scheduled email sends are tried again by themselves every five minutes.</p>
      {cannotChange && <p className="mt-2 rounded-md bg-muted px-3 py-2 text-sm text-ink">{cannotChange}</p>}
      {last && <p role="status" className="mt-2 rounded-md bg-muted px-3 py-2 text-sm text-ink"><strong className="font-semibold">{last.label}: {OUTCOME_WORDS[last.outcome]}.</strong> {last.detail}</p>}
      <ul className="mt-1 divide-y divide-hairline">
        {jobs.map((job) => (
          <li key={job.job} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0 flex-1 basis-64">
              <p className="text-sm font-semibold text-ink">{job.label}</p>
              <p className="text-sm text-ink-muted">{job.what}</p>
            </div>
            {!cannotChange && (
              <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={() => setAsking(job)}>
                Run now<span className="sr-only">: {job.label}</span>
              </Button>
            )}
          </li>
        ))}
      </ul>

      <Dialog open={asking !== null} onOpenChange={(open) => { if (!open) close() }}>
        <DialogContent>
          {asking && (
            <>
              <DialogHeader>
                <DialogTitle>Run now: {asking.label}?</DialogTitle>
                <DialogDescription>{asking.what}</DialogDescription>
              </DialogHeader>
              <ul className="list-disc space-y-1 pl-5 text-sm text-ink">
                <li>It starts right away and its run shows in Scheduled jobs.</li>
                <li>Your name, the time and how it went go in the log.</li>
              </ul>
              {failure && <p role="alert" className="text-sm text-bad-800">{failure}</p>}
              <DialogFooter>
                <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={close}>Cancel</Button>
                <Button type="button" className="min-h-11" disabled={busy} onClick={() => void confirm()}>{busy ? 'Running…' : 'Run it now'}</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  )
}
