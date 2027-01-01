// The photo behind the page headers (switch pageHeaderPhotos): the settings in src/lib/pageHeaderPhotos.ts, and the words' contrast over each
// page's photo and navy shade, measured from the photo files themselves at nine widths from a phone to a wide desktop. A change of photo,
// focus point or shade strength that takes any line of words (breadcrumb, "Since 1909" mark, title, line under the title) under 4.5 to 1 fails here.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  FALL_FROM_PX, HEADER_PHOTOS, HEADER_PHOTO_PAGES, SOFTENING_CSS, SOFTENING_PX_AT_1280, evenShadeCss, fallShadeCss, shadeAt,
} from '../../src/lib/pageHeaderPhotos'
import { ABOUT_WORDS, LINES, measureHeader } from './pageHeaderContrast'

const ROOT = join(__dirname, '../..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')

describe('the page header photo settings', () => {
  it('gives the five most used pages a different photo each, and every page a crop of its own', () => {
    expect(HEADER_PHOTO_PAGES.slice(0, 5)).toEqual(['tournaments', 'clubs', 'news', 'membership', 'scholastic'])
    expect(HEADER_PHOTO_PAGES.slice(0, 5).map((p) => HEADER_PHOTOS[p].slide).sort()).toEqual([1, 2, 3, 4, 5])
    const crops = HEADER_PHOTO_PAGES.map((p) => { const h = HEADER_PHOTOS[p]; return `${h.slide} ${h.focusX} ${h.focusY} ${h.zoom ?? 1}` })
    expect(new Set(crops).size).toBe(HEADER_PHOTO_PAGES.length)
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
      // A flat page (controls on its right) holds its shade to the edge; every other falls away.
      if (s.flat) expect(shadeAt(page, 1280, 1280)).toBe(s.fallShade)
      else {
        expect(shadeAt(page, 1280, 1062)).toBeGreaterThan(0)
        expect(shadeAt(page, 1280, 1062)).toBeLessThan(s.fallShade)
        expect(shadeAt(page, 1280, 1280)).toBe(0)
      }
      expect(evenShadeCss(page)).toBe(`rgba(13,19,34,${s.evenShade})`)
      expect(fallShadeCss(page)).toContain(`rgba(13,19,34,${s.fallShade}) 0px`)
      expect(fallShadeCss(page)).toContain(s.flat ? `rgba(13,19,34,${s.fallShade}) 100%` : 'rgba(13,19,34,0) 100%')
    }
  })
})

describe('the words over the photo, from the files', () => {
  const widths = [360, 390, 640, 900, 901, 1024, 1280, 1440, 1920]

  it('measures nine widths on every page, both sides of the 901 pixel change', () => {
    for (const page of [...HEADER_PHOTO_PAGES, ...ABOUT_WORDS]) expect(Object.keys(LINES[page]).map(Number)).toEqual(widths)
  })

  const pairs = [...HEADER_PHOTO_PAGES.map((page) => ({ page, words: page })), ...ABOUT_WORDS.map((words) => ({ page: 'about' as const, words }))]
  for (const { page, words } of pairs) {
    it(`${words}: every line of words holds 4.5 to 1 at the 5th percentile of the pixels behind it, at every width`, () => {
      for (const width of widths) {
        const lines = measureHeader(page, width, words)
        // Every width has at least the breadcrumb (or the phone's back link), the title and the line under it.
        for (const kind of ['breadcrumb', 'title', 'subtitle']) expect(lines.some((l) => l.kind === kind), `${words} at ${width} has a ${kind}`).toBe(true)
        for (const line of lines) expect(line.worst5, `${words} at ${width}, ${line.kind}`).toBeGreaterThanOrEqual(4.5)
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
  it('pass their page to the header, directly or through GovLayout', () => {
    const direct: [string, string][] = [
      ['src/pages/TournamentsPage.tsx', 'tournaments'], ['src/areas/events/components/discovery/EventsDiscovery.tsx', 'tournaments'],
      ['src/areas/clubs/components/ClubDirectory.tsx', 'clubs'], ['src/areas/clubs/components/DirectoryLoading.tsx', 'clubs'],
      ['src/pages/NewsFeedPage.tsx', 'news'], ['src/pages/NewsPage.tsx', 'news'],
      ['src/pages/MembershipPage.tsx', 'membership'], ['src/pages/NewMembershipPage.tsx', 'membership'],
      ['src/pages/ScholasticPage.tsx', 'scholastic'], ['src/pages/BecomeSponsorPage.tsx', 'sponsor'], ['src/pages/ContactPage.tsx', 'contact'],
      ['src/pages/ResultsPage.tsx', 'results'], ['src/pages/SupportPage.tsx', 'support'], ['src/pages/GlossaryPage.tsx', 'glossary'],
    ]
    for (const [file, page] of direct) expect(read(file), file).toContain(`photo="${page}"`)
    const gov = read('src/areas/governance/components/GovLayout.tsx')
    // Every page of the About area has one photo, About LCA's: the frame most of them share names it, as do a record's reading view and State champions.
    expect(gov).toContain('<PageHero photo="about"')
    for (const file of ['AboutPage', 'AboutChampionsPage', 'BoardPage', 'BylawsPage', 'MinutesPage', 'RecordsPage', 'AnnualMeetingPage', 'HistoryPage', 'LongerHistoryPage']) expect(read(`src/pages/${file}.tsx`), file).toContain('<GovLayout')
    expect(read('src/areas/governance/components/RecordFrame.tsx')).toContain('<PageHero photo="about"')
    expect(read('src/pages/ChampionsPage.tsx')).toContain('photo="about"')
  })
})
