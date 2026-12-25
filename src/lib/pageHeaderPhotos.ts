// src/lib/pageHeaderPhotos.ts
//
// The one place that says which of the site's five hall photos sits behind which page header (switch pageHeaderPhotos), where
// the crop is centered, and how strong the navy shade over it is. Change the photo or the focus point here and nowhere else;
// then run test/unit/page-header-photos.test.ts, which measures the words' contrast over the photo again and fails when a
// change takes a line of words under 4.5 to 1. The shade strength is the least that keeps every line at 4.5 to 1 or better,
// plus a point of margin; a lighter photo needs a stronger shade.
//
// The photos are the five in src/assets (LCA_Slide_1 to LCA_Slide_5; Slide 3 is the Home hero's). The pictures themselves are
// drawn by src/components/PageHeaderPhoto.tsx; this file holds only numbers and no file, so a test can read it in node.

/** The pages that carry a photo in their header, the five most used first (each of those has a photo of its own). */
export const HEADER_PHOTO_PAGES = [
  'tournaments', 'clubs', 'news', 'membership', 'scholastic',
  'about', 'champions', 'sponsor', 'contact', 'board', 'bylaws', 'minutes', 'results', 'support', 'glossary',
] as const
export type HeaderPhotoPage = (typeof HEADER_PHOTO_PAGES)[number]

/** Which of the five hall photos (1 to 5). */
export type SlideNumber = 1 | 2 | 3 | 4 | 5

export interface HeaderPhotoSetting {
  /** The hall photo behind this page's header. */
  slide: SlideNumber
  /** What stays in view when the photo is cropped to the header's wide, short shape, as percents from the left and from the top. */
  focusX: number
  focusY: number
  /** How much larger than its box the photo is drawn, from the focus point: a closer crop, so a photo used twice does not look the same twice. PHOTO_ZOOM when left out. */
  zoom?: number
  /** For a header with controls on its right: the shade stays even all the way across instead of falling away. */
  flat?: boolean
  /** The navy's strength (0 to 1) below 901 pixels, where it is even across the header. */
  evenShade: number
  /** The navy's strength (0 to 1) from 901 pixels, where it holds to the end of the words and then falls to nothing. */
  fallShade: number
}

/**
 * The photo, crop and shade of each page. Slide 3 is the Home hero's photo, on About LCA, the page that says who the association is.
 * Each strength is the least that held 4.5 to 1 on every line of words at every width measured (360 to 1920 pixels, in a browser and
 * in test/unit/page-header-photos.test.ts), plus one point (0.01) of margin. About LCA's even shade was raised two points, from 0.69 to 0.71: at 320 pixels wide, a width the file
 * measure does not take, the "Since 1915" mark sits over a brighter part of the photo and the browser measure in
 * test/a11y/page-header-photos.spec.ts read 4.47 to 1 at 0.69.
 */
export const HEADER_PHOTOS: Record<HeaderPhotoPage, HeaderPhotoSetting> = {
  tournaments: { slide: 5, focusX: 50, focusY: 58, flat: true, evenShade: 0.81, fallShade: 0.81 },
  clubs: { slide: 4, focusX: 100, focusY: 45, evenShade: 0.66, fallShade: 0.66 },
  news: { slide: 3, focusX: 50, focusY: 50, zoom: 1.25, evenShade: 0.68, fallShade: 0.68 },
  membership: { slide: 1, focusX: 50, focusY: 55, evenShade: 0.7, fallShade: 0.7 },
  scholastic: { slide: 2, focusX: 50, focusY: 50, evenShade: 0.7, fallShade: 0.7 },
  about: { slide: 3, focusX: 85, focusY: 65, zoom: 1.6, evenShade: 0.68, fallShade: 0.68 },
  champions: { slide: 4, focusX: 80, focusY: 70, zoom: 1.6, evenShade: 0.71, fallShade: 0.71 },
  sponsor: { slide: 5, focusX: 18, focusY: 40, zoom: 1.6, evenShade: 0.65, fallShade: 0.65 },
  contact: { slide: 2, focusX: 82, focusY: 65, zoom: 1.6, evenShade: 0.69, fallShade: 0.69 },
  board: { slide: 1, focusX: 20, focusY: 45, zoom: 1.6, evenShade: 0.66, fallShade: 0.66 },
  bylaws: { slide: 4, focusX: 15, focusY: 60, zoom: 1.7, evenShade: 0.69, fallShade: 0.69 },
  minutes: { slide: 5, focusX: 85, focusY: 70, zoom: 1.7, evenShade: 0.71, fallShade: 0.71 },
  results: { slide: 2, focusX: 15, focusY: 40, zoom: 1.7, evenShade: 0.65, fallShade: 0.65 },
  support: { slide: 1, focusX: 85, focusY: 60, zoom: 1.7, evenShade: 0.68, fallShade: 0.68 },
  glossary: { slide: 3, focusX: 20, focusY: 70, zoom: 1.7, evenShade: 0.64, fallShade: 0.64 },
}

/** The softening: a blur of this many pixels at 1280 pixels wide (the repo's Light level, the least for a photo that shows people), scaled with the width. */
export const SOFTENING_PX_AT_1280 = 1.4
/** The same blur as a length that follows the window: 1.4 px at 1280, 0.43 px at 390. */
export const SOFTENING_CSS = `${(SOFTENING_PX_AT_1280 / 1280) * 100}vw`
/** The photo is drawn this much larger than its box, so the blur does not pale the edges. */
export const PHOTO_ZOOM = 1.03

/** From this width the shade falls away to the right; below it, the shade is even. The same 901 pixels as the Home hero's. */
export const FALL_FROM_PX = 901
/** How large a page's photo is drawn, as a multiple of its box. */
export const zoomOf = (page: HeaderPhotoPage): number => HEADER_PHOTOS[page].zoom ?? PHOTO_ZOOM

/** The navy of the site's ground. */
export const SHADE_RGB = '13,19,34'
/** The page's column is 1152 pixels wide (max-w-6xl) and the words end at most this far (pixels) from the column's left edge. */
export const COLUMN_PX = 1152
export const WORDS_END_PX = 780

/** The shade below 901 pixels. */
export function evenShadeCss(page: HeaderPhotoPage): string {
  return `rgba(${SHADE_RGB},${HEADER_PHOTOS[page].evenShade})`
}

/** The shade from 901 pixels: even to the end of the words (which follow the centered column), then falling to nothing at the right edge. */
export function fallShadeCss(page: HeaderPhotoPage): string {
  const m = HEADER_PHOTOS[page].fallShade
  if (HEADER_PHOTOS[page].flat) return `linear-gradient(90deg, rgba(${SHADE_RGB},${m}) 0px, rgba(${SHADE_RGB},${m}) 100%)`
  const plateau = `calc(max(0px, (100% - ${COLUMN_PX}px) / 2) + ${WORDS_END_PX}px)`
  return `linear-gradient(90deg, rgba(${SHADE_RGB},${m}) 0px, rgba(${SHADE_RGB},${m}) ${plateau}, rgba(${SHADE_RGB},0) 100%)`
}

/** The navy's strength (0 to 1) at `x` pixels from the left edge of a header `width` pixels wide, as the two rules above draw it. */
export function shadeAt(page: HeaderPhotoPage, width: number, x: number): number {
  const s = HEADER_PHOTOS[page]
  if (width < FALL_FROM_PX) return s.evenShade
  if (s.flat) return s.fallShade
  const plateau = Math.max(0, (width - COLUMN_PX) / 2) + WORDS_END_PX
  if (x <= plateau) return s.fallShade
  return plateau >= width ? s.fallShade : Math.max(0, s.fallShade * ((width - x) / (width - plateau)))
}
