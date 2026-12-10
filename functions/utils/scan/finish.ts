// functions/utils/scan/finish.ts
//
// Finishing a reading job (WS15), the one write the reader (./jobs.ts) and
// the sweep of stalled jobs (./stuck.ts) share. The job's status is written
// only while it still reads 'reading', so a job is finished, and its scans
// handed back, once, whichever gets there first. It imports nothing but the
// day's count, so the scheduled-jobs worker bundles it with no package.

import { releaseStatement } from './usage'

export interface JobToFinish {
  id: string
  startedBy: string
  /** The Louisiana day its scans were counted on. */
  day: string
}

/**
 * Finishes a job still reading: its status, notes and reading, then the game rows' changes and the scans handed back
 * in one batch. Answers false, and writes nothing more, when the job had already finished or gone.
 */
export async function finishJob(
  db: D1Database,
  job: JobToFinish,
  status: 'read' | 'unreadable' | 'failed',
  fields: { notes?: string[]; readingJson?: string; sheetResult?: string | null },
  after: D1PreparedStatement[],
  handBack: number,
): Promise<boolean> {
  const done = await db
    .prepare(
      `UPDATE scan_jobs
          SET status = ?, notes_json = ?, reading_json = COALESCE(?, reading_json), sheet_result = ?, finished_at = datetime('now')
        WHERE id = ? AND status = 'reading'`,
    )
    .bind(status, fields.notes && fields.notes.length > 0 ? JSON.stringify(fields.notes) : null, fields.readingJson ?? null, fields.sheetResult ?? null, job.id)
    .run()
  if ((done.meta?.changes ?? 0) === 0) return false
  const statements = [...after]
  if (handBack > 0) statements.push(releaseStatement(db, job.startedBy, job.day, handBack))
  if (statements.length > 0) await db.batch(statements)
  return true
}
