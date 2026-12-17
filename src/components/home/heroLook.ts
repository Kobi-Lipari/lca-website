// src/components/home/heroLook.ts
//
// What the two hero switches draw (heroLook: the Community and energetic look; heroPhoto: the lighter photo), kept apart
// from HomeHero.tsx so each rule is read in one place. Plain constants; the page reads them only when its switch is on.
import type { CSSProperties } from 'react'

/**
 * The words heroLook puts in the top of the homepage. These need the association's approval before the switch is turned on;
 * change them here and nowhere else.
 */
export const HERO_LOOK_WORDS = {
  headline: 'Your next game is closer than you think.',
  line: 'Clubs meet every week across Louisiana. Find one near you and try your first tournament.',
} as const

/** heroLook's headline: the site's sans face, heavy, in place of the serif display face. */
export const HERO_LOOK_HEADING: CSSProperties = { fontWeight: 800, lineHeight: 1.06, letterSpacing: '-0.025em' }

/** The photo's filter with heroLook alone: brighter than today's 0.6, still dark enough under the words. heroPhoto takes the filter off. */
export const HERO_LOOK_PHOTO_FILTER = 'brightness(0.72) saturate(1)'

/** The shading with heroLook alone: a little lighter than today's, on the same side. */
export const HERO_LOOK_SHADE = 'linear-gradient(90deg, rgba(13,19,34,0.92), rgba(13,19,34,0.62))'

/** heroPhoto's shading: strong behind the words, easing off to the right, where the Next up panel carries its own glass. */
export const HERO_PHOTO_SHADE = 'linear-gradient(90deg, rgba(13,19,34,0.94) 0%, rgba(13,19,34,0.86) 42%, rgba(13,19,34,0.3) 100%)'

/** heroPhoto's crop: down to the boards. */
export const HERO_PHOTO_POSITION = '50% 78%'

/** The height of the clear photo band above the words on a phone (600 pixels and under), in pixels. */
export const HERO_PHOTO_BAND = 220

/** Phone option C: the height in pixels of the photo band the headline sits on, and its fade from a light veil at the top to solid navy at the bottom. */
export const PHONE_BAND_C = 250
export const PHONE_C_FADE = 'linear-gradient(180deg, rgba(13,19,34,0.55) 0%, rgba(13,19,34,0.8) 45%, #0D1322 100%)'
