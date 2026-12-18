// What the Site photos rules (domain/settings/sitePhotos.ts) make of each photo and each place: what may be saved, how a file
// is told apart and cleaned from its own bytes, which photo a page shows, and the cover that keeps words readable. The files
// are made up (test/shared/photoFiles.ts).
import { describe, expect, it } from 'vitest'
import {
  SOFTENING_BLUR, SOFTENING_WIDTH, blurFor, defaultSoftening, softeningAllowed,
  ALT_MAX, PHOTO_WORDS, SCRIM_DEFAULT, SCRIM_MAX, SCRIM_MIN, SITE_PHOTO_FILE, TEXT_ON_PHOTO, changeWords, cleanPhoto, cleanSlot, contrastOver, coverFor, coverRect, fileProblem,
  holdsMetadata, keysOf, lightestLuminance, parseSlot, photoPath, photoSrcSet, pickPhoto, publicSlot, readingRatio, safeScrim, slotWords, sniffPhoto, stripMetadata,
  type SitePhoto,
} from '../../domain/settings/sitePhotos'
import { PLACE_WORDS, contains, fakeJpeg, fakePng, fakeSvg, fakeWebp, padded } from '../shared/photoFiles'

const ID = 'a'.repeat(32)
const photo = (over: Record<string, unknown> = {}) => ({
  id: ID, type: 'webp', widths: [1600, 640, 1024], width: 1600, height: 1200, alt: 'Players at tables in a large hall', focusX: 50.4, focusY: 70,
  peopleShown: true, peopleAgreed: true, rightsOk: true, softening: 'light', permissionNote: 'Release forms, folder A', scrim: 0.724, ...over,
})

describe('what may be saved for a photo', () => {
  it('keeps a photo with its description, both boxes and a measured cover, tidied', () => {
    const r = cleanPhoto(photo({ alt: '  Players   at\ttables ', widths: [1600, 640] }))
    expect(r).toHaveProperty('photo')
    const p = (r as { photo: SitePhoto }).photo
    expect(p.alt).toBe('Players at tables')
    expect(p.widths).toEqual([640, 1600])
    expect(p.focusX).toBe(50)
    expect(p.scrim).toBe(0.72)
  })

  it.each([
    ['no description', { alt: '   ' }, PHOTO_WORDS.alt],
    ['a description over the limit', { alt: 'x'.repeat(ALT_MAX + 1) }, PHOTO_WORDS.alt],
    ['no right to use it', { rightsOk: false }, PHOTO_WORDS.rights],
    ['people shown with no agreement', { peopleShown: true, peopleAgreed: false }, PHOTO_WORDS.people],
    ['a note over the limit', { permissionNote: 'n'.repeat(201) }, PHOTO_WORDS.note],
    ['people shown with no softening', { peopleShown: true, softening: 'none' }, PHOTO_WORDS.softening],
  ])('refuses %s, in words', (_what, over, words) => {
    expect(cleanPhoto(photo(over))).toEqual({ error: words })
  })

  it('lets a photo with no people go without an agreement, and never records one for it', () => {
    const r = cleanPhoto(photo({ peopleShown: false, peopleAgreed: true }))
    expect((r as { photo: SitePhoto }).photo.peopleAgreed).toBe(false)
  })

  it.each([
    ['a bad id', { id: 'nope' }], ['a PNG type', { type: 'png' }], ['no widths', { widths: [] }], ['a width not kept', { widths: [800] }], ['twice the same width', { widths: [640, 640] }],
    ['a focus point off the picture', { focusX: 101 }], ['a cover under the least', { scrim: SCRIM_MIN - 0.01 }], ['a cover over the most', { scrim: SCRIM_MAX + 0.01 }], ['a cover that is not a number', { scrim: '0.8' }],
    ['a size of zero', { width: 0 }],
    ['no softening named', { softening: undefined }], ['a softening that is not one', { softening: 'strong' }],
  ])('refuses %s', (_what, over) => {
    expect(cleanPhoto(photo(over))).toHaveProperty('error')
  })
})

describe('what may be saved for a place', () => {
  it('keeps up to five photos in their order and the random switch', () => {
    const ids = ['a', 'b', 'c', 'd', 'e'].map((c) => c.repeat(32))
    const r = cleanSlot('homeTop', { randomOrder: true, photos: ids.map((id) => photo({ id })) })
    expect('value' in r && r.value.photos.map((p) => p.id)).toEqual(ids)
  })
  it('refuses a sixth photo, the same photo twice, and a value of the wrong shape', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f'].map((c) => c.repeat(32))
    expect(cleanSlot('homeTop', { randomOrder: false, photos: ids.map((id) => photo({ id })) })).toEqual({ error: PHOTO_WORDS.many(5) })
    expect(cleanSlot('homeTop', { randomOrder: false, photos: [photo(), photo()] })).toEqual({ error: PHOTO_WORDS.shape })
    expect(cleanSlot('homeTop', { photos: [] })).toEqual({ error: PHOTO_WORDS.shape })
    expect(cleanSlot('homeTop', null)).toEqual({ error: PHOTO_WORDS.shape })
  })
  it('reads a stored row back, and treats a row that cannot be read as none', () => {
    const value = (cleanSlot('homeTop', { randomOrder: false, photos: [photo()] }) as { value: object }).value
    expect(parseSlot('homeTop', JSON.stringify(value))).toEqual(value)
    expect(parseSlot('homeTop', 'not json')).toBeNull()
    expect(parseSlot('homeTop', '{"randomOrder":1}')).toBeNull()
  })
  it('names every file of every photo, and says the change in words that never carry a description', () => {
    const a = (cleanSlot('homeTop', { randomOrder: false, photos: [photo()] }) as { value: never }).value
    const b = (cleanSlot('homeTop', { randomOrder: true, photos: [photo({ id: 'b'.repeat(32), alt: 'A secret description' }), photo()] }) as { value: never }).value
    expect(keysOf(a)).toEqual([`site-photos/${ID}-640.webp`, `site-photos/${ID}-1024.webp`, `site-photos/${ID}-1600.webp`])
    expect(slotWords('homeTop', null)).toBe('Home page top: built-in picture')
    expect(slotWords('homeTop', b)).toBe('Home page top: 2 photos, random order')
    const words = changeWords('homeTop', a, b)
    expect(words).toBe('Home page top: photo added, random order on')
    expect(words).not.toContain('secret')
    expect(changeWords('homeTop', b, null)).toBe('Home page top: 2 photos removed')
  })
})

describe('what a page may read', () => {
  it('leaves out who agreed, the permission note and the boxes, and replaces a bad cover with the safe one', () => {
    const value = (cleanSlot('homeTop', { randomOrder: false, photos: [photo()] }) as { value: never }).value
    const out = publicSlot(value)!
    expect(Object.keys(out.photos[0]).sort()).toEqual(['alt', 'focusX', 'focusY', 'height', 'id', 'scrim', 'type', 'widths', 'width'].sort())
    expect(JSON.stringify(out)).not.toContain('Release forms')
    expect(publicSlot(null)).toBeNull()
    expect(safeScrim(undefined)).toBe(SCRIM_DEFAULT)
    expect(safeScrim(0.2)).toBe(SCRIM_DEFAULT)
    expect(safeScrim(NaN)).toBe(SCRIM_DEFAULT)
    expect(safeScrim(0.8)).toBe(0.8)
  })
  it('shows the first photo, or a random one when the place says so, and a lone photo always', () => {
    const list = ['one', 'two', 'three']
    expect(pickPhoto(list, false, () => 0.99)).toBe('one')
    expect(pickPhoto(list, true, () => 0)).toBe('one')
    expect(pickPhoto(list, true, () => 0.5)).toBe('two')
    expect(pickPhoto(list, true, () => 0.9999)).toBe('three')
    expect(pickPhoto(['only'], true, () => 0.9)).toBe('only')
    expect(pickPhoto([], true)).toBeNull()
  })
  it('writes a srcset of the stored sizes at the site\'s own addresses', () => {
    expect(photoSrcSet({ id: ID, type: 'webp', widths: [640, 1600] })).toBe(`/api/site-photos/${ID}-640.webp 640w, /api/site-photos/${ID}-1600.webp 1600w`)
    expect(SITE_PHOTO_FILE.test(photoPath(ID, 1024, 'jpg').replace('/api/site-photos/', ''))).toBe(true)
    expect(SITE_PHOTO_FILE.test('../etc-640.jpg')).toBe(false)
    expect(SITE_PHOTO_FILE.test(`${ID}-800.jpg`)).toBe(false)
  })
})

describe('reading a file from its bytes', () => {
  it.each([['a JPEG', fakeJpeg(1024, 768), 'jpg', 1024, 768], ['a WebP', fakeWebp(640, 480), 'webp', 640, 480], ['a WebP with no extra header', fakeWebp(1600, 900, false), 'webp', 1600, 900]] as const)(
    'tells %s and its size', (_w, file, type, width, height) => expect(sniffPhoto(file)).toEqual({ type, width, height }),
  )
  it.each([['a PNG', fakePng(100, 100)], ['an SVG', fakeSvg()], ['no bytes', new Uint8Array(0)], ['a cut-off JPEG', fakeJpeg(640, 480).slice(0, 6)]])('does not take %s for a photo', (_w, file) => {
    expect(sniffPhoto(file)).toBeNull()
  })
  it('judges a stored size by its width, its type and its size', () => {
    expect(fileProblem(fakeJpeg(640, 480), 640)).toBeNull()
    expect(fileProblem(fakeJpeg(640, 480), 1024)?.problem).toBe(PHOTO_WORDS.broken)
    expect(fileProblem(fakePng(640, 480), 640)?.problem).toBe(PHOTO_WORDS.type)
    expect(fileProblem(new Uint8Array(0), 640)?.status).toBe(400)
    expect(fileProblem(padded(fakeJpeg(640, 480), 400 * 1024 + 1), 640)?.status).toBe(413)
  })
})

describe('taking camera and place details out', () => {
  it('takes the EXIF, IPTC and comment segments out of a JPEG and leaves a photo that still reads', () => {
    const file = fakeJpeg(1024, 768)
    expect(contains(file, PLACE_WORDS)).toBe(true)
    expect(holdsMetadata(file, 'jpg')).toBe(true)
    const clean = stripMetadata(file, 'jpg')!
    expect(contains(clean, PLACE_WORDS)).toBe(false)
    expect(contains(clean, 'camera owner note')).toBe(false)
    expect(holdsMetadata(clean, 'jpg')).toBe(false)
    expect(sniffPhoto(clean)).toEqual({ type: 'jpg', width: 1024, height: 768 })
    expect(clean.length).toBeLessThan(file.length)
    // The picture's own scan and the end marker are copied as they were.
    expect([...clean.slice(-12)]).toEqual([...file.slice(-12)])
  })
  it('takes the EXIF and XMP chunks out of a WebP, clears the flags that name them and keeps the RIFF size right', () => {
    const file = fakeWebp(640, 480)
    expect(holdsMetadata(file, 'webp')).toBe(true)
    const clean = stripMetadata(file, 'webp')!
    expect(contains(clean, PLACE_WORDS)).toBe(false)
    expect(holdsMetadata(clean, 'webp')).toBe(false)
    expect(sniffPhoto(clean)).toEqual({ type: 'webp', width: 640, height: 480 })
    expect(clean[20] & 0x0c).toBe(0)
    expect(clean[4] | (clean[5] << 8) | (clean[6] << 16) | (clean[7] << 24)).toBe(clean.length - 8)
  })
  it('leaves a file with nothing to remove the same size, and refuses one it cannot walk', () => {
    expect(stripMetadata(fakeJpeg(640, 480, false), 'jpg')!.length).toBe(fakeJpeg(640, 480, false).length)
    expect(stripMetadata(fakeWebp(640, 480, false), 'webp')!.length).toBe(fakeWebp(640, 480, false).length)
    expect(stripMetadata(new Uint8Array([1, 2, 3, 4, 5]), 'jpg')).toBeNull()
    expect(stripMetadata(fakeJpeg(640, 480).slice(0, 40), 'jpg')).toBeNull()
    expect(stripMetadata(fakeWebp(640, 480).slice(0, 40), 'webp')).toBeNull()
  })
})

describe('keeping words readable on any photo', () => {
  it('needs the strongest cover for a pure white photo, and the safe default is enough for it', () => {
    const white = coverFor(1)
    expect(white).toBeGreaterThanOrEqual(0.7)
    expect(white).toBeLessThanOrEqual(SCRIM_MAX)
    expect(readingRatio(1, white)).toBeGreaterThanOrEqual(5)
    expect(readingRatio(1, SCRIM_DEFAULT)).toBeGreaterThanOrEqual(4.5)
  })
  it('asks for the least cover for a dark photo and more as the photo gets lighter', () => {
    expect(coverFor(0)).toBe(SCRIM_MIN)
    let last = 0
    for (const l of [0, 0.1, 0.3, 0.5, 0.7, 0.9, 1]) {
      const c = coverFor(l)
      expect(c).toBeGreaterThanOrEqual(last)
      last = c
    }
  })
  it('gives every colour of words at least 4.5 to 1 at the measured cover, for a spread of photos', () => {
    for (const l of [0, 0.05, 0.2, 0.4, 0.6, 0.8, 0.95, 1]) {
      const c = coverFor(l)
      for (const colour of Object.values(TEXT_ON_PHOTO)) expect(contrastOver(l, c, colour)).toBeGreaterThanOrEqual(4.5)
    }
  })
  it('reads the lightest tenth of a photo from its pixels', () => {
    const px = new Uint8ClampedArray(100 * 4)
    for (let i = 0; i < 100; i += 1) px.set(i < 90 ? [0, 0, 0, 255] : [255, 255, 255, 255], i * 4)
    expect(lightestLuminance(px, 0.1)).toBe(1)
    expect(lightestLuminance(px, 0.05)).toBe(1)
    expect(lightestLuminance(new Uint8ClampedArray(40), 0.05)).toBe(0)
    expect(lightestLuminance([] as number[])).toBe(1)
  })
  it('cuts a picture to a frame around the focus point, within the picture', () => {
    const r = coverRect(2000, 1000, 1000, 500, 100, 0)
    expect(r).toEqual({ x: 0, y: 0, w: 2000, h: 1000 })
    const tall = coverRect(2000, 1000, 390, 330, 100, 0)
    expect(tall.h).toBe(1000)
    expect(tall.x + tall.w).toBeCloseTo(2000)
    const mid = coverRect(2000, 1000, 100, 100, 50, 50)
    expect(mid).toEqual({ x: 500, y: 0, w: 1000, h: 1000 })
  })
})

describe('a shade over a photo', () => {
  it('raises each of the page\'s own stops to the photo\'s cover wherever it is weaker, and never lowers one', async () => {
    const { coverGradient } = await import('../../domain/settings/sitePhotos')
    const stops = [{ at: 0, alpha: 0.94 }, { at: 42, alpha: 0.86 }, { at: 100, alpha: 0.3 }]
    expect(coverGradient(90, stops, 0.72)).toBe('linear-gradient(90deg, rgba(13,19,34,0.94) 0%, rgba(13,19,34,0.86) 42%, rgba(13,19,34,0.72) 100%)')
    expect(coverGradient(90, stops, undefined)).toContain('rgba(13,19,34,0.75) 100%')
  })
})

describe('privacy softening', () => {
  it('allows none for a photo with no people, and Light or Medium for any photo, but never none for a photo that shows people', () => {
    expect(softeningAllowed('none', false)).toBe(true)
    expect(softeningAllowed('light', false) && softeningAllowed('medium', false)).toBe(true)
    expect(softeningAllowed('none', true)).toBe(false)
    expect(softeningAllowed('light', true) && softeningAllowed('medium', true)).toBe(true)
    expect(cleanPhoto(photo({ peopleShown: false, softening: 'none' }))).toHaveProperty('photo')
    expect(cleanPhoto(photo({ peopleShown: false, softening: 'medium' }))).toHaveProperty('photo')
    expect(cleanPhoto(photo({ peopleShown: true, softening: 'medium' }))).toHaveProperty('photo')
  })
  it('starts at Light when people are shown and at none when they are not', () => {
    expect(defaultSoftening(true)).toBe('light')
    expect(defaultSoftening(false)).toBe('none')
  })
  it('says the rule in plain words, with no way round it', () => {
    const r = cleanPhoto(photo({ softening: 'none' }))
    expect(r).toEqual({ error: PHOTO_WORDS.softening })
    expect(PHOTO_WORDS.softening).toMatch(/shows people is softened at least a little/)
  })
  it('gives Light 1.4 pixels and Medium 4.2 at the width the picture is shown at, and scales the blur with each stored size', () => {
    expect(SOFTENING_WIDTH).toBe(1280)
    expect(SOFTENING_BLUR).toEqual({ none: 0, light: 1.4, medium: 4.2 })
    expect(blurFor('light', 1280)).toBe(1.4)
    expect(blurFor('light', 640)).toBe(0.7)
    expect(blurFor('light', 1600)).toBe(1.75)
    expect(blurFor('medium', 1280)).toBe(4.2)
    expect(blurFor('medium', 1024)).toBe(3.36)
    expect(blurFor('none', 1600)).toBe(0)
  })
  it('says a change of softening in the log without any content', () => {
    const a = (cleanSlot('homeTop', { randomOrder: false, photos: [photo({ peopleShown: false, softening: 'none' })] }) as { value: never }).value
    const b = (cleanSlot('homeTop', { randomOrder: false, photos: [photo({ peopleShown: false, softening: 'medium' })] }) as { value: never }).value
    const words = changeWords('homeTop', a, b)
    expect(words).toBe('Home page top: one photo edited, softening changed')
    expect(words).not.toMatch(/medium|none|light/i)
  })
})
