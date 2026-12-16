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
