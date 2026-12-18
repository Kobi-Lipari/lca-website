// domain/settings/sitePhotos.ts
//
// Site photos (sitePhotos): the pictures an admin can choose for named places on the site without a code change. Pure, and
// shared by the admin routes, the public routes, the admin page and the page that draws a photo, so a photo the page lets
// through is one the server lets through.
//
// A SLOT is a named place with one job (the home page's top). Each slot keeps up to MAX photos in a list, one row of
// site_settings under "photos.<slot>", saved whole. A photo is stored in three widths in the club logos' bucket under
// site-photos/<id>-<width>.<webp or jpg>. The browser makes the sizes, measures how bright the photo is behind the words
// and sends them; the server reads every file's own bytes, takes out the camera and place details, and refuses anything
// else. Nothing here imports anything.

/** The slots. A new place is one entry here, plus the component that draws it. */
export const SITE_PHOTO_SLOTS = {
  homeTop: {
    id: 'homeTop',
    name: 'Home page top',
    where: 'Behind the headline and the search box at the top of the home page.',
    /** A photo behind words: drawn with empty alt text and hidden from a screen reader. */
    decorative: true,
    maxPhotos: 5,
    /** The crops the preview draws, in pixels: a wide screen and a phone. */
    wide: { width: 1280, height: 560 },
    phone: { width: 390, height: 330 },
    /** The least width a source photo needs. */
    minWidth: 1600,
    recommended: 'Wide (landscape), at least 1600 pixels across, JPEG, PNG or WebP, up to 12 MB.',
  },
} as const

export type SlotId = keyof typeof SITE_PHOTO_SLOTS
export const SLOT_IDS = Object.keys(SITE_PHOTO_SLOTS) as SlotId[]
export const isSlotId = (value: unknown): value is SlotId => typeof value === 'string' && (SLOT_IDS as string[]).includes(value)

/** The widths each photo is kept in, narrowest first. */
export const PHOTO_WIDTHS = [640, 1024, 1600] as const
export type PhotoWidth = (typeof PHOTO_WIDTHS)[number]
export const isPhotoWidth = (value: unknown): value is PhotoWidth => (PHOTO_WIDTHS as readonly unknown[]).includes(value)

export type PhotoType = 'webp' | 'jpg'

/** The largest one stored size, in bytes: the three sizes of a photo are at most 1.2 MB together. */
export const PHOTO_FILE_MAX_BYTES = 400 * 1024
/** What the browser aims each size at; a size over it has its quality lowered in steps. */
export const PHOTO_FILE_TARGET_BYTES = 200 * 1024
/** The largest file an admin may choose, before the browser shrinks it. */
export const PHOTO_SOURCE_MAX_BYTES = 12 * 1024 * 1024

export const ALT_MAX = 200
export const NOTE_MAX = 200

/**
 * Privacy softening: a blur baked into the stored sizes at upload, so the sharp picture never reaches the site (the original stays
 * on the admin's own computer). The blur is given in CSS pixels at the width the picture is shown at, 1280, and scaled with each
 * stored size so a face is equally soft at 640, 1024 and 1600.
 */
export type Softening = 'none' | 'light' | 'medium'
export const SOFTENINGS: readonly Softening[] = ['none', 'light', 'medium']
export const SOFTENING_BLUR: Record<Softening, number> = { none: 0, light: 1.4, medium: 4.2 }
export const SOFTENING_WIDTH = 1280
export const SOFTENING_WORDS: Record<Softening, string> = { none: 'None', light: 'Light', medium: 'Medium' }
export const isSoftening = (value: unknown): value is Softening => typeof value === 'string' && (SOFTENINGS as readonly string[]).includes(value)
/** The blur radius for one stored size, in pixels of that size. */
export const blurFor = (level: Softening, width: number): number => Math.round(((SOFTENING_BLUR[level] * width) / SOFTENING_WIDTH) * 100) / 100
/** The level a photo starts at: Light when it shows people, none when it does not. */
export const defaultSoftening = (peopleShown: boolean): Softening => (peopleShown ? 'light' : 'none')
/** Whether a level is allowed for a photo: a photo that shows people is softened at least a little, and nobody may override that. */
export const softeningAllowed = (level: Softening, peopleShown: boolean): boolean => !peopleShown || level !== 'none'

/** The key of a slot's row in site_settings and the label its log rows carry. */
export const photosKey = (slot: SlotId): string => `photos.${slot}`
export const SITE_PHOTOS_LABEL = 'Site photos'
export const SITE_PHOTOS_SETTING = 'sitePhotos'

export const CONTENT_TYPES: Record<PhotoType, string> = { webp: 'image/webp', jpg: 'image/jpeg' }

/** The site's own address for one size of a photo: /api/site-photos/<32 hex>-<width>.<webp or jpg>. */
export const SITE_PHOTO_FILE = /^([0-9a-f]{32})-(640|1024|1600)\.(webp|jpg)$/
export const PHOTO_ID = /^[0-9a-f]{32}$/
export const photoFileName = (id: string, width: number, type: PhotoType): string => `${id}-${width}.${type}`
export const photoPath = (id: string, width: number, type: PhotoType): string => `/api/site-photos/${photoFileName(id, width, type)}`
export const photoKeyOf = (id: string, width: number, type: PhotoType): string => `site-photos/${photoFileName(id, width, type)}`

// ── What an admin saves ─────────────────────────────────────────────────────────────────────────────────────────────

/** One photo as kept. */
export interface SitePhoto {
  id: string
  type: PhotoType
  /** The widths stored, narrowest first. */
  widths: PhotoWidth[]
  /** The widest size's own width and height in pixels, which give the picture its shape. */
  width: number
  height: number
  /** The photo in plain words: required for every photo; a decorative place draws the photo with empty alt text. */
  alt: string
  /** What stays in view when the photo is cropped, as percentages from the left and from the top. */
  focusX: number
  focusY: number
  /** Whether it shows people, and whether they (or a parent or guardian) have agreed to its use. */
  peopleShown: boolean
  peopleAgreed: boolean
  /** Whether the association has the right to use it. */
  rightsOk: boolean
  /** Where the permission is kept: for admins only, never sent to the public. */
  permissionNote: string
  /** The blur baked into the stored sizes. A photo that shows people is never 'none'. */
  softening: Softening
  /** How dark a cover the page puts behind the words, from SCRIM_MIN to SCRIM_MAX: measured in the browser. */
  scrim: number
}

/** A slot as kept: its photos in the listed order and whether the page picks one at random each load. */
export interface SlotValue {
  randomOrder: boolean
  photos: SitePhoto[]
}

/** The words for each way a save is refused. */
export const PHOTO_WORDS = {
  slot: 'That is not a place a photo can be chosen for.',
  many: (max: number) => `A place holds at most ${max} photos.`,
  shape: 'That photo is not in the form this site keeps. Choose it again.',
  alt: `Describe each photo in plain words, up to ${ALT_MAX} characters.`,
  rights: 'Say that LCA has the right to use each photo.',
  people: 'A photo that shows people needs the box ticked that says they have agreed to its use.',
  softening: 'A photo that shows people is softened at least a little (Light), so faces are not shown sharp on the site. Choose Light or Medium, or untick the box if there are no people in it.',
  note: `The note on where the permission is kept is at most ${NOTE_MAX} characters.`,
  missing: 'One of the photos was not uploaded in full. Choose it again.',
  empty: 'That file is empty. Choose a picture.',
  type: 'Choose a JPEG, PNG or WebP picture. Other kinds of file, including SVG, are not accepted.',
  big: 'That picture is too big. Choose a smaller one.',
  small: (min: number) => `That picture is under ${min} pixels wide. Choose a larger one.`,
  broken: 'That picture could not be read. Choose another one.',
  tooMany: 'Too many pictures from here. Try again in an hour.',
} as const

const whole = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max
const clean = (s: string): string => [...s].map((ch) => { const c = ch.charCodeAt(0); return c < 32 || c === 127 ? ' ' : ch }).join('').replace(/\s+/g, ' ').trim()

/** The cover strength a photo is shown with. */
export const SCRIM_MIN = 0.5
export const SCRIM_MAX = 0.95
/** Assumed for a photo with no usable measurement: strong enough for a pure white photo with the faintest words (gold). */
export const SCRIM_DEFAULT = 0.75

/** The cover to draw for a stored value: the value when it is a number in range, the safe default otherwise. */
export function safeScrim(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= SCRIM_MIN && value <= SCRIM_MAX ? value : SCRIM_DEFAULT
}

/** One photo from what came in, or the words for what is wrong. */
export function cleanPhoto(input: unknown): { photo: SitePhoto } | { error: string } {
  if (typeof input !== 'object' || input === null) return { error: PHOTO_WORDS.shape }
  const p = input as Record<string, unknown>
  if (typeof p.id !== 'string' || !PHOTO_ID.test(p.id)) return { error: PHOTO_WORDS.shape }
  if (p.type !== 'webp' && p.type !== 'jpg') return { error: PHOTO_WORDS.shape }
  if (!Array.isArray(p.widths) || p.widths.length === 0 || !p.widths.every(isPhotoWidth) || new Set(p.widths).size !== p.widths.length) return { error: PHOTO_WORDS.shape }
  const widths = [...(p.widths as PhotoWidth[])].sort((a, b) => a - b)
  if (!whole(p.width, 1, 10000) || !whole(p.height, 1, 10000)) return { error: PHOTO_WORDS.shape }
  const alt = typeof p.alt === 'string' ? clean(p.alt) : ''
  if (alt.length === 0 || [...alt].length > ALT_MAX) return { error: PHOTO_WORDS.alt }
  if (typeof p.focusX !== 'number' || typeof p.focusY !== 'number' || !Number.isFinite(p.focusX) || !Number.isFinite(p.focusY)) return { error: PHOTO_WORDS.shape }
  if (p.focusX < 0 || p.focusX > 100 || p.focusY < 0 || p.focusY > 100) return { error: PHOTO_WORDS.shape }
  if (typeof p.peopleShown !== 'boolean' || typeof p.peopleAgreed !== 'boolean' || typeof p.rightsOk !== 'boolean') return { error: PHOTO_WORDS.shape }
  if (!p.rightsOk) return { error: PHOTO_WORDS.rights }
  if (p.peopleShown && !p.peopleAgreed) return { error: PHOTO_WORDS.people }
  if (!isSoftening(p.softening)) return { error: PHOTO_WORDS.shape }
  if (!softeningAllowed(p.softening, p.peopleShown)) return { error: PHOTO_WORDS.softening }
  const note = typeof p.permissionNote === 'string' ? clean(p.permissionNote) : ''
  if ([...note].length > NOTE_MAX) return { error: PHOTO_WORDS.note }
  if (typeof p.scrim !== 'number' || !Number.isFinite(p.scrim) || p.scrim < SCRIM_MIN || p.scrim > SCRIM_MAX) return { error: PHOTO_WORDS.shape }
  return {
    photo: {
      id: p.id,
      type: p.type,
      widths,
      width: p.width as number,
      height: p.height as number,
      alt,
      focusX: Math.round(p.focusX),
      focusY: Math.round(p.focusY),
      peopleShown: p.peopleShown,
      // A photo with no people has nobody to have agreed.
      peopleAgreed: p.peopleShown ? true : false,
      softening: p.softening,
      rightsOk: true,
      permissionNote: note,
      scrim: Math.round(p.scrim * 100) / 100,
    },
  }
}

/** A slot's value from what came in, or the words for what is wrong. */
export function cleanSlot(slot: SlotId, input: unknown): { value: SlotValue } | { error: string } {
  if (typeof input !== 'object' || input === null) return { error: PHOTO_WORDS.shape }
  const v = input as Record<string, unknown>
  if (typeof v.randomOrder !== 'boolean' || !Array.isArray(v.photos)) return { error: PHOTO_WORDS.shape }
  const max = SITE_PHOTO_SLOTS[slot].maxPhotos
  if (v.photos.length > max) return { error: PHOTO_WORDS.many(max) }
  const photos: SitePhoto[] = []
  for (const raw of v.photos) {
    const one = cleanPhoto(raw)
    if ('error' in one) return { error: one.error }
    if (photos.some((q) => q.id === one.photo.id)) return { error: PHOTO_WORDS.shape }
    photos.push(one.photo)
  }
  return { value: { randomOrder: v.randomOrder, photos } }
}

/** A stored row's value, or null when it holds something this setting cannot. */
export function parseSlot(slot: SlotId, text: string): SlotValue | null {
  try {
    const clean = cleanSlot(slot, JSON.parse(text))
    return 'value' in clean ? clean.value : null
  } catch {
    return null
  }
}

/** The files a slot's photos are kept in, as bucket keys. */
export function keysOf(value: SlotValue | null): string[] {
  return (value?.photos ?? []).flatMap((p) => p.widths.map((w) => photoKeyOf(p.id, w, p.type)))
}

/** A line for the admin log: what the slot holds, in words. Never a photo's description or its permission note. */
export function slotWords(slot: SlotId, value: SlotValue | null): string {
  const n = value?.photos.length ?? 0
  if (n === 0) return `${SITE_PHOTO_SLOTS[slot].name}: built-in picture`
  return `${SITE_PHOTO_SLOTS[slot].name}: ${n === 1 ? '1 photo' : `${n} photos`}${n > 1 ? (value!.randomOrder ? ', random order' : ', in order') : ''}`
}

/** What changed between two values, in words for the log. */
export function changeWords(slot: SlotId, before: SlotValue | null, after: SlotValue | null): string {
  const was = new Map((before?.photos ?? []).map((p) => [p.id, p]))
  const now = new Map((after?.photos ?? []).map((p) => [p.id, p]))
  const parts: string[] = []
  const added = [...now.keys()].filter((id) => !was.has(id)).length
  const removed = [...was.keys()].filter((id) => !now.has(id)).length
  if (added) parts.push(added === 1 ? 'photo added' : `${added} photos added`)
  if (removed) parts.push(removed === 1 ? 'photo removed' : `${removed} photos removed`)
  let edited = 0
  for (const [id, p] of now) {
    const old = was.get(id)
    if (old && JSON.stringify({ ...old }) !== JSON.stringify({ ...p })) edited += 1
  }
  if (edited) parts.push(edited === 1 ? 'one photo edited' : `${edited} photos edited`)
  const softened = [...now].filter(([id, p]) => was.has(id) && was.get(id)!.softening !== p.softening).length
  if (softened) parts.push('softening changed')
  const order = (v: SlotValue | null) => (v?.photos ?? []).map((p) => p.id).filter((id) => was.has(id) && now.has(id)).join(',')
  if (!added && !removed && order(before) !== order(after)) parts.push('order changed')
  if ((before?.randomOrder ?? false) !== (after?.randomOrder ?? false) && (after?.photos.length ?? 0) > 1) parts.push(after!.randomOrder ? 'random order on' : 'random order off')
  return `${SITE_PHOTO_SLOTS[slot].name}: ${parts.length ? parts.join(', ') : 'saved with no change'}`
}

// ── What the public may see ─────────────────────────────────────────────────────────────────────────────────────────

/** One photo as the pages see it: no permission note, no who, no consent flags. */
export interface PublicPhoto {
  id: string
  type: PhotoType
  widths: PhotoWidth[]
  width: number
  height: number
  alt: string
  focusX: number
  focusY: number
  scrim: number
}

export interface PublicSlot {
  randomOrder: boolean
  photos: PublicPhoto[]
}

export function publicSlot(value: SlotValue | null): PublicSlot | null {
  if (!value || value.photos.length === 0) return null
  return {
    randomOrder: value.randomOrder,
    photos: value.photos.map((p) => ({
      id: p.id, type: p.type, widths: p.widths, width: p.width, height: p.height, alt: p.alt, focusX: p.focusX, focusY: p.focusY, scrim: safeScrim(p.scrim),
    })),
  }
}

/** Which photo a page shows: the first of the list, or a random one when the slot says so. `random` is 0 up to but not including 1. */
export function pickPhoto<T>(photos: readonly T[], randomOrder: boolean, random: () => number = Math.random): T | null {
  if (photos.length === 0) return null
  if (!randomOrder || photos.length === 1) return photos[0]
  return photos[Math.min(photos.length - 1, Math.floor(random() * photos.length))]
}

/** A srcset for a photo: its stored sizes by width. */
export function photoSrcSet(p: Pick<PublicPhoto, 'id' | 'type' | 'widths'>): string {
  return p.widths.map((w) => `${photoPath(p.id, w, p.type)} ${w}w`).join(', ')
}

/** The photo's widest size, for a browser that reads no srcset. */
export function photoFallback(p: Pick<PublicPhoto, 'id' | 'type' | 'widths'>): string {
  return photoPath(p.id, p.widths[p.widths.length - 1], p.type)
}

// ── Reading the bytes (the server's second line, and the admin form's own checks) ───────────────────────────────────

export interface PhotoInfo {
  type: PhotoType
  width: number
  height: number
}

const u16be = (b: Uint8Array, i: number) => (b[i] << 8) | b[i + 1]
const u16le = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8)
const u24le = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16)
const u32le = (b: Uint8Array, i: number) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0
const ascii = (b: Uint8Array, i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n))

/** A JPEG's size: the start-of-frame marker's own height and width. Null for anything that is not a JPEG. */
function jpegInfo(b: Uint8Array): PhotoInfo | null {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null
  let i = 2
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) { i += 1; continue }
    const marker = b[i + 1]
    if (marker === 0xff) { i += 1; continue }
    if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) { i += 2; continue }
    const length = u16be(b, i + 2)
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      const height = u16be(b, i + 5)
      const width = u16be(b, i + 7)
      return width > 0 && height > 0 ? { type: 'jpg', width, height } : null
    }
    if (length < 2) return null
    i += 2 + length
  }
  return null
}

/** A WebP's size, from its first chunk (lossy, lossless or extended). Null for anything that is not a WebP. */
function webpInfo(b: Uint8Array): PhotoInfo | null {
  if (b.length < 30 || ascii(b, 0, 4) !== 'RIFF' || ascii(b, 8, 4) !== 'WEBP') return null
  const chunk = ascii(b, 12, 4)
  let size: [number, number]
  if (chunk === 'VP8 ') {
    if (b[23] !== 0x9d || b[24] !== 0x01 || b[25] !== 0x2a) return null
    size = [u16le(b, 26) & 0x3fff, u16le(b, 28) & 0x3fff]
  } else if (chunk === 'VP8L') {
    if (b[20] !== 0x2f) return null
    const bits = u32le(b, 21)
    size = [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1]
  } else if (chunk === 'VP8X') {
    size = [u24le(b, 24) + 1, u24le(b, 27) + 1]
  } else {
    return null
  }
  return size[0] > 0 && size[1] > 0 ? { type: 'webp', width: size[0], height: size[1] } : null
}

/** What a file is, from its own first bytes (never its name or header): a JPEG or a WebP, with its size; null for the rest, PNG and SVG included. */
export function sniffPhoto(bytes: Uint8Array): PhotoInfo | null {
  return jpegInfo(bytes) ?? webpInfo(bytes)
}

/**
 * The same file with the camera, place and author details taken out, or null when its structure cannot be walked.
 * A JPEG loses its APP1 (EXIF and XMP), APP13 (IPTC) and comment segments; a WebP loses its EXIF and XMP chunks and the
 * flags that name them. The picture's own data is copied as it is, nothing is decoded.
 */
export function stripMetadata(bytes: Uint8Array, type: PhotoType): Uint8Array | null {
  return type === 'jpg' ? stripJpeg(bytes) : stripWebp(bytes)
}

function stripJpeg(b: Uint8Array): Uint8Array | null {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null
  const out: number[][] = [[0xff, 0xd8]]
  let i = 2
  let sawFrame = false
  while (i < b.length) {
    if (b[i] !== 0xff) return null
    let marker = b[i + 1]
    while (marker === 0xff && i + 2 < b.length) { i += 1; marker = b[i + 1] }
    if (marker === undefined) return null
    // Markers with no length.
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) { out.push([0xff, marker]); i += 2; continue }
    if (marker === 0xd9) { out.push([0xff, 0xd9]); return concat(out) }
    if (i + 4 > b.length) return null
    const length = u16be(b, i + 2)
    if (length < 2 || i + 2 + length > b.length) return null
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) sawFrame = true
    if (marker === 0xda) {
      // The scan and the data after it, up to the end of the file, are the picture: copied whole.
      if (!sawFrame) return null
      out.push(Array.from(b.subarray(i)))
      return concat(out)
    }
    const drop = marker === 0xe1 || marker === 0xed || marker === 0xfe
    if (!drop) out.push(Array.from(b.subarray(i, i + 2 + length)))
    i += 2 + length
  }
  return null
}

function stripWebp(b: Uint8Array): Uint8Array | null {
  if (b.length < 20 || ascii(b, 0, 4) !== 'RIFF' || ascii(b, 8, 4) !== 'WEBP') return null
  const riffEnd = 8 + u32le(b, 4)
  if (riffEnd > b.length || riffEnd < 20) return null
  const parts: Uint8Array[] = []
  let i = 12
  while (i + 8 <= riffEnd) {
    const name = ascii(b, i, 4)
    const size = u32le(b, i + 4)
    const end = i + 8 + size + (size & 1)
    if (end > riffEnd) return null
    if (name === 'EXIF' || name === 'XMP ') { i = end; continue }
    const chunk = b.slice(i, end)
    if (name === 'VP8X' && chunk.length >= 18) chunk[8] = chunk[8] & ~(0x08 | 0x04)
    parts.push(chunk)
    i = end
  }
  if (i !== riffEnd) return null
  const body = parts.reduce((n, p) => n + p.length, 0)
  const out = new Uint8Array(12 + body)
  out.set(b.subarray(0, 12))
  let at = 12
  for (const p of parts) { out.set(p, at); at += p.length }
  const size = out.length - 8
  out[4] = size & 255; out[5] = (size >>> 8) & 255; out[6] = (size >>> 16) & 255; out[7] = (size >>> 24) & 255
  return out
}

function concat(parts: number[][]): Uint8Array {
  const n = parts.reduce((s, p) => s + p.length, 0)
  const out = new Uint8Array(n)
  let at = 0
  for (const p of parts) { out.set(p, at); at += p.length }
  return out
}

/** Whether a file still holds a camera or place segment: used by the tests, and by the browser to say what it removed. */
export function holdsMetadata(bytes: Uint8Array, type: PhotoType): boolean {
  if (type === 'jpg') {
    let i = 2
    while (i + 4 <= bytes.length && bytes[i] === 0xff) {
      const m = bytes[i + 1]
      if (m === 0xda || m === 0xd9) return false
      if (m === 0xe1 || m === 0xed || m === 0xfe) return true
      i += 2 + u16be(bytes, i + 2)
    }
    return false
  }
  let i = 12
  while (i + 8 <= bytes.length) {
    const name = ascii(bytes, i, 4)
    if (name === 'EXIF' || name === 'XMP ') return true
    const size = u32le(bytes, i + 4)
    i += 8 + size + (size & 1)
  }
  return false
}

/** Why a stored file is refused, or null when it is a photo of the width asked for. `expected` is the width its address names. */
export function fileProblem(bytes: Uint8Array, expected: PhotoWidth): { problem: string; status: number } | null {
  if (bytes.length === 0) return { problem: PHOTO_WORDS.empty, status: 400 }
  if (bytes.length > PHOTO_FILE_MAX_BYTES) return { problem: PHOTO_WORDS.big, status: 413 }
  const info = sniffPhoto(bytes)
  if (!info) return { problem: PHOTO_WORDS.type, status: 400 }
  if (info.width !== expected) return { problem: PHOTO_WORDS.broken, status: 400 }
  return null
}

// ── Reading the words stay readable ─────────────────────────────────────────────────────────────────────────────────

/** The home top's colours of words on the photo: white, the soft white of the line under the headline, and the gold label. */
export const TEXT_ON_PHOTO = { white: '#FFFFFF', soft: '#DFE4EF', line: '#CFD6E4', gold: '#E2C873' } as const
/** The cover's colour: the navy the site's ground uses. */
export const COVER_RGB = [13, 19, 34] as const
/** The least contrast for words, and the margin the measurement aims for. */
export const MIN_CONTRAST = 4.5
export const TARGET_CONTRAST = 5.0

const lin = (c: number) => { const s = c / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 }
const hex = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]

/** The relative luminance of a colour, 0 (black) to 1 (white), as WCAG reads it. */
export const luminance = (rgb: readonly [number, number, number]): number => 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2])

/** The colour value (0 to 255) of a grey with the given luminance. */
function greyOf(lum: number): number {
  const s = lum <= 0.0031308 ? lum * 12.92 : 1.055 * lum ** (1 / 2.4) - 0.055
  return Math.round(Math.min(1, Math.max(0, s)) * 255)
}

/** The contrast of words of a colour over a photo pixel of the given luminance under a cover of the given strength. */
export function contrastOver(photoLuminance: number, cover: number, text: string = TEXT_ON_PHOTO.gold): number {
  const g = greyOf(photoLuminance)
  const under: [number, number, number] = [0, 1, 2].map((i) => g * (1 - cover) + COVER_RGB[i] * cover) as [number, number, number]
  const a = luminance(hex(text))
  const b = luminance(under)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

/** The faintest words' contrast over the photo's lightest part under a cover: the number the admin page shows. */
export function readingRatio(lightest: number, cover: number): number {
  return Math.min(...Object.values(TEXT_ON_PHOTO).map((c) => contrastOver(lightest, cover, c)))
}

/**
 * The weakest cover, in steps of 0.01, that gives every colour of words at least `target` over a photo whose lightest part
 * has the luminance given; never under SCRIM_MIN and never over SCRIM_MAX (a photo that needs more is shown as dark as the
 * most allowed, which still reads at 4.5 for any photo).
 */
export function coverFor(lightest: number, target: number = TARGET_CONTRAST): number {
  const l = Math.min(1, Math.max(0, lightest))
  for (let c = Math.round(SCRIM_MIN * 100); c <= Math.round(SCRIM_MAX * 100); c += 1) {
    if (readingRatio(l, c / 100) >= target) return c / 100
  }
  return SCRIM_MAX
}

/** The luminance the lightest 5% of a set of pixels (RGBA bytes, as a canvas gives them) reaches. */
export function lightestLuminance(rgba: ArrayLike<number>, share = 0.05): number {
  const n = Math.floor(rgba.length / 4)
  if (n === 0) return 1
  const lums = new Float64Array(n)
  for (let i = 0; i < n; i += 1) lums[i] = luminance([rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]])
  lums.sort()
  return lums[Math.min(n - 1, Math.floor(n * (1 - share)))]
}

/** The part of a source picture a frame shows when the picture covers the frame and the focus point is the centre of what stays in view. */
export function coverRect(sw: number, sh: number, fw: number, fh: number, focusX: number, focusY: number): { x: number; y: number; w: number; h: number } {
  const scale = Math.max(fw / sw, fh / sh)
  const w = Math.min(sw, fw / scale)
  const h = Math.min(sh, fh / scale)
  return { x: (sw - w) * (focusX / 100), y: (sh - h) * (focusY / 100), w, h }
}

/**
 * A shade over a photo as a CSS gradient: the page's own stops (a place on the line as a percentage, and the navy's strength
 * there), each raised to the photo's measured cover wherever it is weaker, so the result is the stronger of the two at every
 * point and the words keep their contrast on any photo. `rgb` is the shade's colour (the navy by default; the dark ground's
 * own for a fade into it), and a stop before `keepBefore` percent keeps its own strength: a part above any words.
 */
export function coverGradient(
  angle: number,
  stops: ReadonlyArray<{ at: number; alpha: number }>,
  scrim: unknown,
  options: { rgb?: readonly [number, number, number]; keepBefore?: number } = {},
): string {
  const floor = safeScrim(scrim)
  const [r, g, b] = options.rgb ?? COVER_RGB
  const keep = options.keepBefore ?? 0
  const list = stops.map((s) => `rgba(${r},${g},${b},${Math.round((s.at < keep ? s.alpha : Math.max(s.alpha, floor)) * 100) / 100}) ${s.at}%`)
  return `linear-gradient(${angle}deg, ${list.join(', ')})`
}
