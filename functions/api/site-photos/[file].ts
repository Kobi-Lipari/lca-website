// functions/api/site-photos/[file].ts: serves one stored size of a site photo from R2 (site-photos/<id>-<width>.<ext> in the
// club logos' bucket). Answers 404 while SITE_SETTINGS_ON or SITE_PHOTOS_ON is unset, so nothing about the photos is public
// while the switch is off. The address carries a random id, so a stored picture never changes and is kept for a year.
import type { Env } from '../../types'
import { CONTENT_TYPES, SITE_PHOTO_FILE, type PhotoType } from '../../../domain/settings/sitePhotos'
import { errorResponse } from '../../utils/response'
import { SITE_PHOTOS_ON, SITE_SETTINGS_ON } from '../../utils/siteSettingsSwitch'

export const onRequestGet: PagesFunction<Env> = async (context) => {
  if (!SITE_SETTINGS_ON || !SITE_PHOTOS_ON) return errorResponse('Not found', 404)
  const m = SITE_PHOTO_FILE.exec(String(context.params.file ?? ''))
  if (!m) return errorResponse('Not found', 404)
  const object = await context.env.CLUB_LOGOS.get(`site-photos/${m[0]}`)
  if (!object) return errorResponse('Not found', 404)
  return new Response(object.body, {
    headers: {
      // The type comes from the stored name, which was set from the file's own bytes.
      'Content-Type': CONTENT_TYPES[m[3] as PhotoType],
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  })
}
