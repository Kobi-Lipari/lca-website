// functions/api/scan/jobs/index.ts
//
// POST /api/scan/jobs (WS15): a scoresheet of 1 to 3 pages in, a reading job
// out, answered 202 before the reading ends.
//
// Active LCA members only (requireActiveMember, D28): 401 signed out, 403
// with code 'membership_required' for an account whose own profile has no
// membership active on today's Louisiana date. The body is a form: the
// photos, each a JPEG, PNG or WebP within MAX_SCAN_BYTES, under "photos", and
// beside them the fields scanJobFormSchema names: gameId, the tournament game
// the sheet was opened from, which the caller or a child they look after
// must have played (403 otherwise). A director's sheet for a board
// (kind 'director') waits for the director's results grid and its event
// allowance, and is refused until then.
//
// Each page claims one of the day's SCANS_PER_DAY, counted in scan_usage on
// the Louisiana date; a sheet that would pass the limit is refused with 429
// and nothing is read. Each page also counts as one paid reading, which is
// never handed back, up to READS_PER_MEMBER_PER_DAY and, for the site,
// READS_PER_SITE_PER_DAY (429). Then the photos are written under scans/<jobId>/ in
// the SCANS bucket, the job and its draft are written, so the draft is in My
// games from this moment, and the answer is 202 { jobId, gameIds,
// scansLeftToday }. The pages are read side by side in waitUntil
// (functions/utils/scan/jobs.ts), which hands back the scan of any page that
// gives the member nothing. Without the reading service's key, or the
// bucket, it answers 503, as today's POST /api/scan does without the key.
//
// From this endpoint on a photo is kept, for 30 days after the scan unless
// its owner keeps it with the game (migration 0098's header). Today's
// POST /api/scan is untouched.

import type { Env } from '../../../types'
import { scanJobFormSchema } from '../../../../domain/contracts/scanner'
import { scanDay } from '../../../../domain/scanner/scanDay'
import { MAX_PAGES, SCANS_PER_DAY, WORDS } from '../../../../domain/scanner/words'
import { isResponse, requireActiveMember } from '../../../utils/auth'
import { errorResponse, handleOptions, jsonResponse } from '../../../utils/response'
import { pictureTypeOf } from '../../../utils/imageBytes'
import type { ImageMediaType } from '../../../utils/scan/extract'
import { ownedProfiles } from '../../../utils/scan/games'
import { readScanJob, type ScanPage } from '../../../utils/scan/jobs'
import { ownerIn, pairingById } from '../../../utils/scan/match'
import { scanKey } from '../../../utils/scan/photos'
import { claimReads, claimScans, releaseScans } from '../../../utils/scan/usage'
import { MAX_SCAN_BYTES } from '../index'
import { pauseRefusal } from '../../../utils/pauses'

const ACCEPTED_TYPES: ImageMediaType[] = ['image/jpeg', 'image/png', 'image/webp']

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  // Scanning paused on Admin (sitePauses): nothing is read or written.
  const paused = await pauseRefusal(context.env.DB, 'scanPaused')
  if (paused) return paused
  const { request, env } = context

  const authed = await requireActiveMember(request, env)
  if (isResponse(authed)) return authed

  if (!env.ANTHROPIC_API_KEY || !env.SCANS) return errorResponse(WORDS.scannerUnavailable, 503)
  const bucket = env.SCANS

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return jsonResponse({ error: 'Expected a form with the photos of the scoresheet.', fields: { body: 'The body is not a form.' } }, 400)
  }

  const fields: Record<string, string> = {}
  for (const [name, value] of form.entries()) if (typeof value === 'string') fields[name] = value
  if (fields.kind === 'director') return errorResponse(WORDS.directorSheetsWait, 400)
  const parsed = scanJobFormSchema.safeParse(fields)
  if (!parsed.success) {
    const errors: Record<string, string> = {}
    for (const issue of parsed.error.issues) errors[issue.path.map(String).join('.') || 'body'] ??= issue.message
    return jsonResponse({ error: 'Some fields are missing or not valid.', fields: errors }, 400)
  }

  const files = form.getAll('photos').filter((v): v is File => typeof v !== 'string')
  if (files.length === 0) return errorResponse(WORDS.noPhoto, 400)
  if (files.length > MAX_PAGES) return errorResponse(WORDS.tooManyPages, 400)
  const pages: ScanPage[] = []
  for (const file of files) {
    const type = (file.type ?? '').split(';')[0].trim().toLowerCase()
    if (!ACCEPTED_TYPES.some((t) => t === type)) return errorResponse(WORDS.notAPhoto, 415)
    if (file.size === 0) return errorResponse(WORDS.emptyPhoto, 400)
    if (file.size > MAX_SCAN_BYTES) return errorResponse(WORDS.photoTooLarge, 413)
    // Stored and read as what its bytes say it is, not what the form calls it.
    const bytes = await file.arrayBuffer()
    const mediaType = ACCEPTED_TYPES.find((t) => t === pictureTypeOf(bytes))
    if (!mediaType) return errorResponse(WORDS.notAPhoto, 415)
    pages.push({ bytes, mediaType })
  }

  const memberId = authed.member.id
  // Whose game: the caller's, or, opened from a tournament game, the profile among theirs that played it.
  let owner = memberId
  const tiedGameId = parsed.data.gameId ?? null
  if (tiedGameId !== null) {
    const pairing = await pairingById(env.DB, tiedGameId)
    const played = pairing ? ownerIn(pairing, await ownedProfiles(env.DB, memberId)) : null
    if (!played) return errorResponse(WORDS.notYourTournamentGame, 403)
    owner = played
  }

  const day = scanDay()
  const used = await claimScans(env.DB, memberId, day, pages.length)
  if (used > SCANS_PER_DAY) {
    // Nothing is read: the claim goes back, so the stored count still means scans made.
    await releaseScans(env.DB, memberId, day, pages.length)
    const left = Math.max(SCANS_PER_DAY - (used - pages.length), 0)
    const error = left === 0
      ? WORDS.dailyLimit
      : `You have ${left} ${left === 1 ? 'scan' : 'scans'} left today, and this sheet has ${pages.length} pages. The limit resets at midnight.`
    return jsonResponse({ error, scansLeftToday: left }, 429)
  }

  const refused = await claimReads(env.DB, memberId, day, pages.length)
  if (refused !== null) {
    await releaseScans(env.DB, memberId, day, pages.length)
    return jsonResponse({ error: refused, scansLeftToday: Math.max(SCANS_PER_DAY - (used - pages.length), 0) }, 429)
  }

  const jobId = crypto.randomUUID()
  const gameId = crypto.randomUUID()
  try {
    for (const [i, page] of pages.entries()) {
      await bucket.put(scanKey(jobId, i + 1), page.bytes, { httpMetadata: { contentType: page.mediaType } })
    }
    await env.DB.batch([
      env.DB.prepare('INSERT INTO scan_jobs (id, started_by, kind, game_id, pages) VALUES (?, ?, \'player\', ?, ?)')
        .bind(jobId, memberId, tiedGameId, pages.length),
      env.DB.prepare('INSERT INTO scanned_games (id, job_id, member_id, game_id) VALUES (?, ?, ?, ?)')
        .bind(gameId, jobId, owner, tiedGameId),
    ])
  } catch (err) {
    console.error('scan job: the upload could not be stored:', err instanceof Error ? err.message : '')
    await releaseScans(env.DB, memberId, day, pages.length)
    try {
      await bucket.delete(pages.map((_, i) => scanKey(jobId, i + 1)))
    } catch {
      // The bucket's lifecycle rule deletes it after 31 days.
    }
    return errorResponse(WORDS.down, 503)
  }

  context.waitUntil(readScanJob(env, { id: jobId, startedBy: memberId, day, pages, tiedGameId }))

  return jsonResponse({ jobId, gameIds: [gameId], scansLeftToday: SCANS_PER_DAY - used }, 202)
}
