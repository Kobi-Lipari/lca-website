// WS03: the hero picture's preload. The build names the picture's AVIF files in
// hero-preload.json, and the tag the page function for `/` writes from it
// carries the same srcset and sizes the page draws (domain/events/heroPicture.ts).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { HERO_PICTURES, HERO_PICTURE_NAME, HERO_PICTURE_SIZES, HERO_PICTURE_WIDTHS, HERO_STILL_SIZES, heroPreloadTag } from '../../domain/events/heroPicture'
import { heroPictureInBuild, heroPreloadManifest } from '../../vite.config'
import { DECLARED_SWITCHES, applyFlagOverrides, homeV2Parts, type Features } from '@/lib/features'

const ROOT = join(__dirname, '../..')

describe('heroPreloadManifest', () => {
  it('lists the hero picture\'s AVIF files by width, with the build\'s own addresses', () => {
    const names = [
      'assets/LCA_Slide_3-1600-aB3dE.avif', 'assets/LCA_Slide_3-640-xY9z.avif', 'assets/LCA_Slide_3-1024-q1.avif',
      'assets/LCA_Slide_3-640-xY9z.webp', 'assets/LCA_Slide_1-640-zz.avif', 'assets/LCA_Slide_2-640-zz.avif', 'assets/index-abc.js', 'index.html',
    ]
    // Slide 3 is the hall photo the live hero draws, and only at the widths it offers: the 1600 file is not in its srcset, so it is not in the preload.
    expect(heroPreloadManifest(names)).toEqual({
      avif: [
        { src: '/assets/LCA_Slide_3-640-xY9z.avif', width: 640 },
        { src: '/assets/LCA_Slide_3-1024-q1.avif', width: 1024 },
      ],
      sizes: '100vw',
    })
  })

  it('lists slide 1 at all three widths with the older hero\'s sizes for a build that draws the older still hero', () => {
    const names = ['assets/LCA_Slide_1-1600-aB3dE.avif', 'assets/LCA_Slide_1-640-xY9z.avif', 'assets/LCA_Slide_1-1024-q1.avif', 'assets/LCA_Slide_3-640-zz.avif', 'assets/LCA_Slide_1-640-xY9z.webp']
    expect(heroPreloadManifest(names, 'still')).toEqual({
      avif: [
        { src: '/assets/LCA_Slide_1-640-xY9z.avif', width: 640 },
        { src: '/assets/LCA_Slide_1-1024-q1.avif', width: 1024 },
        { src: '/assets/LCA_Slide_1-1600-aB3dE.avif', width: 1600 },
      ],
      sizes: HERO_STILL_SIZES,
    })
    expect(HERO_PICTURES.still.sizes).toBe('(max-width: 695px) 696px, 100vw')
  })

  it('lists nothing for a bundle without the picture', () => {
    expect(heroPreloadManifest(['assets/index-abc.js'])).toEqual({ avif: [], sizes: '100vw' })
  })
})

describe('heroPreloadTag', () => {
  const manifest = { avif: [{ src: '/assets/b-1024.avif', width: 1024 }, { src: '/assets/a-640.avif', width: 640 }] }

  it('writes one image preload with the srcset, the page\'s sizes and a high priority, AVIF only', () => {
    expect(heroPreloadTag(manifest)).toBe(
      `<link rel="preload" as="image" type="image/avif" imagesrcset="/assets/a-640.avif 640w, /assets/b-1024.avif 1024w" imagesizes="${HERO_PICTURE_SIZES}" fetchpriority="high" />`,
    )
  })

  it('writes the sizes the manifest names, so the preload matches the hero the build draws, and the live hero\'s when none is named', () => {
    const still = { avif: [{ src: '/assets/a-696.avif', width: 696 }], sizes: HERO_STILL_SIZES }
    expect(heroPreloadTag(still)).toContain(`imagesizes="${HERO_STILL_SIZES}"`)
    expect(heroPreloadTag({ avif: still.avif })).toContain(`imagesizes="${HERO_PICTURE_SIZES}"`)
    expect(heroPreloadTag({ ...still, sizes: '"><script>' })).not.toContain('"><script>')
  })

  it('writes nothing for an empty list, and refuses an address that is not on this site', () => {
    expect(heroPreloadTag({ avif: [] })).toBeNull()
    expect(heroPreloadTag({ avif: [{ src: 'https://elsewhere.example/a.avif', width: 640 }] })).toBeNull()
  })

  it('escapes what it writes into the attribute', () => {
    expect(heroPreloadTag({ avif: [{ src: '/a"><script>.avif', width: 640 }] })).not.toContain('"><script>')
  })
})

describe('the page and the preload name one picture', () => {
  const hero = readFileSync(join(ROOT, 'src/components/home/HomeHero.tsx'), 'utf8')

  it('draws the live hero with the sizes the preload writes, both in the 100vw the section fills', () => {
    expect(HERO_PICTURE_SIZES).toBe('100vw')
    expect(hero.match(/sizes=\{HERO_PICTURE_SIZES\}/g)).toHaveLength(2) // the built-in photo and a chosen one
  })

  it('draws the live hero from the slide the preload names, at the widths the preload keeps and no others', () => {
    const files = [...hero.matchAll(/assets\/generated\/(LCA_Slide_\d)-(\d+)\.(avif|webp)'/g)].map((m) => [m[1], Number(m[2])] as const)
    expect(files.length).toBeGreaterThan(0)
    for (const [slide, width] of files) {
      expect(slide).toBe(HERO_PICTURE_NAME)
      expect(HERO_PICTURE_WIDTHS as readonly number[]).toContain(width)
    }
    expect(new Set(files.map(([, w]) => w))).toEqual(new Set(HERO_PICTURE_WIDTHS))
  })

  it('keeps the older still hero on its own sizes, which have no preload', () => {
    expect(readFileSync(join(ROOT, 'src/pages/HomePage.tsx'), 'utf8')).toContain('sizes: HERO_STILL_SIZES')
  })

  it('is the hero the app ships: the new home top is on, so the slide the preload names is the one drawn', async () => {
    const { FEATURES } = await import('@/lib/features')
    expect(FEATURES.homeTopV2 && FEATURES.newHome && FEATURES.newLook).toBe(true)
  })
})

describe('which hero a build draws, and so which picture it preloads', () => {
  const SOURCE = readFileSync(join(ROOT, 'src/lib/features.ts'), 'utf8')
  const FLAG_LISTS = [
    '', 'newLook', 'homeV2', 'newLook,homeV2', 'homeV2,newLook,-homeTopV2', '-newLook', '-newHome', 'homeTopV2', 'homeTopV2,newLook', 'newHome,homeV2', 'homeV2,-newLook', '-homeV2,newLook', 'homeV2,newLook,-newHome',
    // The accessibility builds' own lists.
    'newLook,themeHeritage,newNav,siteSearch,eventStrip,eventStripLive,liveMarker,newAbout,scanner2,aboutChampions,governanceTidy',
    'newLook,themeHeritage,newNav,siteSearch,eventStrip,eventStripLive,liveMarker,newAbout,scanner2,aboutChampions,governanceTidy,newHome,homeV2',
    '-newLook,-themeHeritage,-newNav,-mailOnePage,-mailRequestsTab,-newAbout,-aboutChampions,-newTournaments,-pageHeaderPhotos,-adminHome,-newNews',
  ]
  const real = (mode: string, flags: string): Features => {
    if (mode !== 'a11y') return homeV2Parts(DECLARED_SWITCHES)
    return applyFlagOverrides(homeV2Parts({ ...DECLARED_SWITCHES, homeV2: false }), 'a11y', flags)
  }
  const kindOf = (f: Features) => (f.homeTopV2 && f.newHome && f.newLook ? 'hall' : 'still')

  it('is the new top, the hall photo, for the site as shipped, and the older still hero for the accessibility build that holds the new top off', () => {
    expect(heroPictureInBuild(SOURCE, 'production', undefined)).toBe('hall')
    expect(heroPictureInBuild(SOURCE, 'a11y', FLAG_LISTS[13])).toBe('still')
    expect(heroPictureInBuild(SOURCE, 'a11y', FLAG_LISTS[14])).toBe('hall')
  })

  it.each(FLAG_LISTS)('agrees with the real switches in the accessibility build %#', (flags) => {
    expect(heroPictureInBuild(SOURCE, 'a11y', flags)).toBe(kindOf(real('a11y', flags)))
  })

  it('agrees with the real switches in every other mode, whatever the list says', () => {
    for (const flags of ['', 'newLook,homeV2', '-newLook']) expect(heroPictureInBuild(SOURCE, 'production', flags)).toBe(kindOf(real('production', flags)))
    expect(heroPictureInBuild(SOURCE, 'development', undefined)).toBe(kindOf(real('development', '')))
  })

  it('holds homeV2 off in the accessibility build as the real switches do: features.ts still says so', () => {
    expect(SOURCE).toMatch(/const A11Y_UNLESS_NAMED = \{ homeV2: false,/)
  })

  it('stops the build when features.ts does not set a switch once', () => {
    expect(() => heroPictureInBuild('const x = 1', 'production', undefined)).toThrow('should set newLook once')
  })
})
