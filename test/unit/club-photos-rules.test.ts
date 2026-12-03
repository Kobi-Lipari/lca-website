// The plain rules of a club's photos (WS09 step 36), one at a time:
// - a caption must hold something a person can see: spaces and characters
//   that take no room on the screen are no caption, and a photo already
//   added is told so in words of its own;
// - a photo's address names its upload's random id, read from its key, never
//   the row's number, and a key of another form gives none;
// - the browser makes a photo at most 1600 pixels wide, keeping its shape, so
//   a tall photo keeps up to 1600 pixels of width, never enlarged, and a
//   picture it cannot open is refused rather than sent.
// Every picture here is made up. It runs in node, as the plain rules need no
// page: the browser's picture and canvas are stood in for as globals.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CLUB_PHOTO_CAPTION_MAX, CLUB_PHOTO_WORDS, captionProblem, clubPhotoPath, photoKeyId } from '@domain/clubs/photos'
import { downscaleToWidth, widthCappedSize } from '@/lib/resizeImage'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('captionProblem', () => {
  it('takes words a person can see, up to the limit', () => {
    expect(captionProblem('Two players at a board')).toBeNull()
    expect(captionProblem('x'.repeat(CLUB_PHOTO_CAPTION_MAX))).toBeNull()
    expect(captionProblem('x'.repeat(CLUB_PHOTO_CAPTION_MAX + 1))).toBe('Keep the description to 200 characters or fewer.')
    // A character joined by a zero-width joiner, as in some emoji, is still something to see.
    expect(captionProblem('A \u2654\u200D board')).toBeNull()
  })

  it('refuses spaces and invisible characters alone, with the new photo\'s words or the added photo\'s', () => {
    for (const blank of [null, undefined, '', '   ', '\n\t', '\u200B', '\u200C\u200D', '\u2060\uFEFF', '\u00AD', '\u200E\u200F', '\u3000\u00A0', '\u2800']) {
      expect(captionProblem(blank), JSON.stringify(blank)).toBe(CLUB_PHOTO_WORDS.noCaption)
      expect(captionProblem(blank, { added: true }), JSON.stringify(blank)).toBe(CLUB_PHOTO_WORDS.noDescription)
    }
    expect(CLUB_PHOTO_WORDS.noCaption).toBe('Describe the photo before adding it. The description is what people who can\'t see the photo hear.')
    expect(CLUB_PHOTO_WORDS.noDescription).toBe('Describe the photo. The description is what people who can\'t see the photo hear.')
  })
})

describe('a photo\'s address', () => {
  const id = '3f6c1b2a-4d5e-4f60-8a71-b2c3d4e5f601'
  it('names the upload\'s random id from its key, and nothing for a key of another form', () => {
    expect(photoKeyId(`photos/example-chess-club/${id}.jpg`)).toBe(id)
    expect(clubPhotoPath('example chess club', id)).toBe(`/api/clubs/example%20chess%20club/photos/${id}`)
    for (const key of ['photos/example-chess-club/12.jpg', `photos/example-chess-club/${id}.png`, `clubs/example-chess-club/${id}.jpg`, `photos/a/b/${id}.jpg`]) {
      expect(photoKeyId(key), key).toBeNull()
    }
  })
})

describe('widthCappedSize', () => {
  it('caps the width alone, keeping the shape, and never enlarges', () => {
    expect(widthCappedSize(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 })
    // A tall photo keeps 1600 pixels of width; capping its longer side would have made it 900 wide.
    expect(widthCappedSize(3000, 5333, 1600)).toEqual({ width: 1600, height: 2844 })
    expect(widthCappedSize(1200, 800, 1600)).toEqual({ width: 1200, height: 800 })
    expect(widthCappedSize(1601, 1, 1600)).toEqual({ width: 1600, height: 1 })
  })
})

describe('downscaleToWidth', () => {
  it('draws the picture at the capped size and gives back a JPEG', async () => {
    const close = vi.fn()
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 3000, height: 4000, close })))
    const drawn: number[][] = []
    const made: { width?: number; height?: number; type?: string } = {}
    vi.stubGlobal('document', { createElement: (tag: string) => {
      if (tag !== 'canvas') throw new Error(`only a canvas is made here, not ${tag}`)
      const canvas = {
        width: 0, height: 0,
        getContext: () => ({ drawImage: (_b: unknown, ...at: number[]) => drawn.push(at) }),
        toBlob(done: (b: Blob | null) => void, type: string) {
          Object.assign(made, { width: canvas.width, height: canvas.height, type })
          done(new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type }))
        },
      }
      return canvas
    } })
    const blob = await downscaleToWidth(new Blob([new Uint8Array([1])]), 1600)
    expect(blob.type).toBe('image/jpeg')
    expect(made).toEqual({ width: 1600, height: 2133, type: 'image/jpeg' })
    expect(drawn).toEqual([[0, 0, 1600, 2133]])
    expect(close).toHaveBeenCalledOnce()
  })

  it('rejects a picture the browser cannot open', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn(async () => { throw new Error('The source image could not be decoded.') }))
    await expect(downscaleToWidth(new Blob([new Uint8Array([1])]), 1600)).rejects.toThrow(/could not be decoded/)
  })
})
