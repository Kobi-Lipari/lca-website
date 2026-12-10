// functions/api/games/[id]/photos/[page].ts
//
// GET /api/games/:id/photos/:page (WS15): one page's scoresheet photo, for
// the game's owner and the owner's guardians alone; anyone else gets the
// same 404 as an unknown game. The photo kept with the game
// (kept/<id>/<page>) while the owner keeps it, else the upload's own copy
// (scans/<jobId>/<page>) for 30 days after the scan; after that, 410
// "Photo not kept" (the moves read are kept). Always private, no-store, and
// taken as the image type it was stored as, never sniffed. Never on a shared
// link, a crosstable or any public page.

import type { Env } from '../../../../types'
import { WORDS } from '../../../../../domain/scanner/words'
import { isResponse, requireAuthedMember } from '../../../../utils/auth'
import { errorResponse, handleOptions } from '../../../../utils/response'
import { gameForCaller } from '../../../../utils/scan/games'
import { keptKey, scanKey } from '../../../../utils/scan/photos'

const PRIVATE = 'private, no-store'

function privately(response: Response): Response {
  response.headers.set('Cache-Control', PRIVATE)
  return response
}

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed
  const id = typeof context.params.id === 'string' ? context.params.id : ''
  const pageText = typeof context.params.page === 'string' ? context.params.page : ''
  const row = await gameForCaller(context.env.DB, id, authed.member.id)
  const page = /^[1-3]$/.test(pageText) ? Number(pageText) : 0
  if (!row || page === 0 || page > row.job_pages) return privately(errorResponse(WORDS.notFound, 404))

  const key = row.keep_photo === 1 ? keptKey(row.id, page) : row.job_photos_deleted_at === null ? scanKey(row.job_id, page) : null
  const object = key && context.env.SCANS ? await context.env.SCANS.get(key) : null
  if (!object) return privately(errorResponse(WORDS.photoNotKept, 410))

  return new Response(object.body, {
    headers: {
      'Content-Type': object.httpMetadata?.contentType ?? 'image/jpeg',
      'Cache-Control': PRIVATE,
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
