// functions/api/admin/site-photos/files.ts
//
// POST   /api/admin/site-photos/files?slot=<place>&width=<640|1024|1600>[&id=<32 hex>]  one size's bytes as the body; stores it;
//                                                                                      answers { id, width, type, path }
// DELETE /api/admin/site-photos/files  { id }  removes the stored sizes of an upload no saved place uses; answers { deleted }
//
// The upload behind Admin's Site photos page (sitePhotos). The same people and the same 404s as the page's own routes
// (requireSitePhotosManager). A photo is stored as up to three sizes; the first POST names no id and gets a new random one,
// and the next two carry it. A call counts against an hourly limit for the member.
//
// A file is checked by its own bytes (domain/settings/sitePhotos.ts): a JPEG or a WebP whose width is the one asked for, up
// to 400 KB (so a photo's three sizes together are at most 1.2 MB), and the same type for every size of a photo. Whatever it
// says in its headers, the camera, place and author details are taken out before it is stored. It goes in the club logos'
// bucket under site-photos/<id>-<width>.<webp or jpg>.
import type { Env } from '../../../types'
import { sitePhotoRemoveRequestSchema } from '../../../../domain/contracts/sitePhotos'
import {
  PHOTO_ID, PHOTO_WORDS, CONTENT_TYPES, SLOT_IDS, fileProblem, isPhotoWidth, isSlotId, keysOf, photoKeyOf, photoPath, sniffPhoto, stripMetadata,
} from '../../../../domain/settings/sitePhotos'
import { isResponse, requireSitePhotosManager } from '../../../utils/auth'
import { limit } from '../../../utils/rateLimit'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../../utils/response'
import { readSlot } from '../../../utils/sitePhotos'
import { SITE_PHOTOS_ON, SITE_SETTINGS_ON } from '../../../utils/siteSettingsSwitch'

/** How many uploads and removals one member may make in an hour. */
export const FILE_CALLS_PER_HOUR = 120

const NO_STORE = { 'Cache-Control': 'no-store' }
const randomId = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  if (!SITE_SETTINGS_ON || !SITE_PHOTOS_ON) return errorResponse('Not found', 404)
  const env = context.env
  const authed = await requireSitePhotosManager(context.request, env)
  if (isResponse(authed)) return authed
  const counted = await limit(env, context.request, 'admin/site-photo-file', { perHour: FILE_CALLS_PER_HOUR, key: authed.member.id })
  if (!counted.ok) return errorResponse(counted.status === 429 ? PHOTO_WORDS.tooMany : counted.error, counted.status)

  const url = new URL(context.request.url)
  const slot = url.searchParams.get('slot')
  const width = Number(url.searchParams.get('width'))
  const given = url.searchParams.get('id')
  if (!isSlotId(slot)) return errorResponse(PHOTO_WORDS.slot, 400)
  if (!isPhotoWidth(width)) return errorResponse(PHOTO_WORDS.shape, 400)
  if (given !== null && !PHOTO_ID.test(given)) return errorResponse(PHOTO_WORDS.shape, 400)

  // A declared size over the limit is refused before the body is read.
  const declared = Number(context.request.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > 400 * 1024) return errorResponse(PHOTO_WORDS.big, 413)
  const bytes = new Uint8Array(await context.request.arrayBuffer())
  const problem = fileProblem(bytes, width)
  if (problem) return errorResponse(problem.problem, problem.status)

  const info = sniffPhoto(bytes)!
  const clean = stripMetadata(bytes, info.type)
  if (!clean) return errorResponse(PHOTO_WORDS.broken, 400)

  const id = given ?? randomId()
  if (given) {
    // Every size of one photo is of one type.
    const held = await env.CLUB_LOGOS.list({ prefix: `site-photos/${id}-` })
    const other = info.type === 'jpg' ? '.webp' : '.jpg'
    if (held.objects.some((o) => o.key.endsWith(other))) return errorResponse(PHOTO_WORDS.shape, 400)
  }
  await env.CLUB_LOGOS.put(photoKeyOf(id, width, info.type), clean, { httpMetadata: { contentType: CONTENT_TYPES[info.type] } })
  return jsonResponse({ id, width, type: info.type, path: photoPath(id, width, info.type) }, 200, NO_STORE)
}

export const onRequestDelete: PagesFunction<Env> = async (context) => {
  if (!SITE_SETTINGS_ON || !SITE_PHOTOS_ON) return errorResponse('Not found', 404)
  const env = context.env
  const authed = await requireSitePhotosManager(context.request, env)
  if (isResponse(authed)) return authed
  const counted = await limit(env, context.request, 'admin/site-photo-file', { perHour: FILE_CALLS_PER_HOUR, key: authed.member.id })
  if (!counted.ok) return errorResponse(counted.status === 429 ? PHOTO_WORDS.tooMany : counted.error, counted.status)

  const body = await parseBody(context.request, sitePhotoRemoveRequestSchema)
  if (body instanceof Response) return body
  if (!PHOTO_ID.test(body.id)) return errorResponse('That is not a picture kept on this site.', 400)

  // A photo a saved place names stays until a save stops using it.
  const used = new Set<string>()
  for (const slot of SLOT_IDS) for (const key of keysOf((await readSlot(env.DB, slot))?.value ?? null)) used.add(key)
  const held = await env.CLUB_LOGOS.list({ prefix: `site-photos/${body.id}-` })
  if (held.objects.some((o) => used.has(o.key))) return jsonResponse({ deleted: false }, 200, NO_STORE)
  for (const o of held.objects) await env.CLUB_LOGOS.delete(o.key)
  return jsonResponse({ deleted: held.objects.length > 0 }, 200, NO_STORE)
}
