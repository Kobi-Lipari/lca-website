// functions/utils/scan/remove.ts
//
// Removing a scanned game (WS15): Delete in My games, Keep this game in My
// games unticked, and the retention phase's sheets that could not be read.
// A linked game is taken off its crosstable first, then the row goes, with
// its kept photo. The upload's own photos and its job go too once no game is
// left on the job: a director's sheet puts a copy in each player's My games,
// and one player's delete leaves the other's photo where it is.

import { deleteKeptPhotos, deleteScanPhotos } from './photos'

export interface RemovableGame {
  id: string
  job_id: string
  job_pages: number
}

export async function removeGame(env: { DB: D1Database; SCANS?: R2Bucket }, game: RemovableGame): Promise<void> {
  const db = env.DB
  await db.batch([
    db.prepare('UPDATE scanned_games SET linked_at = NULL, linked_by = NULL, hidden_by_opponent_at = NULL, hidden_by = NULL WHERE id = ?').bind(game.id),
    db.prepare('DELETE FROM scanned_games WHERE id = ?').bind(game.id),
  ])
  const left = await db.prepare('SELECT COUNT(*) AS n FROM scanned_games WHERE job_id = ?').bind(game.job_id).first<{ n: number }>()
  const jobEmpty = (left?.n ?? 0) === 0
  if (env.SCANS) {
    await deleteKeptPhotos(env.SCANS, game.id, game.job_pages)
    if (jobEmpty) await deleteScanPhotos(env.SCANS, game.job_id, game.job_pages)
  }
  if (jobEmpty) await db.prepare('DELETE FROM scan_jobs WHERE id = ?').bind(game.job_id).run()
}

/**
 * Everything the scanner keeps about one profile, removed before the profile itself is deleted (a parent removing a
 * child, an LCA admin deleting a member): each of the profile's own scanned games, with its kept photo and, once no
 * game is left on it, its upload and the upload's photos; an upload of the profile's that holds no game; and the
 * profile's name on other people's games and uploads, which keep their dates. None of these references has a delete
 * action of its own, so without this a profile that had ever scanned a sheet could not be deleted at all, and its
 * photos, a child's scoresheets among them, had no way out of the bucket. An upload the profile started that still
 * holds another player's game is left, and still stops the delete: that game is the other player's to keep.
 * Before the scanner's tables exist there is nothing to remove.
 */
export async function removeScansOf(env: { DB: D1Database; SCANS?: R2Bucket }, memberId: string): Promise<void> {
  const db = env.DB
  let games: RemovableGame[]
  try {
    games = (await db.prepare(
      `SELECT g.id, g.job_id, j.pages AS job_pages FROM scanned_games g JOIN scan_jobs j ON j.id = g.job_id WHERE g.member_id = ?`,
    ).bind(memberId).all<RemovableGame>()).results ?? []
  } catch (err) {
    if (/no such table|no such column/i.test(err instanceof Error ? `${err.message} ${String((err as { cause?: unknown }).cause ?? '')}` : String(err))) return
    throw err
  }
  for (const game of games) await removeGame(env, game)
  const empty = (await db.prepare(
    `SELECT j.id, j.pages FROM scan_jobs j WHERE j.started_by = ? AND NOT EXISTS (SELECT 1 FROM scanned_games g WHERE g.job_id = j.id)`,
  ).bind(memberId).all<{ id: string; pages: number }>()).results ?? []
  for (const job of empty) {
    if (env.SCANS) await deleteScanPhotos(env.SCANS, job.id, job.pages)
    await db.prepare('DELETE FROM scan_jobs WHERE id = ? AND NOT EXISTS (SELECT 1 FROM scanned_games g WHERE g.job_id = ?)').bind(job.id, job.id).run()
  }
  await db.batch([
    db.prepare('UPDATE scanned_games SET suggested_member_id = NULL WHERE suggested_member_id = ?').bind(memberId),
    db.prepare('UPDATE scanned_games SET linked_by = NULL WHERE linked_by = ?').bind(memberId),
    db.prepare('UPDATE scanned_games SET hidden_by = NULL WHERE hidden_by = ?').bind(memberId),
    db.prepare('UPDATE scan_jobs SET td_resolved_by = NULL WHERE td_resolved_by = ?').bind(memberId),
  ])
}
