// functions/utils/admin/jobRuns.ts
//
// The scheduled jobs an LCA admin can run by hand from Site health (jobRuns). Only jobs that are safe to repeat are
// listed: each does nothing the second time, or sends only what is still due and marks what it sent. A job that sends
// group email on a timer is not here: those are tried again every five minutes by themselves, and a second run beside
// the timer's could not be made safe from this page.
//
// A run by hand uses the same code the timer runs, is recorded in automation_runs like any other run, marked as run by
// hand in its detail, and the caller writes its line in the activity log.
import type { Env } from '../../types'
import { runReportClock, CLOCK_JOB } from '../clubs/reportClock'
import { scanDay } from '../../../domain/scanner/scanDay'
import { expireLapsedMemberships } from '../membership/membershipExpiry'
import { SCAN_SWEEP_JOB, runScanRetention, runStuckSweep } from '../scan/retention'
import { lastRun, recordRun, type RunOutcome } from './automations'
import { MEMBERSHIP_EXPIRY_JOB, RUNNABLE_JOBS, RUN_BY_HAND } from './jobRunsList'

export { JOB_RUN_ACTION, MEMBERSHIP_EXPIRY_JOB, RUNNABLE_JOBS, RUN_BY_HAND, isRunnableJob, type RunnableJob } from './jobRunsList'

export interface JobRunAnswer {
  job: string
  label: string
  outcome: RunOutcome
  /** One plain line on what the run did. */
  detail: string
}

const byHand = (detail: string): string => `${RUN_BY_HAND} ${detail}`.trim()

/** Runs one listed job now. `job` must be one of RUNNABLE_JOBS: the caller has checked. Never throws. */
export async function runJobByHand(env: Env, job: string, now: Date = new Date()): Promise<JobRunAnswer> {
  const label = RUNNABLE_JOBS.find((j) => j.job === job)?.label ?? job
  if (job === CLOCK_JOB) {
    // The clock records its own run, marked manual, and answers in numbers.
    try {
      const done = await runReportClock(env, now, { manual: true })
      if (done.stopped === 'closed') return { job, label, outcome: 'failed', detail: 'Club report reminders are not on this site yet.' }
      if (done.stopped === 'nothing_due') return { job, label, outcome: 'ok', detail: 'Nothing was due.' }
      return { job, label, outcome: done.notSent > 0 ? (done.sent > 0 ? 'partial' : 'failed') : 'ok', detail: `${done.sent} sent, ${done.notSent} not sent.` }
    } catch {
      return { job, label, outcome: 'failed', detail: 'The job could not start.' }
    }
  }
  const ran = await recordRun(env.DB, job, async () => {
    if (job === MEMBERSHIP_EXPIRY_JOB) {
      // Today is Louisiana's day. The UTC day is already tomorrow from 6:00 or 7:00 PM, and a run in the evening would
      // end a membership that is still good today.
      const { lapsed } = await expireLapsedMemberships(env.DB, scanDay(now))
      return { outcome: 'ok' as const, detail: byHand(`${lapsed} ${lapsed === 1 ? 'membership' : 'memberships'} marked expired.`) }
    }
    if (job === SCAN_SWEEP_JOB) {
      const report = await runStuckSweep(env.DB)
      return { ...report, detail: byHand(report.detail ?? '') }
    }
    const report = await runScanRetention(env)
    return { outcome: report.outcome, sentCount: report.sentCount, failedCount: report.failedCount, detail: byHand(report.detail ?? '') }
  })
  // What the record holds is what the page says, so the two never differ.
  const kept = await lastRun(env.DB, job).catch(() => null)
  return { job, label, outcome: ran.outcome, detail: (kept?.detail ?? ran.detail ?? '').trim() || (ran.outcome === 'ok' ? 'Done.' : 'The job did not finish.') }
}
