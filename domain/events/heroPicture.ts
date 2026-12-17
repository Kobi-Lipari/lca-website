// domain/events/heroPicture.ts
//
// The homepage hero's picture, as the page and the server both name it: the
// page draws its photo through ResponsiveImage with a `sizes` and a list of
// widths, and the page function for `/` writes a preload for the same files
// with the same `sizes`, so the browser fetches one file, not two. The files'
// addresses carry the build's hashes, so the build writes them into
// HERO_PRELOAD_FILE (vite.config.ts) with the `sizes`, and the page function
// reads that, never a name written by hand.
//
// A build draws one of two heroes, and the preload follows the one it draws
// (heroPictureInBuild in vite.config.ts): the new top of the page (HomeTopV2),
// which the site ships, draws the hall photo (slide 3); the older still hero
// (HomePage.tsx), which a build with the new top off draws, draws slide 1.

import { escapeHtmlAttribute } from '../format/html'

/** The `sizes` of the live hero's picture (HomeTopV2): it fills the section, which is never wider than the window. */
export const HERO_PICTURE_SIZES = '100vw'

/** The widths the live hero offers the browser, which the preload offers too: a preload with another list would fetch a second file. */
export const HERO_PICTURE_WIDTHS = [640, 1024] as const

/** The `sizes` of the older still hero (HomePage.tsx, slide 1), which the new top replaced: drawn 696 pixels wide on a narrow screen, across the screen on a wide one. A build that still draws it is preloaded for it. */
export const HERO_STILL_SIZES = '(max-width: 695px) 696px, 100vw'

/** The file the build writes beside the site, naming the hero picture's files. */
export const HERO_PRELOAD_FILE = 'hero-preload.json'

/** The hero photo's generated files that the build names: LCA_Slide_3, the hall photo the live hero draws, at the widths it offers. */
export const HERO_PICTURE_NAME = 'LCA_Slide_3'

export interface HeroPreloadFile {
  src: string
  width: number
}

export interface HeroPreloadManifest {
  avif: HeroPreloadFile[]
  /** The `sizes` the hero draws its picture with; HERO_PICTURE_SIZES for a file written before the build named it. */
  sizes?: string
}

/** The two heroes a build can draw: the live new top (the hall photo) and the older still hero (slide 1). */
export type HeroKind = 'hall' | 'still'

/** What each hero draws: the slide, the widths it offers the browser and its `sizes`. */
export const HERO_PICTURES: Record<HeroKind, { name: string; widths: readonly number[]; sizes: string }> = {
  hall: { name: HERO_PICTURE_NAME, widths: HERO_PICTURE_WIDTHS, sizes: HERO_PICTURE_SIZES },
  still: { name: 'LCA_Slide_1', widths: [640, 1024, 1600], sizes: HERO_STILL_SIZES },
}

/** The head's preload tag for the hero picture: the AVIF files, which a browser that cannot show AVIF never fetches. */
export function heroPreloadTag(manifest: HeroPreloadManifest): string | null {
  const files = [...manifest.avif].filter((f) => f.width > 0 && f.src.startsWith('/')).sort((a, b) => a.width - b.width)
  if (files.length === 0) return null
  const srcset = files.map((f) => `${escapeHtmlAttribute(f.src)} ${f.width}w`).join(', ')
  return `<link rel="preload" as="image" type="image/avif" imagesrcset="${srcset}" imagesizes="${escapeHtmlAttribute(manifest.sizes ?? HERO_PICTURE_SIZES)}" fetchpriority="high" />`
}
