// How bright a photo is behind the words, read from pixels (src/areas/admin/sitePhotoMeasure.ts): the lightest part of each
// frame at the chosen focus point, and the cover chosen from it.
import { describe, expect, it } from 'vitest'
import { lightestBehindWords, measuredCover, type Pixels } from '../../src/areas/admin/sitePhotoMeasure'
import { SCRIM_MAX, SCRIM_MIN, readingRatio } from '../../domain/settings/sitePhotos'

/** A picture of `width` by `height` that is one colour. */
function flat(width: number, height: number, v: number): Pixels {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < width * height; i += 1) data.set([v, v, v, 255], i * 4)
  return { data, width, height }
}

/** A picture that is black except for a white block over the given share of its width, on the right. */
function whiteOnRight(width: number, height: number, share: number): Pixels {
  const px = flat(width, height, 0)
  const from = Math.floor(width * (1 - share))
  for (let y = 0; y < height; y += 1) for (let x = from; x < width; x += 1) (px.data as Uint8ClampedArray).set([255, 255, 255, 255], (y * width + x) * 4)
  return px
}

describe('measuring a photo behind the words', () => {
  it('asks for the least cover for a black photo and the most for a white one', () => {
    expect(measuredCover('homeTop', flat(320, 240, 0), 50, 50)).toBe(SCRIM_MIN)
    const white = measuredCover('homeTop', flat(320, 240, 255), 50, 50)
    expect(white).toBeGreaterThanOrEqual(0.7)
    expect(white).toBeLessThanOrEqual(SCRIM_MAX)
    expect(readingRatio(1, white)).toBeGreaterThanOrEqual(5)
  })
  it('follows the focus point: a bright patch only counts while the frame shows it', () => {
    // 2000 by 500 is wider than both frames' shape, so the frames show a part of it and the focus point picks which.
    const px = whiteOnRight(400, 100, 0.2)
    const left = lightestBehindWords('homeTop', px, 0, 50)
    const right = lightestBehindWords('homeTop', px, 100, 50)
    expect(right).toBeGreaterThan(left)
  })
  it('measures the phone frame as well as the wide one', () => {
    // A tall picture: the wide frame sees a thin black strip across its middle, the phone frame sees more of it.
    const px = flat(200, 400, 0)
    for (let y = 0; y < 60; y += 1) for (let x = 0; x < 200; x += 1) (px.data as Uint8ClampedArray).set([255, 255, 255, 255], (y * 200 + x) * 4)
    expect(lightestBehindWords('homeTop', px, 50, 0)).toBe(1)
    expect(lightestBehindWords('homeTop', px, 50, 100)).toBe(0)
  })
})
