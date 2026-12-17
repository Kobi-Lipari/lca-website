// WS03: the hero picture's preload. The build names the picture's AVIF files in
// hero-preload.json, and the tag the page function for `/` writes from it
// carries the same srcset and sizes the page draws (domain/events/heroPicture.ts).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { HERO_PICTURE_NAME, HERO_PICTURE_SIZES, HERO_PICTURE_WIDTHS, heroPreloadTag } from '../../domain/events/heroPicture'
import { heroPreloadManifest } from '../../vite.config'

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
    })
  })

  it('lists nothing for a bundle without the picture', () => {
    expect(heroPreloadManifest(['assets/index-abc.js'])).toEqual({ avif: [] })
  })
})

describe('heroPreloadTag', () => {
  const manifest = { avif: [{ src: '/assets/b-1024.avif', width: 1024 }, { src: '/assets/a-640.avif', width: 640 }] }

  it('writes one image preload with the srcset, the page\'s sizes and a high priority, AVIF only', () => {
    expect(heroPreloadTag(manifest)).toBe(
      `<link rel="preload" as="image" type="image/avif" imagesrcset="/assets/a-640.avif 640w, /assets/b-1024.avif 1024w" imagesizes="${HERO_PICTURE_SIZES}" fetchpriority="high" />`,
    )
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
