// functions/api/scan/jobs/[id].ts
//
// GET /api/scan/jobs/:id (WS15): where a reading job is, for the person who
// started it: { status, stage, notes, gameIds }, with Cache-Control:
// no-store. stage is reading (the handwriting), matching (the names to the
// pairings), ready, unreadable or failed; the words for each are
// STAGE_WORDS in domain/scanner/words.ts. A job still reading STUCK_MINUTES
// after it started is marked failed here, and its scans handed back.
// Anyone else, signed in or not with the id, gets 404 (401 signed out).

import type { Env } from '../../../types'
import { WORDS } from '../../../../domain/scanner/words'
import { isResponse, requireAuthedMember } from '../../../utils/auth'
import { errorResponse, handleOptions, jsonResponse } from '../../../utils/response'
import { jobStage, parsedJson } from '../../../utils/scan/games'
import { failStuckJob, isStuck } from '../../../utils/scan/stuck'

const NO_STORE = { 'Cache-Control': 'no-store' }

interface JobRow {
  id: string
  started_by: string
  pages: number
  status: 'reading' | 'read' | 'unreadable' | 'failed'
  reading_json: string | null
  notes_json: string | null
  created_at: string
}

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed
  const db = context.env.DB
  const id = typeof context.params.id === 'string' ? context.params.id : ''

  const read = () => db
    .prepare('SELECT id, started_by, pages, status, reading_json, notes_json, created_at FROM scan_jobs WHERE id = ? AND started_by = ?')
    .bind(id, authed.member.id)
    .first<JobRow>()
  let job = await read()
  if (!job) {
    const notFound = errorResponse(WORDS.notFound, 404)
    notFound.headers.set('Cache-Control', 'no-store')
    return notFound
  }
  if (isStuck(job)) {
    await failStuckJob(db, job)
    job = (await read()) ?? job
  }

  const { results } = await db.prepare('SELECT id FROM scanned_games WHERE job_id = ? ORDER BY created_at, rowid').bind(job.id).all<{ id: string }>()
  return jsonResponse({
    status: job.status,
    stage: jobStage(job),
    notes: parsedJson<string[]>(job.notes_json, []),
    gameIds: (results ?? []).map((r) => r.id),
  }, 200, NO_STORE)
}
