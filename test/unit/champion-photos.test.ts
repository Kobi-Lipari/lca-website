// test/unit/champion-photos.test.ts
//
// The sized copies of the champions' photographs (scripts/images.mjs
// champions): every full-size photograph in public/champions/photos has four
// WebP copies beside it, of the boxes the pages draw it in, and
// src/lib/championPhotos.ts names them.
//
// - every photograph has its 64x80, 128x160, 160x208 and 320x416 copy, each
//   with the width and height of its name (read from the WebP header) and
//   no larger than 30,000 bytes
// - the thumbnails (64 and 128 wide) are each under 10,000 bytes, so a page
//   of them is a fraction of the full-size files
// - championPhotoSet gives the thumbnail and lead sets for a photograph of
//   the folder, and null for any other address
// - the pages that draw a champion's photograph use ChampionPhoto, with the
//   size they draw it at, and no page draws the full-size file in an img
//
// Nothing here loads sharp: the WebP headers are read byte by byte.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { championPhotoSet } from '../../src/lib/championPhotos'

const ROOT = join(__dirname, '../..')
const DIR = join(ROOT, 'public/champions/photos')
const photos = readdirSync(DIR).filter((f) => /^(state|scholastic)-.+\.jpg$/.test(f))
const BOXES = [[64, 80], [128, 160], [160, 208], [320, 416]] as const

/** A lossy WebP's width and height, from its VP8 chunk. */
function dimensions(file: string): [number, number] {
  const b = readFileSync(file)
  expect(b.toString('latin1', 0, 4)).toBe('RIFF')
  expect(b.toString('latin1', 8, 12)).toBe('WEBP')
  expect(b.toString('latin1', 12, 16)).toBe('VP8 ')
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]
}

describe('the sized copies of the champions\' photographs', () => {
  it('are four for each of the photographs, of the size in their names', () => {
    expect(photos.length).toBeGreaterThanOrEqual(30)
    for (const photo of photos) {
      for (const [w, h] of BOXES) {
        const file = join(DIR, `${photo.replace(/\.jpg$/, '')}-${w}x${h}.webp`)
        expect(dimensions(file), file).toEqual([w, h])
        expect(statSync(file).size, file).toBeLessThanOrEqual(30_000)
        if (w <= 128) expect(statSync(file).size, file).toBeLessThan(10_000)
      }
    }
    expect(readdirSync(DIR).filter((f) => f.endsWith('.webp')).length).toBe(photos.length * 4)
  })

  it('make a thumbnail much smaller than the photograph it is cut from', () => {
    const big = photos.filter((p) => statSync(join(DIR, p)).size > 50_000)
    expect(big.length).toBeGreaterThanOrEqual(3)
    for (const photo of big) expect(statSync(join(DIR, photo.replace(/\.jpg$/, '-128x160.webp'))).size * 10).toBeLessThan(statSync(join(DIR, photo)).size)
  })
})

describe('championPhotoSet', () => {
  it('names the thumbnail\'s two copies, by width, with the box as the sizes', () => {
    expect(championPhotoSet('/champions/photos/state-2021-dex-webster.jpg', 'thumb')).toEqual({
      src: '/champions/photos/state-2021-dex-webster-64x80.webp',
      srcSet: '/champions/photos/state-2021-dex-webster-64x80.webp 64w, /champions/photos/state-2021-dex-webster-128x160.webp 128w',
      sizes: '64px',
    })
  })

  it('names the lead photograph\'s two copies', () => {
    expect(championPhotoSet('/champions/photos/state-2026-dr-robert-forney.jpg', 'lead')).toEqual({
      src: '/champions/photos/state-2026-dr-robert-forney-160x208.webp',
      srcSet: '/champions/photos/state-2026-dr-robert-forney-160x208.webp 160w, /champions/photos/state-2026-dr-robert-forney-320x416.webp 320w',
      sizes: '160px',
    })
  })

  it('has none for a photograph anywhere else, or of another kind', () => {
    for (const url of ['https://example.org/p.jpg', '/champions/photos/other.jpg', '/champions/photos/state-1.png', '/champions/photos/x/state-1.jpg', '']) {
      expect(championPhotoSet(url, 'thumb'), url).toBeNull()
    }
  })
})

describe('the pages that draw a champion\'s photograph', () => {
  const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')

  it('use ChampionPhoto at the size they draw it, the lead one at once', () => {
    expect(read('src/pages/ChampionsPage.tsx')).toMatch(/<ChampionPhoto url=\{e\.photoUrl\}[^>]*size="thumb" width=\{64\} height=\{80\}/)
    expect(read('src/areas/events/components/HonorBoard.tsx')).toMatch(/<ChampionPhoto url=\{entry\.photoUrl\}[^>]*size="thumb" width=\{64\} height=\{80\}/)
    expect(read('src/areas/events/components/ChampionHeadlines.tsx')).toMatch(/<ChampionPhoto url=\{entry\.photoUrl\}[^>]*size="lead" width=\{160\} height=\{208\} eager/)
    for (const file of ['src/pages/ChampionsPage.tsx', 'src/areas/events/components/HonorBoard.tsx', 'src/areas/events/components/ChampionHeadlines.tsx']) {
      expect(read(file), file).not.toMatch(/<img[^>]*photoUrl/)
    }
  })
})
