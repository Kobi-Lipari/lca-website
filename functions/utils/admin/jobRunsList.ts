// functions/utils/admin/jobRunsList.ts
//
// The scheduled jobs an LCA admin can run by hand from Site health (jobRuns), as a plain list: the keys and the words.
// The code that runs them is in ./jobRuns.ts. Only jobs that are safe to repeat are listed.
import { CLOCK_JOB } from '../clubs/reportClock'
import { SCAN_RETENTION_JOB, SCAN_SWEEP_JOB } from '../scan/retention'

/** The job key of the daily membership sweep when it is run by hand. The timer's own run is not recorded under a key. */
export const MEMBERSHIP_EXPIRY_JOB = 'daily:membership_expiry'

/** The activity log's action for a run by hand. */
export const JOB_RUN_ACTION = 'job_run_by_hand'

export const RUN_BY_HAND = 'Run by hand.'

export interface RunnableJob {
  job: string
  label: string
  /** One line on what a run does. */
  what: string
}

/** The jobs offered, in the order the page lists them. */
export const RUNNABLE_JOBS: readonly RunnableJob[] = [
  { job: MEMBERSHIP_EXPIRY_JOB, label: 'Membership expiry sweep', what: 'Marks as expired every membership whose last day has passed. Running it again changes nothing.' },
  { job: SCAN_SWEEP_JOB, label: 'Scanner stuck jobs', what: 'Closes scoresheet readings that never finished, so the member can try again. Nothing is deleted.' },
  { job: SCAN_RETENTION_JOB, label: 'Scanner clean-up', what: 'Removes scoresheet photos past their keeping time, as the daily run does. Saved games stay.' },
  { job: CLOCK_JOB, label: 'Club report reminders', what: 'Passes on visitor suggestions no club keeper has answered in 14 days, at most 10 emails, each once.' },
]

export const isRunnableJob = (job: string): boolean => RUNNABLE_JOBS.some((j) => j.job === job)
