// src/areas/admin/sitePhotoFile.ts
//
// Gets a chosen file ready to be a site photo (Admin, Site photos): the same checks the server makes where the browser can
// make them (a JPEG, PNG or WebP read from the file's own bytes, up to 12 MB, at least the place's width), then the three
// sizes, each drawn through a canvas (which drops camera and place details and turns a phone's rotation into the picture
// itself) and written as WebP where the browser can write it, JPEG where it cannot, with the quality lowered in steps until
// each is within the budget. The server checks again and takes metadata out again; this spares a person a wait and says what
// is wrong in words.
//
// Privacy softening is baked in here: each size is drawn blurred (blurFor, scaled with the size's width) before it is encoded, so
// the sharp picture is never sent and never stored on the site; the original stays on the admin's own computer. The blur is the
// canvas filter where the browser has one, and a draw at a fraction of the size and back up where it does not (Safari before 18).
import {
  PHOTO_FILE_MAX_BYTES, PHOTO_FILE_TARGET_BYTES, PHOTO_SOURCE_MAX_BYTES, PHOTO_WIDTHS, PHOTO_WORDS, blurFor, type PhotoType, type PhotoWidth, type Softening,
} from '@domain/settings/sitePhotos'
import type { Pixels } from '@/areas/admin/sitePhotoMeasure'

export interface PreparedPhoto {
  type: PhotoType
  /** The widest size's own width and height. */
  width: number
  height: number
  files: Array<{ width: PhotoWidth; blob: Blob }>
}

const QUALITIES = [0.82, 0.74, 0.66, 0.58, 0.5]

/** The kinds a person may choose, read from the first bytes. */
function chosenKind(b: Uint8Array): boolean {
  const jpeg = b[0] === 0xff && b[1] === 0xd8
  const png = b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47
  const webp = String.fromCharCode(...b.subarray(0, 4)) === 'RIFF' && String.fromCharCode(...b.subarray(8, 12)) === 'WEBP'
  return jpeg || png || webp
}

function encode(canvas: HTMLCanvasElement, type: 'image/webp' | 'image/jpeg', quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality))
}

/** The smallest blur, in pixels, that the browser's canvas filter really draws; a smaller one is drawn on a larger canvas (drawSoftened). */
const MIN_FILTER_SIGMA = 1.2

/** How a blur is drawn: with the canvas filter when the browser has one, and by drawing small and back up when it has not. */
export function hasCanvasFilter(ctx: CanvasRenderingContext2D): boolean {
  return 'filter' in ctx
}

/**
 * Draws the picture onto the canvas at its size, blurred by `sigma` pixels. The picture is drawn a little larger than the canvas, by
 * three times the blur on every side, so the blur does not pull in the empty edge and leave a pale rim.
 */
export function drawSoftened(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, bitmap: ImageBitmap, sigma: number): void {
  const { width, height } = canvas
  ctx.imageSmoothingQuality = 'high'
  if (sigma <= 0) {
    ctx.drawImage(bitmap, 0, 0, width, height)
    return
  }
  const pad = Math.ceil(sigma * 3)
  const dw = width + pad * 2
  const dh = height + pad * 2
  if (hasCanvasFilter(ctx)) {
    // The browser's canvas blur does nothing under about a pixel (Chromium draws a blur of 0.7 pixels as no blur at all), and the
    // smallest stored size gets under that at Light. So a blur that small is drawn on a canvas made larger, where it is wide enough to
    // work, and that canvas is drawn back down to the size of the file.
    const scale = sigma < MIN_FILTER_SIGMA ? Math.ceil(MIN_FILTER_SIGMA / sigma) : 1
    if (scale === 1) {
      ctx.filter = `blur(${sigma}px)`
      ctx.drawImage(bitmap, -pad, -pad, dw, dh)
      ctx.filter = 'none'
      return
    }
    const big = document.createElement('canvas')
    big.width = width * scale
    big.height = height * scale
    const bctx = big.getContext('2d')
    if (!bctx) throw new Error(PHOTO_WORDS.broken)
    bctx.imageSmoothingQuality = 'high'
    bctx.filter = `blur(${sigma * scale}px)`
    bctx.drawImage(bitmap, -pad * scale, -pad * scale, dw * scale, dh * scale)
    ctx.drawImage(big, 0, 0, big.width, big.height, 0, 0, width, height)
    return
  }
  // No canvas filter: draw at a fraction of the size, which loses the detail a blur of that size would, and back up smoothly.
  const k = Math.max(2, Math.round(sigma * 1.6))
  const small = document.createElement('canvas')
  small.width = Math.max(1, Math.ceil(width / k))
  small.height = Math.max(1, Math.ceil(height / k))
  const sctx = small.getContext('2d')
  if (!sctx) throw new Error(PHOTO_WORDS.broken)
  sctx.imageSmoothingQuality = 'high'
  sctx.drawImage(bitmap, (-pad * small.width) / width, (-pad * small.height) / height, (dw * small.width) / width, (dh * small.height) / height)
  ctx.drawImage(small, 0, 0, small.width, small.height, 0, 0, width, height)
}

/** One size, in the type this browser can write, as small as the quality steps need to be. */
async function oneSize(bitmap: ImageBitmap, width: number, want: PhotoType | null, level: Softening): Promise<{ blob: Blob; type: PhotoType }> {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = Math.max(1, Math.round((bitmap.height * width) / bitmap.width))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error(PHOTO_WORDS.broken)
  drawSoftened(canvas, ctx, bitmap, blurFor(level, width))
  let type: PhotoType = want ?? 'webp'
  let last: Blob | null = null
  for (const q of QUALITIES) {
    let blob = await encode(canvas, type === 'webp' ? 'image/webp' : 'image/jpeg', q)
    // A browser that cannot write WebP gives a PNG instead: write JPEG from then on, for every size.
    if (blob && type === 'webp' && blob.type !== 'image/webp') {
      if (want === 'webp') throw new Error(PHOTO_WORDS.broken)
      type = 'jpg'
      blob = await encode(canvas, 'image/jpeg', q)
    }
    if (!blob) throw new Error(PHOTO_WORDS.broken)
    last = blob
    if (blob.size <= PHOTO_FILE_TARGET_BYTES) break
  }
  if (!last || last.size > PHOTO_FILE_MAX_BYTES) throw new Error(PHOTO_WORDS.big)
  return { blob: last, type }
}

/** The three sizes of a chosen file at a softening level, or an Error whose message is the words to show. The chosen file itself goes nowhere. */
export async function preparePhotoFile(file: File, minWidth: number, level: Softening = 'none'): Promise<PreparedPhoto> {
  if (file.size === 0) throw new Error(PHOTO_WORDS.empty)
  if (file.size > PHOTO_SOURCE_MAX_BYTES) throw new Error('That picture is over 12 MB. Choose a smaller one.')
  if (!chosenKind(new Uint8Array(await file.slice(0, 16).arrayBuffer()))) throw new Error(PHOTO_WORDS.type)
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new Error(PHOTO_WORDS.broken)
  }
  try {
    if (bitmap.width < minWidth) throw new Error(PHOTO_WORDS.small(minWidth))
    const files: PreparedPhoto['files'] = []
    let type: PhotoType | null = null
    for (const width of PHOTO_WIDTHS) {
      const made = await oneSize(bitmap, width, type, level)
      type = made.type
      files.push({ width, blob: made.blob })
    }
    return { type: type ?? 'webp', width: PHOTO_WIDTHS[PHOTO_WIDTHS.length - 1], height: Math.round((bitmap.height * PHOTO_WIDTHS[PHOTO_WIDTHS.length - 1]) / bitmap.width), files }
  } finally {
    bitmap.close()
  }
}

/** A small copy (about 320 pixels wide) of a stored photo, as pixels, for measuring. The stored file is the site's own, so reading it is allowed. */
export async function loadPixels(url: string, wide = 320): Promise<Pixels> {
  const img = new Image()
  img.decoding = 'async'
  img.src = url
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = wide
  canvas.height = Math.max(1, Math.round((img.naturalHeight * wide) / img.naturalWidth))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error(PHOTO_WORDS.broken)
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height)
  return { data: data.data, width: data.width, height: data.height }
}

/** A small copy (about 320 pixels wide) of a picture in memory, as pixels, for measuring: what is measured is the file that will be stored. */
export async function pixelsOfBlob(blob: Blob, wide = 320): Promise<Pixels> {
  const bitmap = await createImageBitmap(blob)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = wide
    canvas.height = Math.max(1, Math.round((bitmap.height * wide) / bitmap.width))
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw new Error(PHOTO_WORDS.broken)
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height)
    return { data: data.data, width: data.width, height: data.height }
  } finally {
    bitmap.close()
  }
}
