// WS03: the hero picture's preload. The build names the picture's AVIF files in
// hero-preload.json, and the tag the page function for `/` writes from it
// carries the same srcset and sizes the page draws (domain/events/heroPicture.ts).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { HERO_PICTURE_SIZES, heroPreloadTag } from '../../domain/events/heroPicture'
import { heroPreloadManifest } from '../../vite.config'

const ROOT = join(__dirname, '../..')

describe('heroPreloadManifest', () => {
  it('lists the hero picture\'s AVIF files by width, with the build\'s own addresses', () => {
    const names = [
      'assets/LCA_Slide_1-1600-aB3dE.avif', 'assets/LCA_Slide_1-640-xY9z.avif', 'assets/LCA_Slide_1-1024-q1.avif',
      'assets/LCA_Slide_1-640-xY9z.webp', 'assets/LCA_Slide_2-640-zz.avif', 'assets/index-abc.js', 'index.html',
    ]
    expect(heroPreloadManifest(names)).toEqual({
      avif: [
        { src: '/assets/LCA_Slide_1-640-xY9z.avif', width: 640 },
        { src: '/assets/LCA_Slide_1-1024-q1.avif', width: 1024 },
        { src: '/assets/LCA_Slide_1-1600-aB3dE.avif', width: 1600 },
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
  it('draws the hero still with the sizes the preload writes', () => {
    expect(readFileSync(join(ROOT, 'src/pages/HomePage.tsx'), 'utf8')).toContain('sizes: HERO_PICTURE_SIZES')
  })
})
