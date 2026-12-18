// The photo behind five page headers (switch pageHeaderPhotos): the settings in src/lib/pageHeaderPhotos.ts, and the words' contrast over each
// page's photo and navy shade, measured from the photo files themselves at nine widths from a phone to a wide desktop. A change of photo,
// focus point or shade strength that takes any line of words (breadcrumb, "Since 1915" mark, title, line under the title) under 4.5 to 1 fails here.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  FALL_FROM_PX, HEADER_PHOTOS, HEADER_PHOTO_PAGES, SOFTENING_CSS, SOFTENING_PX_AT_1280, evenShadeCss, fallShadeCss, shadeAt,
} from '../../src/lib/pageHeaderPhotos'
import { LINES, measureHeader } from './pageHeaderContrast'

const ROOT = join(__dirname, '../..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')

describe('the page header photo settings', () => {
  it('names five pages, each with a different one of the five hall photos', () => {
    expect([...HEADER_PHOTO_PAGES]).toEqual(['scholastic', 'membership', 'sponsor', 'about', 'champions'])
    const slides = HEADER_PHOTO_PAGES.map((p) => HEADER_PHOTOS[p].slide)
    expect([...slides].sort()).toEqual([1, 2, 3, 4, 5])
  })

  it('keeps every focus point inside the photo and every shade between 40 and 95 percent', () => {
    for (const page of HEADER_PHOTO_PAGES) {
      const s = HEADER_PHOTOS[page]
      for (const v of [s.focusX, s.focusY]) expect(v >= 0 && v <= 100).toBe(true)
      for (const v of [s.evenShade, s.fallShade]) expect(v >= 0.4 && v <= 0.95).toBe(true)
    }
  })

  it('softens at the repo\'s Light level: 1.4 px at 1280 wide, scaled with the width', () => {
    expect(SOFTENING_PX_AT_1280).toBe(1.4)
    expect(SOFTENING_CSS).toBe(`${(1.4 / 1280) * 100}vw`)
    expect((parseFloat(SOFTENING_CSS) / 100) * 1280).toBeCloseTo(1.4, 6)
    expect((parseFloat(SOFTENING_CSS) / 100) * 390).toBeCloseTo(0.4266, 3)
  })

  it('draws the shade even below 901 pixels, and from 901 even to the end of the words and then falling to nothing', () => {
    expect(FALL_FROM_PX).toBe(901)
    for (const page of HEADER_PHOTO_PAGES) {
      const s = HEADER_PHOTOS[page]
      expect(shadeAt(page, 390, 5)).toBe(s.evenShade)
      expect(shadeAt(page, 390, 385)).toBe(s.evenShade)
      expect(shadeAt(page, 1280, 5)).toBe(s.fallShade)
      expect(shadeAt(page, 1280, 844)).toBe(s.fallShade)
      expect(shadeAt(page, 1280, 1062)).toBeGreaterThan(0)
      expect(shadeAt(page, 1280, 1062)).toBeLessThan(s.fallShade)
      expect(shadeAt(page, 1280, 1280)).toBe(0)
      expect(evenShadeCss(page)).toBe(`rgba(13,19,34,${s.evenShade})`)
      expect(fallShadeCss(page)).toContain(`rgba(13,19,34,${s.fallShade}) 0px`)
      expect(fallShadeCss(page)).toContain('rgba(13,19,34,0) 100%')
    }
  })
})

describe('the words over the photo, from the files', () => {
  const widths = [360, 390, 640, 900, 901, 1024, 1280, 1440, 1920]

  it('measures nine widths on every page, both sides of the 901 pixel change', () => {
    for (const page of HEADER_PHOTO_PAGES) expect(Object.keys(LINES[page]).map(Number)).toEqual(widths)
  })

  for (const page of HEADER_PHOTO_PAGES) {
    it(`${page}: every line of words holds 4.5 to 1 at the 5th percentile of the pixels behind it, at every width`, () => {
      for (const width of widths) {
        const lines = measureHeader(page, width)
        // Every width has at least the breadcrumb (or the phone's back link), the title and the line under it.
        for (const kind of ['breadcrumb', 'title', 'subtitle']) expect(lines.some((l) => l.kind === kind), `${page} at ${width} has a ${kind}`).toBe(true)
        for (const line of lines) expect(line.worst5, `${page} at ${width}, ${line.kind}`).toBeGreaterThanOrEqual(4.5)
      }
    }, 60_000)
  }

  it('would catch a shade that is too light', () => {
    const s = HEADER_PHOTOS.membership
    const kept = { even: s.evenShade, fall: s.fallShade }
    try {
      s.evenShade = 0.45
      s.fallShade = 0.45
      const worst = Math.min(...(measureHeader('membership', 901)).map((l) => l.worst5))
      expect(worst).toBeLessThan(4.5)
    } finally {
      s.evenShade = kept.even
      s.fallShade = kept.fall
    }
  })
})

describe('the pages that carry a photo', () => {
  it('pass their page to the header: Scholastic, Membership, Become a sponsor, and About LCA and State champions through GovLayout', () => {
    expect(read('src/pages/ScholasticPage.tsx')).toContain('photo="scholastic"')
    expect(read('src/pages/MembershipPage.tsx')).toContain('photo="membership"')
    expect(read('src/pages/BecomeSponsorPage.tsx')).toContain('photo="sponsor"')
    expect(read('src/areas/governance/components/GovLayout.tsx')).toContain("photo={page === 'about' || page === 'champions' ? page : undefined}")
    expect(read('src/pages/AboutPage.tsx')).toContain('page="about"')
    expect(read('src/pages/ChampionsPage.tsx')).toContain('page="champions"')
  })
})
