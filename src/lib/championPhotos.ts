// src/lib/championPhotos.ts
//
// The sized copies of the champions' photographs. A photograph at
// /champions/photos/<name>.jpg has four WebP copies beside it that
// scripts/images.mjs (node scripts/images.mjs champions) writes, cut to the
// boxes the pages draw it in: <name>-64x80.webp and <name>-128x160.webp for
// the 64 by 80 thumbnail of the lists, <name>-160x208.webp and
// <name>-320x416.webp for the 160 by 208 photo of the reigning champion's
// card. The full-size file stays at its own address, which is what the data
// holds. A photograph at any other address has no copies and is drawn as it
// is.

export type ChampionPhotoSize = 'thumb' | 'lead'

/** The boxes, in CSS pixels, and the density-2 copy of each. */
const BOXES: Record<ChampionPhotoSize, { width: number; height: number; width2: number; height2: number }> = {
  thumb: { width: 64, height: 80, width2: 128, height2: 160 },
  lead: { width: 160, height: 208, width2: 320, height2: 416 },
}

const PHOTO = /^(\/champions\/photos\/(?:state|scholastic)-[^/]+)\.jpg$/

/** The img attributes for a photograph at a size: its smallest copy, the srcset of both, and the sizes. Null when it has no copies. */
export function championPhotoSet(url: string, size: ChampionPhotoSize): { src: string; srcSet: string; sizes: string } | null {
  const m = PHOTO.exec(url)
  if (!m) return null
  const b = BOXES[size]
  const one = `${m[1]}-${b.width}x${b.height}.webp`
  const two = `${m[1]}-${b.width2}x${b.height2}.webp`
  return { src: one, srcSet: `${one} ${b.width}w, ${two} ${b.width2}w`, sizes: `${b.width}px` }
}
