// functions/utils/scan/stuck.ts
//
// A reading job still reading STUCK_MINUTES after it started (WS15) is
// marked failed and its scans handed back, on the Louisiana day they were
// counted on: by the next read of it (GET /api/scan/jobs/:id) and by the
// five-minute run of workers/daily-emails. This happens when the request's
// background work was cut off before the reading ended.

import { scanDayOfStored } from '../../../domain/scanner/scanDay'
import { STUCK_MINUTES, WORDS } from '../../../domain/scanner/words'
import { finishJob } from './finish'

export interface StuckJob {
  id: string
  started_by: string
  pages: number
  created_at: string
}

/** True when a job still reading started STUCK_MINUTES or more before `nowMs`. */
export function isStuck(job: { status: string; created_at: string }, nowMs = Date.now()): boolean {
  if (job.status !== 'reading') return false
  const started = Date.parse(`${job.created_at.replace(' ', 'T')}Z`)
  return Number.isFinite(started) && nowMs - started >= STUCK_MINUTES * 60 * 1000
}

/** Marks one stuck job failed and hands its scans back. Answers false when it had already finished. */
export async function failStuckJob(db: D1Database, job: StuckJob): Promise<boolean> {
  const day = scanDayOfStored(job.created_at)
  if (day === null) return false
  return finishJob(db, { id: job.id, startedBy: job.started_by, day }, 'failed', { notes: [WORDS.stuck] }, [], job.pages)
}

/** Every job still reading STUCK_MINUTES after it started, marked failed with its scans handed back. Answers how many. */
export async function sweepStuckJobs(db: D1Database): Promise<number> {
  const { results } = await db
    .prepare(`SELECT id, started_by, pages, created_at FROM scan_jobs
               WHERE status = 'reading' AND created_at <= datetime('now', ?) ORDER BY created_at LIMIT 200`)
    .bind(`-${STUCK_MINUTES} minutes`)
    .all<StuckJob>()
  let failed = 0
  for (const job of results ?? []) if (await failStuckJob(db, job)) failed++
  return failed
}
