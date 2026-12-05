// functions/utils/mail/pictures.ts
//
// Pictures in a newsletter letter on the server (domain/mail/letterPictures.ts
// holds the rules): the site's own address the cleaner lets pictures in from
// while MAIL_PICTURES_ON is set, the checks of an upload, and where a picture
// is kept. A picture lives in the site's own bucket, CLUB_LOGOS, under
// letters/<name>, its name 32 random hex characters and ".jpg", made here and
// never taken from the request, and it is never deleted: an email already
// sent goes on showing it. Its bytes are never logged.
import { LETTER_PICTURE_MAX_BYTES, LETTER_PICTURE_MAX_HEIGHT, LETTER_PICTURE_MAX_WIDTH, jpegSize, pictureSrc } from '../../../domain/mail/letterPictures'
import { resolveSiteUrl, type SiteEnv } from '../site'
import { MAIL_PICTURES_ON } from './switches'

/** The site's own address, for the cleaner to let pictures in from, while pictures are switched on; otherwise none. */
export function pictureOriginFor(env: SiteEnv): string | undefined {
  return MAIL_PICTURES_ON ? resolveSiteUrl(env) : undefined
}

/** The bucket key a picture is kept under. */
export const pictureKey = (name: string) => `letters/${name}`

/** What is wrong with an upload, each with the status and the words the page shows. */
export const PICTURE_PROBLEMS = {
  notJpeg: { status: 400, error: 'Choose a JPEG, PNG or WebP picture.' },
  empty: { status: 400, error: 'The picture was empty. Choose it again.' },
  tooLarge: { status: 413, error: 'This picture is too large. Choose a smaller one.' },
  tooWide: { status: 400, error: `This picture is wider than ${LETTER_PICTURE_MAX_WIDTH} pixels. Choose it again so the page can shrink it.` },
  tooTall: { status: 400, error: `This picture is taller than ${LETTER_PICTURE_MAX_HEIGHT.toLocaleString('en-US')} pixels. Choose a shorter one.` },
} as const

export type PictureProblem = keyof typeof PICTURE_PROBLEMS

/**
 * The upload's bytes and size, or what is wrong with it, each checked before anything is stored: a JPEG content type;
 * a stated length over LETTER_PICTURE_MAX_BYTES, before a byte of the body is read; an empty body; a body over the
 * limit; bytes that do not open as a JPEG or reach a frame header; wider than 600 or taller than 2,400 pixels.
 */
export async function readPicture(request: Request): Promise<{ body: ArrayBuffer; width: number; height: number } | { problem: PictureProblem }> {
  const type = (request.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
  if (type !== 'image/jpeg') return { problem: 'notJpeg' }
  const stated = Number(request.headers.get('content-length') ?? '')
  if (Number.isFinite(stated) && stated > LETTER_PICTURE_MAX_BYTES) return { problem: 'tooLarge' }
  const body = await request.arrayBuffer()
  if (body.byteLength === 0) return { problem: 'empty' }
  if (body.byteLength > LETTER_PICTURE_MAX_BYTES) return { problem: 'tooLarge' }
  const size = jpegSize(new Uint8Array(body))
  if (size === null) return { problem: 'notJpeg' }
  if (size.width > LETTER_PICTURE_MAX_WIDTH) return { problem: 'tooWide' }
  if (size.height > LETTER_PICTURE_MAX_HEIGHT) return { problem: 'tooTall' }
  return { body, ...size }
}

/** A new picture's name: 32 random hex characters and ".jpg". */
export function newPictureName(): string {
  return `${crypto.randomUUID().replace(/-/g, '')}.jpg`
}

/** Keeps a picture in the bucket under a new name and answers its address on the site. */
export async function storePicture(env: SiteEnv & { CLUB_LOGOS: R2Bucket }, body: ArrayBuffer): Promise<{ name: string; src: string }> {
  const name = newPictureName()
  await env.CLUB_LOGOS.put(pictureKey(name), body, { httpMetadata: { contentType: 'image/jpeg', cacheControl: 'public, max-age=31536000, immutable' } })
  return { name, src: pictureSrc(resolveSiteUrl(env), name) }
}
