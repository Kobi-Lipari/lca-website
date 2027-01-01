// functions/utils/scan/retention.ts
//
// The scanner's retention (WS15, decision 28), run once a day by
// workers/daily-emails in a phase of its own, and its five-minute sweep of
// jobs that stopped reading:
// - each upload's photos under scans/<jobId>/ are deleted PHOTO_DAYS after
//   the scan, and the job marks them gone (photos_deleted_at); a photo its
//   owner keeps with the game lives under kept/<gameId>/ and goes only with
//   its game;
// - a sheet that could not be read, or whose reading failed, is removed
//   UNREAD_SHEET_DAYS after the scan, with its draft;
// - scan_usage rows older than UNREAD_SHEET_DAYS are cleared, the counts of
//   today's POST /api/scan among them.
// A lifecycle rule on both buckets deletes anything under scans/ 31 days
// after upload, as a backstop to this phase.

import type { RunReport } from '../admin/automations'
import { addDays, scanDay } from '../../../domain/scanner/scanDay'
import { PHOTO_DAYS, STUCK_MINUTES, UNREAD_SHEET_DAYS } from '../../../domain/scanner/words'
import { deleteScanPhotos } from './photos'
import { removeGame } from './remove'
import { sweepStuckJobs } from './stuck'

/** The daily phase's job name in automation_runs. */
export const SCAN_RETENTION_JOB = 'daily:scanner_retention'

/** The five-minute sweep's job name in automation_runs; written only by a run that found a job to stop. */
export const SCAN_SWEEP_JOB = 'five_minute:scan_jobs_stuck'

/** The most of each kind one run takes on, so a backlog is worked through over a few days, never in one long run. */
const BATCH = 50

export interface RetentionEnv {
  DB: D1Database
  SCANS?: R2Bucket
}

export interface RetentionCounts {
  photosDeleted: number
  sheetsRemoved: number
  usageCleared: number
}

/** Runs the three steps and answers the counts. `nowMs` is now unless a test gives another time. */
export async function runScanRetention(env: RetentionEnv, nowMs = Date.now()): Promise<RetentionCounts & RunReport> {
  const db = env.DB
  const photoCutoff = `-${PHOTO_DAYS} days`
  const sheetCutoff = `-${UNREAD_SHEET_DAYS} days`
  const nowText = new Date(nowMs).toISOString().replace('T', ' ').slice(0, 19)

  // 1. The photos of every upload PHOTO_DAYS old, still marked there.
  let photosDeleted = 0
  if (env.SCANS) {
    const { results } = await db
      .prepare(`SELECT id, pages FROM scan_jobs WHERE photos_deleted_at IS NULL AND created_at <= datetime(?, ?) ORDER BY created_at LIMIT ${BATCH}`)
      .bind(nowText, photoCutoff)
      .all<{ id: string; pages: number }>()
    for (const job of results ?? []) {
      await deleteScanPhotos(env.SCANS, job.id, job.pages)
      await db.prepare("UPDATE scan_jobs SET photos_deleted_at = datetime('now') WHERE id = ?").bind(job.id).run()
      photosDeleted++
    }
  }

  // 2. Sheets that could not be read, or whose reading failed, UNREAD_SHEET_DAYS old, with their drafts.
  const { results: unread } = await db
    .prepare(`SELECT g.id, g.job_id, j.pages AS job_pages FROM scanned_games g JOIN scan_jobs j ON j.id = g.job_id
               WHERE j.status IN ('unreadable', 'failed') AND g.status IN ('reading', 'unreadable')
                 AND j.created_at <= datetime(?, ?) ORDER BY j.created_at LIMIT ${BATCH}`)
    .bind(nowText, sheetCutoff)
    .all<{ id: string; job_id: string; job_pages: number }>()
  for (const game of unread ?? []) await removeGame(env, game)
  // A job left with no draft at all (its draft deleted while it read) goes too.
  const orphans = await db
    .prepare(`DELETE FROM scan_jobs WHERE status IN ('unreadable', 'failed') AND created_at <= datetime(?, ?)
               AND NOT EXISTS (SELECT 1 FROM scanned_games g WHERE g.job_id = scan_jobs.id)`)
    .bind(nowText, sheetCutoff)
    .run()
  const sheetsRemoved = (unread ?? []).length + (orphans.meta?.changes ?? 0)

  // 3. The day's counts older than UNREAD_SHEET_DAYS.
  const cleared = await db
    .prepare('DELETE FROM scan_usage WHERE day < ?')
    .bind(addDays(scanDay(nowMs), -UNREAD_SHEET_DAYS))
    .run()
  const usageCleared = cleared.meta?.changes ?? 0

  return {
    // With no photo bucket configured there are no photos to delete, so the run did all it had to.
    outcome: 'ok',
    detail: `${photosDeleted} scan(s) had their photos deleted, ${sheetsRemoved} unread sheet(s) removed, ${usageCleared} day count(s) cleared`
      + (env.SCANS ? '' : '; no photo bucket is configured, so no photo was deleted'),
    photosDeleted,
    sheetsRemoved,
    usageCleared,
  }
}

/**
 * Whether the daily phase has anything to do: an upload's photos past PHOTO_DAYS, a sheet not read past
 * UNREAD_SHEET_DAYS, or a day's count past UNREAD_SHEET_DAYS. One read, so a quiet day costs the daily run one query and
 * writes nothing, not even its run record, inside the free plan's 50 queries an invocation.
 */
export async function retentionDue(db: D1Database, nowMs = Date.now()): Promise<boolean> {
  const nowText = new Date(nowMs).toISOString().replace('T', ' ').slice(0, 19)
  const row = await db
    .prepare(`SELECT EXISTS (SELECT 1 FROM scan_jobs WHERE photos_deleted_at IS NULL AND created_at <= datetime(?1, ?2))
                  OR EXISTS (SELECT 1 FROM scan_jobs WHERE status IN ('unreadable', 'failed') AND created_at <= datetime(?1, ?3))
                  OR EXISTS (SELECT 1 FROM scan_usage WHERE day < ?4) AS due`)
    .bind(nowText, `-${PHOTO_DAYS} days`, `-${UNREAD_SHEET_DAYS} days`, addDays(scanDay(nowMs), -UNREAD_SHEET_DAYS))
    .first<{ due: number }>()
  return (row?.due ?? 0) === 1
}

/** Whether any job is still reading STUCK_MINUTES after it started: the five-minute run's cheap read first. */
export async function anyStuckJob(db: D1Database): Promise<boolean> {
  const row = await db
    .prepare("SELECT 1 AS one FROM scan_jobs WHERE status = 'reading' AND created_at <= datetime('now', ?) LIMIT 1")
    .bind(`-${STUCK_MINUTES} minutes`)
    .first<{ one: number }>()
  return row !== null
}

/** The five-minute sweep's work, as recordRun records it. */
export async function runStuckSweep(db: D1Database): Promise<RunReport> {
  const stopped = await sweepStuckJobs(db)
  return { outcome: 'ok', sentCount: null, failedCount: null, detail: `${stopped} reading job(s) stopped after ${STUCK_MINUTES} minutes, their scans handed back` }
}
