// domain/events/heroPicture.ts
//
// The homepage hero's picture, as the page and the server both name it: the
// page draws slide 1 through ResponsiveImage with this `sizes`, and the page
// function for `/` writes a preload for the same files with the same `sizes`,
// so the browser fetches one file, not two. The files' addresses carry the
// build's hashes, so the build writes them into HERO_PRELOAD_FILE (vite.config.ts)
// and the page function reads that, never a name written by hand.

/** The `sizes` of the hero's picture: drawn 696 pixels wide on a narrow screen, across the screen on a wide one. */
export const HERO_PICTURE_SIZES = '(max-width: 695px) 696px, 100vw'

/** The file the build writes beside the site, naming the hero picture's files. */
export const HERO_PRELOAD_FILE = 'hero-preload.json'

/** The hero photo's generated files that the build names: LCA_Slide_1 at each width. */
export const HERO_PICTURE_NAME = 'LCA_Slide_1'

export interface HeroPreloadFile {
  src: string
  width: number
}

export interface HeroPreloadManifest {
  avif: HeroPreloadFile[]
}

/** The head's preload tag for the hero picture: the AVIF files, which a browser that cannot show AVIF never fetches. */
export function heroPreloadTag(manifest: HeroPreloadManifest): string | null {
  const files = [...manifest.avif].filter((f) => f.width > 0 && f.src.startsWith('/')).sort((a, b) => a.width - b.width)
  if (files.length === 0) return null
  const escape = (v: string) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const srcset = files.map((f) => `${escape(f.src)} ${f.width}w`).join(', ')
  return `<link rel="preload" as="image" type="image/avif" imagesrcset="${srcset}" imagesizes="${escape(HERO_PICTURE_SIZES)}" fetchpriority="high" />`
}
