// functions/api/admin/mail/newsletter/picture.ts
//
// POST: a picture for a newsletter letter, from the letter's editor ("A
// picture" in its Add menu). The body is the picture itself, a JPEG the page
// has made at most 600 pixels wide from the JPEG, PNG or WebP file a person
// chose. The answer is its address on the site's own storage and its size,
// { src, width, height } (domain/contracts/newsletter.ts), which the editor
// puts in the letter; the letter's save then keeps it, since the cleaner
// lets in a picture served from that address.
//
// While MAIL_PICTURES_ON (functions/utils/mail/switches.ts) is unset it
// answers 404 before the sign-in, the body or anything else is read. Then
// the guard every newsletter writer passes (requireListMailer). Then the
// upload's checks, in order, each before anything is stored
// (readPicture in functions/utils/mail/pictures.ts): a JPEG content type, a
// stated length over 1 MB, an empty body, a body over 1 MB, bytes that do not
// open as a JPEG or name no size, and a picture wider than 600 or taller than
// 2,400 pixels, each in words the page shows. The picture is kept under a new
// random name, never one the request gave, and is served by
// functions/api/letter-images/[name].ts. A save writes no activity row, as a
// letter's save does not.
import type { Env } from '../../../../types'
import type { NewsletterPictureResponse } from '../../../../../domain/contracts/newsletter'
import { isResponse, requireListMailer } from '../../../../utils/auth'
import { pageNotFound } from '../../../../utils/mail/newsletterAnswers'
import { PICTURE_PROBLEMS, readPicture, storePicture } from '../../../../utils/mail/pictures'
import { MAIL_PICTURES_ON } from '../../../../utils/mail/switches'
import { errorResponse, handleOptions, jsonResponse } from '../../../../utils/response'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  if (!MAIL_PICTURES_ON) return pageNotFound()
  const authed = await requireListMailer(context.request, context.env)
  if (isResponse(authed)) return authed

  const upload = await readPicture(context.request)
  if ('problem' in upload) {
    const problem = PICTURE_PROBLEMS[upload.problem]
    return errorResponse(problem.error, problem.status)
  }
  const stored = await storePicture(context.env, upload.body)
  const body: NewsletterPictureResponse = { src: stored.src, width: upload.width, height: upload.height }
  return jsonResponse(body)
}
