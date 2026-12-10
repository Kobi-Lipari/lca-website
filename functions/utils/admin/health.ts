// functions/utils/admin/health.ts
//
// The health of the automations at a glance (WS08, the admin home): one row
// per scheduled job that has recorded a run in automation_runs (migration
// 0068), with its last run, its outcome and whether it needs a look. A job
// that has an expected interval (EXPECTED_INTERVAL_DAYS) and has not started
// within it reads as missed. A failed or partial run needs a look until
// someone marks it seen; a missed run needs a look until the job runs again.
//
// Read only, plain SQL, and nothing here names a person or an address: a
// run's detail was made plain when it was recorded.
import { EXPECTED_INTERVAL_DAYS } from './automations'

/** The words a row gives a job; a job with no entry here is named from its own key. */
export const JOB_LABELS: Readonly<Record<string, string>> = {
  clearinghouse_sync: 'Gulf South event sync',
  club_monthly_check: 'Monthly club check emails',
  club_report_clock: 'Club report reminders',
  'five_minute:group_email_later': 'Scheduled group email',
}

/** How a job's last run reads. */
export type HealthOutcome = 'ok' | 'partial' | 'failed' | 'missed'

/** One job's row. */
export interface AutomationHealthRow {
  job: string
  label: string
  /** The last run's id, for Mark seen. */
  runId: number
  /** When the last run began (UTC, as stored). */
  lastRunAt: string
  outcome: HealthOutcome
  sentCount: number | null
  failedCount: number | null
  detail: string | null
  seen: boolean
  needsLook: boolean
}

/** A job's words: its entry in JOB_LABELS, else its key without the run's prefix, with spaces and a capital. */
export function jobLabel(job: string): string {
  const known = JOB_LABELS[job]
  if (known) return known
  const bare = job.replace(/^(daily|five_minute):/, '').replace(/_/g, ' ').trim()
  return bare ? bare.charAt(0).toUpperCase() + bare.slice(1) : 'Automation'
}

interface LastRunRow {
  id: number
  job: string
  started_at: string
  outcome: 'ok' | 'partial' | 'failed'
  sent_count: number | null
  failed_count: number | null
  detail: string | null
  seen_at: string | null
}

/** A stored UTC time as milliseconds, or NaN. */
const storedMs = (value: string): number => Date.parse(`${value.replace(' ', 'T')}Z`)

/**
 * The health rows, jobs that need a look first, then by name. `nowMs` is a parameter so a test reads a fixed moment.
 * A database without the table (a build live before migration 0068) answers no rows.
 */
export async function loadAutomationHealth(db: D1Database, nowMs: number = Date.now()): Promise<AutomationHealthRow[]> {
  let found: LastRunRow[]
  try {
    const result = await db
      .prepare(
        `SELECT r.id, r.job, r.started_at, r.outcome, r.sent_count, r.failed_count, r.detail, r.seen_at
         FROM automation_runs r
         JOIN (SELECT MAX(id) AS id FROM automation_runs GROUP BY job) latest ON latest.id = r.id
         ORDER BY r.job`,
      )
      .all<LastRunRow>()
    found = result.results
  } catch {
    return []
  }

  const out = found.map((r): AutomationHealthRow => {
    const days = EXPECTED_INTERVAL_DAYS[r.job]
    const started = storedMs(r.started_at)
    const missed = days !== undefined && Number.isFinite(started) && nowMs - started > days * 86_400_000
    const outcome: HealthOutcome = missed ? 'missed' : r.outcome
    const seen = r.seen_at !== null
    return {
      job: r.job,
      label: jobLabel(r.job),
      runId: r.id,
      lastRunAt: r.started_at,
      outcome,
      sentCount: r.sent_count,
      failedCount: r.failed_count,
      detail: r.detail,
      seen,
      needsLook: missed || (r.outcome !== 'ok' && !seen),
    }
  })
  return out.sort((a, b) => Number(b.needsLook) - Number(a.needsLook) || a.label.localeCompare(b.label))
}

/** The rows the queue lists: the jobs that need a look. */
export function queueRowsOf(health: readonly AutomationHealthRow[]): { job: string; label: string; since: string; detail: string | null }[] {
  return health
    .filter((h) => h.needsLook)
    .map((h) => ({
      job: h.job,
      label: h.label,
      since: h.lastRunAt,
      detail: h.outcome === 'missed' ? "Didn't run when it was expected" : h.detail,
    }))
}
