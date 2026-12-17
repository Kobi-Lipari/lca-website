// functions/api/sponsor-logos/[file].ts: serves a sponsor's uploaded logo from R2 (sponsors/<id>.<ext> in the club logos'
// bucket). Answers 404 while SITE_SETTINGS_ON or SPONSORS_ON is unset, so nothing about sponsors is public while the
// switch is off. The address carries a random id, so a stored picture never changes and is kept for a year.
import type { Env } from '../../types'
import { LOGO_CONTENT_TYPES } from '../../../domain/settings/sponsorLogo'
import { errorResponse } from '../../utils/response'
import { SITE_SETTINGS_ON, SPONSORS_ON } from '../../utils/siteSettingsSwitch'

const FILE = /^([0-9a-f]{32})\.(png|jpg|webp)$/
const TYPES: Record<string, string> = { png: LOGO_CONTENT_TYPES.png, jpg: LOGO_CONTENT_TYPES.jpeg, webp: LOGO_CONTENT_TYPES.webp }

export const onRequestGet: PagesFunction<Env> = async (context) => {
  if (!SITE_SETTINGS_ON || !SPONSORS_ON) return errorResponse('Not found', 404)
  const m = FILE.exec(String(context.params.file ?? ''))
  if (!m) return errorResponse('Not found', 404)
  const object = await context.env.CLUB_LOGOS.get(`sponsors/${m[0]}`)
  if (!object) return errorResponse('Not found', 404)
  return new Response(object.body, {
    headers: {
      // The type comes from the stored name, which was set from the file's own bytes.
      'Content-Type': TYPES[m[2]],
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  })
}
