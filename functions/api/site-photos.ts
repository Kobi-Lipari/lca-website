// functions/api/site-photos.ts
//
// GET /api/site-photos  each place with a photo chosen and null for a place left to its built-in picture (Site photos)
//
// Public: anyone may read it, and it carries only what a page draws (the photos' addresses' ids, sizes, descriptions, focus
// points and cover strengths), never who added a photo, the permission note or the answers about people. Answers 404 while
// SITE_SETTINGS_ON or SITE_PHOTOS_ON is unset. A removed photo is gone from the answer within a minute at most; a page that
// still names one draws its built-in picture when the file is not found.
import type { Env } from '../types'
import { errorResponse, handleOptions, jsonResponse } from '../utils/response'
import { readPublic } from '../utils/sitePhotos'
import { SITE_PHOTOS_ON, SITE_SETTINGS_ON } from '../utils/siteSettingsSwitch'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  if (!SITE_SETTINGS_ON || !SITE_PHOTOS_ON) return errorResponse('Not found', 404)
  return jsonResponse({ slots: await readPublic(context.env.DB) }, 200, { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=300' })
}
