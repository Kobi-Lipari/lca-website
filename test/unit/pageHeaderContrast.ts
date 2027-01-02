// test/unit/pageHeaderContrast.ts
//
// Measures the words of a page header over its photo and shade (switch pageHeaderPhotos), without a browser: the photo's own
// JPEG is decoded (jpeg-js, a pure JavaScript decoder; no test loads the image library of scripts/images.mjs) and cropped and softened the way the header draws it (cover, focus point, 3 percent zoom, a 1.4 pixel blur at 1280 pixels
// wide), the navy shade of src/lib/pageHeaderPhotos.ts is laid over it, and each line of words is measured against the pixels
// behind it, as the Home photo test does: the contrast at the 5th percentile of the pixels behind the line. The line boxes
// (where each line of words sits, its color, and the header's height at each width) are in fixtures/page-header-lines.json,
// read from the drawn pages.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import jpeg from 'jpeg-js'
import { HEADER_PHOTOS, SHADE_RGB, SOFTENING_PX_AT_1280, shadeAt, zoomOf, type HeaderPhotoPage } from '../../src/lib/pageHeaderPhotos'

export interface LineBox {
  kind: 'breadcrumb' | 'mark' | 'title' | 'subtitle'
  /** The word color, red, green, blue and alpha. */
  color: [number, number, number, number]
  /** Boxes as x, y, width and height from the header's top left corner, in pixels. */
  boxes: [number, number, number, number][]
}
export interface HeaderLines {
  height: number
  lines: LineBox[]
}
/** Pages of the About area whose words stand over About's one photo: their own line boxes, measured against it. */
export const ABOUT_WORDS = ['champions', 'board', 'bylaws', 'minutes'] as const
export type AboutWords = (typeof ABOUT_WORDS)[number]
export const LINES = JSON.parse(readFileSync(join(__dirname, 'fixtures/page-header-lines.json'), 'utf8')) as Record<HeaderPhotoPage | AboutWords, Record<string, HeaderLines>>

const ROOT = join(__dirname, '../..')
const lin = (c: number) => { const s = c / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 }
const lum = (r: number, g: number, b: number) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)

interface Raster { width: number; height: number; data: Float32Array }
const decoded = new Map<number, Raster>()

/** A hall photo's pixels (red, green, blue), read from its JPEG in src/assets (the file the header's WebP is made from). */
function slide(n: number): Raster {
  const hit = decoded.get(n)
  if (hit) return hit
  const img = jpeg.decode(readFileSync(join(ROOT, `src/assets/LCA_Slide_${n}.jpg`)), { useTArray: true, formatAsRGBA: true })
  const data = new Float32Array(img.width * img.height * 3)
  for (let i = 0, j = 0; i < img.data.length; i += 4, j += 3) { data[j] = img.data[i]; data[j + 1] = img.data[i + 1]; data[j + 2] = img.data[i + 2] }
  const r = { width: img.width, height: img.height, data }
  decoded.set(n, r)
  return r
}

/** The raster cut to 1 / `f` of its size by averaging each f by f block. */
function shrink(src: Raster, f: number): Raster {
  if (f <= 1) return src
  const width = Math.floor(src.width / f), height = Math.floor(src.height / f)
  const data = new Float32Array(width * height * 3)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) for (let c = 0; c < 3; c++) {
    let sum = 0
    for (let dy = 0; dy < f; dy++) for (let dx = 0; dx < f; dx++) sum += src.data[((y * f + dy) * src.width + x * f + dx) * 3 + c]
    data[(y * width + x) * 3 + c] = sum / (f * f)
  }
  return { width, height, data }
}

/** A gaussian blur of `sigma` pixels, edges held. */
function blur(src: Raster, sigma: number): Raster {
  const radius = Math.max(1, Math.ceil(sigma * 3))
  const k = Array.from({ length: radius * 2 + 1 }, (_, i) => Math.exp(-((i - radius) ** 2) / (2 * sigma * sigma)))
  const total = k.reduce((a, b) => a + b, 0)
  const pass = (from: Float32Array, horizontal: boolean): Float32Array => {
    const out = new Float32Array(from.length)
    for (let y = 0; y < src.height; y++) for (let x = 0; x < src.width; x++) for (let c = 0; c < 3; c++) {
      let sum = 0
      for (let i = -radius; i <= radius; i++) {
        const xx = horizontal ? Math.min(src.width - 1, Math.max(0, x + i)) : x
        const yy = horizontal ? y : Math.min(src.height - 1, Math.max(0, y + i))
        sum += from[(yy * src.width + xx) * 3 + c] * k[i + radius]
      }
      out[(y * src.width + x) * 3 + c] = sum / total
    }
    return out
  }
  return { width: src.width, height: src.height, data: pass(pass(src.data, true), false) }
}

/** The photo as the header shows it at `width` pixels wide and `height` tall: object-fit cover at the page's focus point, drawn 3 percent larger from that point, then softened. */
export function drawnPhoto(page: HeaderPhotoPage, width: number, height: number): Raster {
  const s = HEADER_PHOTOS[page]
  const full = slide(s.slide)
  const cover = Math.max(width / full.width, height / full.height)
  const zoom = zoomOf(page)
  const scale = cover * zoom
  const src = shrink(full, Math.max(1, Math.floor(1 / scale)))
  const k = full.width / src.width
  const ox = (width * s.focusX) / 100, oy = (height * s.focusY) / 100
  const x0 = (width - full.width * cover) * (s.focusX / 100), y0 = (height - full.height * cover) * (s.focusY / 100)
  const out = new Float32Array(width * height * 3)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    // Where this output pixel's center lies in the shrunken photo (the inverse of the draw above).
    const u = (((x + 0.5 - ox) / zoom + ox - x0) / cover) / k - 0.5
    const v = (((y + 0.5 - oy) / zoom + oy - y0) / cover) / k - 0.5
    const iu = Math.min(src.width - 1, Math.max(0, u)), iv = Math.min(src.height - 1, Math.max(0, v))
    const u0 = Math.floor(iu), v0 = Math.floor(iv), u1 = Math.min(src.width - 1, u0 + 1), v1 = Math.min(src.height - 1, v0 + 1)
    const fu = iu - u0, fv = iv - v0
    for (let c = 0; c < 3; c++) {
      const a = src.data[(v0 * src.width + u0) * 3 + c], b = src.data[(v0 * src.width + u1) * 3 + c]
      const d = src.data[(v1 * src.width + u0) * 3 + c], e = src.data[(v1 * src.width + u1) * 3 + c]
      out[(y * width + x) * 3 + c] = (a * (1 - fu) + b * fu) * (1 - fv) + (d * (1 - fu) + e * fu) * fv
    }
  }
  return blur({ width, height, data: out }, Math.max(0.3, (SOFTENING_PX_AT_1280 * width) / 1280))
}

export interface LineResult {
  kind: LineBox['kind']
  /** The contrast at the 5th percentile of the pixels behind the line, to 1. */
  worst5: number
  /** The weakest pixel's contrast, to 1. */
  worstPixel: number
}

/** Every line of one page at one width, over the photo and the shade the config draws. */
export function measureHeader(page: HeaderPhotoPage, width: number, words: HeaderPhotoPage | AboutWords = page): LineResult[] {
  const header = LINES[words][String(width)]
  const w = width, h = Math.round(header.height)
  const px = drawnPhoto(page, w, h).data
  const navy = SHADE_RGB.split(',').map(Number)
  return header.lines.map((line) => {
    const ratios: number[] = []
    const [tr, tg, tb, ta] = line.color
    for (const [bx, by, bw, bh] of line.boxes) {
      for (let y = Math.max(0, by); y < Math.min(h, by + bh); y++) {
        for (let x = Math.max(0, bx); x < Math.min(w, bx + bw); x++) {
          const a = shadeAt(page, width, x + 0.5)
          const o = (y * w + x) * 3
          const r = px[o] * (1 - a) + navy[0] * a, g = px[o + 1] * (1 - a) + navy[1] * a, b = px[o + 2] * (1 - a) + navy[2] * a
          const back = lum(r, g, b)
          const text = lum(tr * ta + r * (1 - ta), tg * ta + g * (1 - ta), tb * ta + b * (1 - ta))
          ratios.push((Math.max(text, back) + 0.05) / (Math.min(text, back) + 0.05))
        }
      }
    }
    ratios.sort((p, q) => p - q)
    return { kind: line.kind, worst5: ratios[Math.floor(ratios.length * 0.05)], worstPixel: ratios[0] }
  })
}
