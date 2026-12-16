// functions/api/letter-images/[name].ts
//
// GET: a picture of a newsletter letter, from the site's own storage
// (functions/utils/mail/pictures.ts), so every mail app loads it from the
// site's own address. Its name is 32 hex characters and ".jpg"; any other
// name, and a name nothing is kept under, answers 404. It is served whatever
// MAIL_PICTURES_ON says, so an email already sent keeps its pictures. A name
// is never reused, so the answer may be kept for a year.
import type { Env } from '../../types'
import { isPictureName } from '../../../domain/mail/letterPictures'
import { pictureKey } from '../../utils/mail/pictures'
import { errorResponse } from '../../utils/response'

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const name = context.params.name
  if (typeof name !== 'string' || !isPictureName(name)) return errorResponse('Not found', 404)
  const object = await context.env.CLUB_LOGOS.get(pictureKey(name))
  if (!object) return errorResponse('Not found', 404)
  return new Response(object.body, {
    headers: {
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'",
    },
  })
}
