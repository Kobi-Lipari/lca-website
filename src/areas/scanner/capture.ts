// src/areas/scanner/capture.ts
//
// What the corner check and the photo check work out, in the browser, before
// anything is sent (WS15 part 1):
//
// - the four corners of the move grid, as fractions of the photo, moved by
//   dragging, by the arrow keys or by a tap on the corner and then the spot;
// - the photo straightened from those corners onto a flat sheet, with the
//   photo as taken whenever that cannot be done (no canvas, a photo the
//   browser cannot open, corners that do not make a sheet);
// - whether the photo looks blurry or dark, read from a small grey copy:
//   the light it has on average, and how sharp its edges are (the spread of
//   a Laplacian over it). The limits are kept low on purpose, since a
//   photo that passes wrongly is still read and checked, and one that
//   fails wrongly only asks "Retake?" with Use it anyway beside it.
//
// The geometry is plain functions, tested on their own; the two that need
// a canvas take a Blob and never throw.

/** A point on the photo, as fractions of its width and height (0 to 1). */
export interface Point {
  x: number
  y: number
}

/** The grid's corners in order: top left, top right, bottom right, bottom left. */
export type Corners = readonly [Point, Point, Point, Point]

/** Each corner's name, in the order of Corners. */
export const CORNER_NAMES = ['Top left', 'Top right', 'Bottom right', 'Bottom left'] as const

/** Untouched, the corners are the photo's own, so a photo nobody adjusts is sent as taken. */
export const FULL_FRAME: Corners = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
]

/** An arrow key moves a corner by 1 per cent of the photo; with Shift, by 5. */
export const KEY_STEP = 0.01
export const BIG_KEY_STEP = 0.05

/** The long edge a straightened photo is drawn at: the edge the reading works at (downscaleImage's). */
export const STRAIGHT_EDGE = 1568

/** The long edge the photo is read at before straightening, so a 12 megapixel photo is not held whole. */
const SOURCE_EDGE = 2400

/** The long edge of the grey copy the photo check reads. */
const CHECK_EDGE = 800

/** Below this average light (0 to 255) a photo is too dark to read. */
export const DARK_BELOW = 45

/** Below this spread of edges a photo is too blurry to read. */
export const BLURRY_BELOW = 30

const clamp = (n: number) => Math.min(1, Math.max(0, n))

export function clampPoint(p: Point): Point {
  return { x: clamp(p.x), y: clamp(p.y) }
}

/** The corners with one of them moved, kept on the photo. */
export function moveCorner(corners: Corners, index: number, to: Point): Corners {
  const next = [...corners] as [Point, Point, Point, Point]
  next[index] = clampPoint(to)
  return next
}

/** Where an arrow key moves a point, or null for any other key. */
export function nudge(p: Point, key: string, big = false): Point | null {
  const step = big ? BIG_KEY_STEP : KEY_STEP
  switch (key) {
    case 'ArrowLeft':
      return clampPoint({ x: p.x - step, y: p.y })
    case 'ArrowRight':
      return clampPoint({ x: p.x + step, y: p.y })
    case 'ArrowUp':
      return clampPoint({ x: p.x, y: p.y - step })
    case 'ArrowDown':
      return clampPoint({ x: p.x, y: p.y + step })
    default:
      return null
  }
}

/** The point a pointer is at, as fractions of a box on the screen, kept on the photo. */
export function pointIn(box: { left: number; top: number; width: number; height: number }, clientX: number, clientY: number): Point {
  if (box.width <= 0 || box.height <= 0) return { x: 0, y: 0 }
  return clampPoint({ x: (clientX - box.left) / box.width, y: (clientY - box.top) / box.height })
}

/** A corner's place in words, for the screen reader: "38 per cent across, 12 per cent down". */
export function placeWords(p: Point): string {
  return `${Math.round(p.x * 100)} per cent across, ${Math.round(p.y * 100)} per cent down`
}

/** True when the corners are the photo's own, so there is nothing to straighten. */
export function isFullFrame(corners: Corners, within = 0.005): boolean {
  return corners.every((c, i) => Math.abs(c.x - FULL_FRAME[i].x) <= within && Math.abs(c.y - FULL_FRAME[i].y) <= within)
}

/** True when the four corners, in order, make a sheet: a convex shape turning one way, with some size. */
export function makesASheet(corners: Corners): boolean {
  let sign = 0
  for (let i = 0; i < 4; i++) {
    const a = corners[i]
    const b = corners[(i + 1) % 4]
    const c = corners[(i + 2) % 4]
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)
    if (Math.abs(cross) < 1e-4) return false
    const s = Math.sign(cross)
    if (sign !== 0 && s !== sign) return false
    sign = s
  }
  return true
}

/**
 * The 3 by 3 projective map (row by row, the last entry 1) that takes each
 * of four points `from` to the matching point `to`, or null when the points
 * do not fix one.
 */
export function homography(from: readonly Point[], to: readonly Point[]): number[] | null {
  if (from.length !== 4 || to.length !== 4) return null
  const a: number[][] = []
  for (let i = 0; i < 4; i++) {
    const { x: u, y: v } = from[i]
    const { x, y } = to[i]
    a.push([u, v, 1, 0, 0, 0, -u * x, -v * x, x])
    a.push([0, 0, 0, u, v, 1, -u * y, -v * y, y])
  }
  // Gaussian elimination with partial pivoting on the 8 by 9 system.
  for (let col = 0; col < 8; col++) {
    let pivot = col
    for (let row = col + 1; row < 8; row++) if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row
    if (Math.abs(a[pivot][col]) < 1e-12) return null
    ;[a[col], a[pivot]] = [a[pivot], a[col]]
    for (let row = 0; row < 8; row++) {
      if (row === col) continue
      const f = a[row][col] / a[col][col]
      for (let k = col; k < 9; k++) a[row][k] -= f * a[col][k]
    }
  }
  const h = a.map((row, i) => row[8] / row[i])
  return [...h, 1]
}

/** Where the map takes a point. */
export function project(h: readonly number[], x: number, y: number): Point {
  const w = h[6] * x + h[7] * y + h[8]
  return { x: (h[0] * x + h[1] * y + h[2]) / w, y: (h[3] * x + h[4] * y + h[5]) / w }
}

/** The size of the flat sheet: the longer of each pair of opposite edges, in pixels, its long edge at most maxEdge. */
export function straightSize(corners: readonly Point[], maxEdge = STRAIGHT_EDGE): { width: number; height: number } {
  const d = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y)
  const width = Math.max(d(corners[0], corners[1]), d(corners[3], corners[2]))
  const height = Math.max(d(corners[0], corners[3]), d(corners[1], corners[2]))
  const scale = Math.min(1, maxEdge / Math.max(width, height, 1))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

/** The photo drawn on a canvas, its long edge at most `edge`, with its pixels. */
async function pixelsOf(photo: Blob, edge: number): Promise<{ data: ImageData; width: number; height: number }> {
  const bitmap = await createImageBitmap(photo)
  const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('No canvas here')
  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close?.()
  return { data: ctx.getImageData(0, 0, width, height), width, height }
}

/**
 * The photo straightened from its corners onto a flat sheet, as a JPEG, or
 * the photo as taken when the corners are its own, do not make a sheet, or
 * the browser cannot do it.
 */
export async function straighten(photo: Blob, corners: Corners, maxEdge = STRAIGHT_EDGE): Promise<Blob> {
  if (isFullFrame(corners) || !makesASheet(corners)) return photo
  try {
    const { data: src, width: sw, height: sh } = await pixelsOf(photo, SOURCE_EDGE)
    const at = corners.map((c) => ({ x: c.x * (sw - 1), y: c.y * (sh - 1) }))
    const { width, height } = straightSize(at, maxEdge)
    const sheet = [
      { x: 0, y: 0 },
      { x: width - 1, y: 0 },
      { x: width - 1, y: height - 1 },
      { x: 0, y: height - 1 },
    ]
    const h = homography(sheet, at)
    if (!h) return photo
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return photo
    const out = ctx.createImageData(width, height)
    const s = src.data
    const o = out.data
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const p = project(h, x, y)
        const x0 = Math.min(sw - 2, Math.max(0, Math.floor(p.x)))
        const y0 = Math.min(sh - 2, Math.max(0, Math.floor(p.y)))
        const fx = Math.min(1, Math.max(0, p.x - x0))
        const fy = Math.min(1, Math.max(0, p.y - y0))
        const i00 = (y0 * sw + x0) * 4
        const i10 = i00 + 4
        const i01 = i00 + sw * 4
        const i11 = i01 + 4
        const j = (y * width + x) * 4
        for (let k = 0; k < 3; k++) {
          const top = s[i00 + k] * (1 - fx) + s[i10 + k] * fx
          const bottom = s[i01 + k] * (1 - fx) + s[i11 + k] * fx
          o[j + k] = top * (1 - fy) + bottom * fy
        }
        o[j + 3] = 255
      }
    }
    ctx.putImageData(out, 0, 0)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9))
    return blob ?? photo
  } catch {
    return photo
  }
}

export type PhotoVerdict = 'ok' | 'blurry' | 'dark'

export interface PhotoQuality {
  /** The average light, 0 to 255. */
  brightness: number
  /** The spread of a Laplacian over the photo: low for a blurry one. */
  sharpness: number
  verdict: PhotoVerdict
}

/** Reads a grey photo, one value 0 to 255 for each pixel, row by row. */
export function judgePhoto(grey: ArrayLike<number>, width: number, height: number): PhotoQuality {
  let sum = 0
  for (let i = 0; i < width * height; i++) sum += grey[i]
  const brightness = width * height > 0 ? sum / (width * height) : 0
  let n = 0
  let mean = 0
  let m2 = 0
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x
      const lap = grey[i - 1] + grey[i + 1] + grey[i - width] + grey[i + width] - 4 * grey[i]
      n++
      const delta = lap - mean
      mean += delta / n
      m2 += delta * (lap - mean)
    }
  }
  const sharpness = n > 1 ? m2 / (n - 1) : 0
  const verdict: PhotoVerdict = brightness < DARK_BELOW ? 'dark' : sharpness < BLURRY_BELOW ? 'blurry' : 'ok'
  return { brightness, sharpness, verdict }
}

/** Whether a photo looks blurry or dark; 'ok' whenever the browser cannot tell, so the check never stops a photo by itself. */
export async function checkPhoto(photo: Blob): Promise<PhotoVerdict> {
  try {
    const { data, width, height } = await pixelsOf(photo, CHECK_EDGE)
    const grey = new Uint8ClampedArray(width * height)
    for (let i = 0, j = 0; i < grey.length; i++, j += 4) {
      grey[i] = 0.299 * data.data[j] + 0.587 * data.data[j + 1] + 0.114 * data.data[j + 2]
    }
    return judgePhoto(grey, width, height).verdict
  } catch {
    return 'ok'
  }
}

/** True for a file the browser calls a picture. A HEIC photo some browsers cannot open is caught when it fails to show. */
export function looksLikeAPhoto(file: Blob): boolean {
  return file.type === '' || file.type.startsWith('image/')
}
