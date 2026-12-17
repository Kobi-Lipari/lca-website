// src/areas/admin/sponsorLogoFile.ts
//
// Gets a picked file ready to be sent as a sponsor's logo (Admin, Site settings, Sponsors): the same checks the server
// makes (domain/settings/sponsorLogo.ts: PNG, JPEG or WebP read from the file's own bytes, at most 2 MB, at least 200
// pixels wide), then a shrink to at most 600 pixels wide, keeping the shape and the transparency of a PNG or WebP. The
// server checks again; this only spares a person a wait and says what is wrong in words.
import {
  LOGO_CONTENT_TYPES, LOGO_MAX_BYTES, LOGO_MAX_WIDTH, LOGO_MIN_WIDTH, LOGO_WORDS, sniffLogo,
} from '@domain/settings/sponsorLogo'

/** Shrinks a picture to `width` pixels wide in its own type, through a canvas. */
async function shrink(file: Blob, type: keyof typeof LOGO_CONTENT_TYPES, width: number, height: number): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const scale = LOGO_MAX_WIDTH / width
  const canvas = document.createElement('canvas')
  canvas.width = LOGO_MAX_WIDTH
  canvas.height = Math.max(1, Math.round(height * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error(LOGO_WORDS.broken)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error(LOGO_WORDS.broken))), LOGO_CONTENT_TYPES[type], 0.9)
  })
}

/** The file to send, or an Error whose message is the words to show. */
export async function prepareLogoFile(file: File): Promise<Blob> {
  if (file.size === 0) throw new Error(LOGO_WORDS.empty)
  if (file.size > LOGO_MAX_BYTES) throw new Error(LOGO_WORDS.big)
  const info = sniffLogo(new Uint8Array(await file.arrayBuffer()))
  if (!info) throw new Error(LOGO_WORDS.type)
  if (info.width < LOGO_MIN_WIDTH) throw new Error(LOGO_WORDS.small(info.width))
  if (info.width <= LOGO_MAX_WIDTH) return file
  let smaller: Blob
  try {
    smaller = await shrink(file, info.type, info.width, info.height)
  } catch {
    throw new Error(LOGO_WORDS.broken)
  }
  // A browser that cannot write WebP gives a PNG instead; the server reads the bytes, so either is fine.
  if (smaller.size > LOGO_MAX_BYTES) throw new Error(LOGO_WORDS.big)
  return smaller
}
