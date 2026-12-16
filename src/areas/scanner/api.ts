// src/areas/scanner/api.ts
//
// The scanner area's calls to the site's API: today's scan of one photo,
// which goes with today's page, and the reading jobs of Scanner 2.0 (WS15):
// a scoresheet of 1 to 3 pages sent as one job, answered at once, and where
// that reading is. The calls about a saved game live in gamesApi.ts beside
// this file and are re-exported from here, so the barrel reaches every
// scanner call through this one module.
//
// The scan call moved here from src/areas/live/api.ts unchanged, with
// scripts/moves/api-split.json following. src/lib/api.ts re-exports
// everything here, so pages and components may keep importing from
// '@/lib/api'. A type another area owns is imported from that area's api.ts,
// never from '@/lib/api', which re-exports this file.

import type { ScanJobCreatedResponse, ScanJobStateResponse } from '@domain/contracts'
import type { RawScan } from '@/lib/scanner/types'
import { authHeaders, handleResponse } from '@/lib/http'

export * from './gamesApi'

// ── Scoresheet scanner ─────────────────────────────────────────────

/** Send a photo already shrunk with downscaleImage (resizeImage.ts). */
export async function scanScoresheet(
  photo: Blob,
): Promise<{ scan: RawScan; scansLeftToday: number }> {
  const headers = await authHeaders()
  const response = await fetch('/api/scan', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': photo.type || 'image/jpeg' },
    body: photo,
  })
  return handleResponse(response)
}

// ── Reading jobs (Scanner 2.0) ─────────────────────────────────────

/** POST /api/scan/jobs (202): the job, its draft games and what is left of the day's scans. */
export type ApiScanJobCreated = ScanJobCreatedResponse

/** GET /api/scan/jobs/:id: the job's state, its stage, the reader's notes and its games. */
export type ApiScanJobState = ScanJobStateResponse

/**
 * Sends the pages of one scoresheet, in order, as one reading job: each a
 * photo already shrunk with downscaleImage, under "photos", with the
 * tournament game the scanner was opened from when there is one. The form
 * sets its own content type, so the JSON one authHeaders gives is dropped.
 * The answer comes before the reading ends.
 */
export async function createScanJob(
  photos: Blob[],
  options: { gameId?: string } = {},
): Promise<ApiScanJobCreated> {
  const form = new FormData()
  photos.forEach((photo, i) => form.append('photos', photo, `page-${i + 1}.${photo.type === 'image/png' ? 'png' : photo.type === 'image/webp' ? 'webp' : 'jpg'}`))
  if (options.gameId) form.append('gameId', options.gameId)
  const headers = new Headers(await authHeaders())
  headers.delete('Content-Type')
  const response = await fetch('/api/scan/jobs', { method: 'POST', headers, body: form })
  return handleResponse<ApiScanJobCreated>(response)
}

/** Where a reading job is, for the person who started it. The server answers with no-store. */
export async function getScanJob(jobId: string): Promise<ApiScanJobState> {
  const response = await fetch(`/api/scan/jobs/${encodeURIComponent(jobId)}`, {
    headers: await authHeaders(),
    cache: 'no-store',
  })
  return handleResponse<ApiScanJobState>(response)
}
