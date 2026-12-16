// functions/utils/scan/jobs.ts
//
// The reading job (WS15 part 2). POST /api/scan/jobs answers 202 as soon as
// the photos are in the SCANS bucket and the job and its draft are written;
// the pages are then read side by side in waitUntil, with the job's state in
// D1. There is no live feed of the read: the page asks GET
// /api/scan/jobs/:id about every 3 seconds while it is visible.
//
// Each page goes to the reading service once (extractRawScan), and its
// reading is stored exactly as written, a RawScan per page, never corrected:
// the decoder in the browser that opens the draft works out the legal moves
// from it, so opening a draft again never pays for a second reading. Then
// the sheet is matched to the pairings (./match.ts), and the draft reads
// "Ready to check".
//
// A page the reader could not read hands its scan back; so does every page
// of a job whose reading failed on the reading service's side (busy, down,
// or a reply that does not parse), as releaseScan does in today's POST
// /api/scan. A job still reading STUCK_MINUTES after it started is marked
// failed, and its scans handed back, by ./stuck.ts. Every finish goes through
// ./finish.ts, written only while the job still reads 'reading', so a job is
// finished, and its scans handed back, once.

import type { RawScan } from '../../../src/lib/scanner/types'
import { playedOnOf, sheetResultOf, wholeNumberOf } from '../../../domain/scanner/sheetHeader'
import { WORDS } from '../../../domain/scanner/words'
import { extractRawScan, type ImageMediaType } from './extract'
import { finishJob } from './finish'
import { ownedProfiles } from './games'
import { matchSheet, pairingById } from './match'
import { notifyGameReady } from './notify'

export interface ScanEnv {
  DB: D1Database
  ANTHROPIC_API_KEY?: string
}

export interface ScanPage {
  bytes: ArrayBuffer
  mediaType: ImageMediaType
}

export interface JobToRead {
  id: string
  startedBy: string
  /** The Louisiana day its scans were counted on. */
  day: string
  pages: ScanPage[]
  /** The tournament game it was opened from, when known. */
  tiedGameId: string | null
}

/** The one log line of a job whose reading threw; it names no person. */
export const JOB_THREW_LOG = 'scan job: the reading threw and the job is marked failed'

const clip = (text: string | undefined, max: number) => (text ? text.slice(0, max) : null)

/** The words of a reading that failed on the reading service's side, with today's log line. */
function failureWords(result: Awaited<ReturnType<typeof extractRawScan>>): string {
  if (result.kind === 'malformed') {
    console.error('scan job: unusable reply:', result.reason)
    return WORDS.unreadableReply
  }
  if (result.kind === 'upstream') {
    console.error('scan job: reading service returned', result.status, '|', result.detail)
    return result.status === 429 || result.status === 529 ? WORDS.busy : WORDS.down
  }
  return WORDS.down
}

async function readJob(env: ScanEnv, job: JobToRead): Promise<void> {
  const db = env.DB
  const pageCount = job.pages.length
  if (!env.ANTHROPIC_API_KEY) {
    await finishJob(db, job, 'failed', { notes: [WORDS.scannerUnavailable] }, [], pageCount)
    return
  }
  const key = env.ANTHROPIC_API_KEY
  const results = await Promise.all(job.pages.map((page) => extractRawScan(key, page.bytes, page.mediaType)))

  const failed = results.find((r) => r.kind !== 'ok')
  if (failed) {
    await finishJob(db, job, 'failed', { notes: [failureWords(failed)] }, [], pageCount)
    return
  }

  const scans = results.map((r) => (r.kind === 'ok' ? r.scan : null)).filter((s): s is RawScan => s !== null)
  const readingJson = JSON.stringify(scans)
  const readable = scans.filter((s) => s.header.legibility !== 'unreadable')
  const unreadablePages = scans.length - readable.length

  if (readable.length === 0) {
    const notes = scans.flatMap((s) => s.sheetNotes ?? [])
    await finishJob(
      db, job, 'unreadable',
      { notes: notes.length > 0 ? notes : [WORDS.unreadable], readingJson },
      [db.prepare("UPDATE scanned_games SET status = 'unreadable', updated_at = datetime('now') WHERE job_id = ? AND status = 'reading'").bind(job.id)],
      pageCount,
    )
    return
  }

  // Stored before the matching, so the job's stage reads "matching" while it runs.
  const stored = await db.prepare("UPDATE scan_jobs SET reading_json = ? WHERE id = ? AND status = 'reading'").bind(readingJson, job.id).run()
  if ((stored.meta?.changes ?? 0) === 0) return

  const header = readable[0].header
  const sheetResult = sheetResultOf(header.result)
  const fromSheet = {
    white_name: clip(header.whiteName, 100),
    black_name: clip(header.blackName, 100),
    white_rating: wholeNumberOf(header.whiteRating, 0, 3500),
    black_rating: wholeNumberOf(header.blackRating, 0, 3500),
    event_name: clip(header.event, 150),
    section: null as string | null,
    round: wholeNumberOf(header.round, 1, 999),
    board: wholeNumberOf(header.board, 1, 9999),
    played_on: playedOnOf(header.date),
  }
  let details = fromSheet
  let suggestedGameId: string | null = null
  let suggestedMemberId: string | null = null

  const tied = job.tiedGameId ? await pairingById(db, job.tiedGameId) : null
  if (tied) {
    // Opened from its tournament game: the names and colours come from the pairing.
    details = {
      ...fromSheet,
      white_name: tied.white_name ?? fromSheet.white_name,
      black_name: tied.black_name ?? fromSheet.black_name,
      event_name: tied.tournament_name,
      section: tied.section,
      round: tied.round,
      board: tied.board,
      played_on: tied.tournament_date.slice(0, 10),
    }
  } else {
    const owners = await ownedProfiles(db, job.startedBy)
    const marks = owners.map(() => '?').join(', ')
    const { results: people } = await db.prepare(`SELECT id, full_name FROM members WHERE id IN (${marks})`).bind(...owners).all<{ id: string; full_name: string }>()
    const names = new Map((people ?? []).map((p) => [p.id, p.full_name]))
    const match = await matchSheet(db, owners, { whiteName: header.whiteName, blackName: header.blackName, round: fromSheet.round, board: fromSheet.board }, names)
    suggestedGameId = match.gameId
    suggestedMemberId = match.memberId
  }

  const gameUpdate = db
    .prepare(
      `UPDATE scanned_games
          SET status = 'to_check',
              white_name = COALESCE(white_name, ?), black_name = COALESCE(black_name, ?),
              white_rating = COALESCE(white_rating, ?), black_rating = COALESCE(black_rating, ?),
              event_name = COALESCE(event_name, ?), section = COALESCE(section, ?),
              round = COALESCE(round, ?), board = COALESCE(board, ?), played_on = COALESCE(played_on, ?),
              result = COALESCE(result, ?),
              suggested_game_id = ?, suggested_member_id = ?, updated_at = datetime('now')
        WHERE job_id = ? AND status = 'reading'`,
    )
    .bind(
      details.white_name, details.black_name, details.white_rating, details.black_rating,
      details.event_name, details.section, details.round, details.board, details.played_on,
      sheetResult, suggestedGameId, suggestedMemberId, job.id,
    )
  const finished = await finishJob(db, job, 'read', { sheetResult }, [gameUpdate], unreadablePages)
  if (!finished) return

  const { results: games } = await db.prepare('SELECT id FROM scanned_games WHERE job_id = ?').bind(job.id).all<{ id: string }>()
  await notifyGameReady(env, (games ?? []).map((g) => g.id))
}

/**
 * Reads a job's pages and finishes it. Never throws: a reading that throws marks the job failed and hands its scans
 * back, with one log line naming no person.
 */
export async function readScanJob(env: ScanEnv, job: JobToRead): Promise<void> {
  try {
    await readJob(env, job)
  } catch (err) {
    console.error(JOB_THREW_LOG, err instanceof Error ? err.message : '')
    try {
      await finishJob(env.DB, job, 'failed', { notes: [WORDS.down] }, [], job.pages.length)
    } catch {
      // The sweep marks it failed after STUCK_MINUTES.
    }
  }
}
