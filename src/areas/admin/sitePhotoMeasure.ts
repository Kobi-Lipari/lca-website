// src/areas/admin/sitePhotoMeasure.ts
//
// How bright a photo is behind the words, for Admin's Site photos page (sitePhotos): the part of a small copy of the photo
// that the wide screen's frame and the phone's frame show at the chosen focus point, its lightest 5%, and the cover that
// keeps every colour of words at 5 to 1 over it (domain/settings/sitePhotos.ts holds the rules). Pure on pixel data, so it
// is tested without a browser; the page hands it what a canvas gives.
import { SITE_PHOTO_SLOTS, coverFor, coverRect, lightestLuminance, type SlotId } from '@domain/settings/sitePhotos'

export interface Pixels {
  data: ArrayLike<number>
  width: number
  height: number
}

/** The pixels of a window of `from`, as an RGBA run. */
function crop(from: Pixels, x: number, y: number, w: number, h: number): number[] {
  const x0 = Math.max(0, Math.floor(x))
  const y0 = Math.max(0, Math.floor(y))
  const x1 = Math.min(from.width, Math.max(x0 + 1, Math.ceil(x + w)))
  const y1 = Math.min(from.height, Math.max(y0 + 1, Math.ceil(y + h)))
  const out: number[] = []
  for (let row = y0; row < y1; row += 1) {
    for (let col = x0; col < x1; col += 1) {
      const at = (row * from.width + col) * 4
      out.push(from.data[at], from.data[at + 1], from.data[at + 2], from.data[at + 3])
    }
  }
  return out
}

/** The luminance of the lightest 5% of what each of the slot's frames shows, the lighter of the two. The whole frame is measured, which is more than the words need and so errs on the side of a darker cover. */
export function lightestBehindWords(slot: SlotId, pixels: Pixels, focusX: number, focusY: number): number {
  const s = SITE_PHOTO_SLOTS[slot]
  let lightest = 0
  for (const frame of [s.wide, s.phone]) {
    const r = coverRect(pixels.width, pixels.height, frame.width, frame.height, focusX, focusY)
    lightest = Math.max(lightest, lightestLuminance(crop(pixels, r.x, r.y, r.w, r.h)))
  }
  return lightest
}

/** The cover to store for a photo at a focus point. */
export function measuredCover(slot: SlotId, pixels: Pixels, focusX: number, focusY: number): number {
  return coverFor(lightestBehindWords(slot, pixels, focusX, focusY))
}
