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
  /** The small word above the headline in phone option C. */
  eyebrow: 'Louisiana chess',
  line: 'Clubs meet every week across Louisiana. Find one near you and try your first tournament.',
} as const

/** heroLook's headline: the site's sans face, heavy, in place of the serif display face. */
export const HERO_LOOK_HEADING: CSSProperties = { fontWeight: 800, lineHeight: 1.06, letterSpacing: '-0.025em' }

/** The shading with heroLook alone: a little lighter than today's, on the same side. */
export const HERO_LOOK_SHADE = 'linear-gradient(90deg, rgba(13,19,34,0.76), rgba(13,19,34,0.4))'

/** The shading with heroLook and heroPhoto together: lighter than heroPhoto's own, since the outlined words carry their own halo. */
export const HERO_LOOK_PHOTO_SHADE = 'linear-gradient(90deg, rgba(13,19,34,0.76) 0%, rgba(13,19,34,0.62) 45%, rgba(13,19,34,0.2) 100%)'

/** heroPhoto's shading: strong behind the words, easing off to the right, where the Next up panel carries its own glass. */
export const HERO_PHOTO_SHADE = 'linear-gradient(90deg, rgba(13,19,34,0.94) 0%, rgba(13,19,34,0.86) 42%, rgba(13,19,34,0.3) 100%)'

/** heroPhoto's crop: down to the boards. */
export const HERO_PHOTO_POSITION = '50% 78%'

/** The height of the clear photo band above the words on a phone (600 pixels and under), in pixels. */
export const HERO_PHOTO_BAND = 220

/** On a phone, heroLook draws the photo as a band this many pixels tall behind the headline, faded into the ground below it. */
export const HERO_LOOK_BAND = 330

/** The fade over that band, from a light veil at the top, where the photo shows clear, to a heavy one behind the headline (so its words keep at least 4.5 to 1), and on to the ground's own navy at the bottom: the light ground's, then the dark ground's. */
export const HERO_LOOK_FADE_LIGHT = 'linear-gradient(180deg, rgba(13,19,34,0.12) 0%, rgba(13,19,34,0.22) 8%, rgba(13,19,34,0.8) 15%, rgba(13,19,34,0.8) 34%, rgba(13,19,34,0.54) 50%, rgba(13,19,34,0.54) 85%, #0D1322 100%)'
export const HERO_LOOK_FADE_DARK = 'linear-gradient(180deg, rgba(11,14,21,0.12) 0%, rgba(11,14,21,0.22) 8%, rgba(11,14,21,0.8) 15%, rgba(11,14,21,0.8) 34%, rgba(11,14,21,0.54) 50%, rgba(11,14,21,0.54) 85%, #0B0E15 100%)'

/** heroLook's photo with heroPhoto off: dimmed a little less than today's 0.6 from 601 pixels, and on a phone the crop down to the boards, undimmed, under the fade. */
export const HERO_LOOK_ALONE_PHOTO = 'max-[600px]:object-[50%_78%] min-[601px]:[filter:brightness(0.72)_saturate(1)]'

/** The words these add. They need the association's approval before any of them ships. */
export const TRUST_SIDE_WORDS = { next: 'Next event', register: 'Register', find: 'Find a club near you', go: 'Clubs' } as const


/**
 * On a phone the headline block is a 150 px tall box with the headline centered in it both ways, over the clear top of the
 * photo band, and the fade's heavy part sits behind it. From 601 pixels it is a plain block and changes nothing.
 */
export const HERO_LOOK_HEADLINE_BLOCK = 'max-[600px]:mb-1.5 max-[600px]:flex max-[600px]:min-h-[150px] max-[600px]:flex-col max-[600px]:justify-center max-[600px]:text-center'

/** On a phone with heroLook the Next up panel is tighter: 16 px of padding in place of 22 and a least height of 14.5rem (232 px) in place of 18.75 or 23.5rem. */
export const HERO_LOOK_PANEL_PHONE = 'max-[600px]:p-4 max-[600px]:min-h-[14.5rem]'

/** A soft dark halo behind outlined words (the search field's text and the chips), so they read on the photo without a full veil. */
export const HERO_LOOK_TEXT_SHADOW = '[text-shadow:0_0_6px_rgba(13,19,34,0.8),0_1px_2px_rgba(13,19,34,0.7)]'

const CHIP_BASE = 'inline-flex min-h-8 items-center rounded-full px-3 py-[7px]'
/** A chip's drawn pill (inside its 44 pixel link). With heroLook it is outline only: no fill, a light line, a soft halo behind the words. */
export function chipSpan(look: boolean): string {
  return look ? `${CHIP_BASE} ${HERO_LOOK_TEXT_SHADOW} !border-white/60 min-[601px]:!border-white/85` : CHIP_BASE
}

/** The phone headlines being compared (?heroTitle=): A two balanced lines at 26 px, B three short lines, bigger and bolder, C two lines under a small gold word. */
export type TitleOption = 'a' | 'b' | 'c'
export const HERO_LOOK_TITLE_CLASS: Record<TitleOption, string> = {
  a: 'max-[600px]:text-[26px] max-[600px]:!leading-[1.15] max-[600px]:text-balance',
  b: 'max-[600px]:text-[34px] max-[600px]:!leading-[1.04] max-[600px]:!font-black',
  c: 'max-[600px]:text-[26px] max-[600px]:!leading-[1.15] max-[600px]:text-balance',
}
export const HERO_LOOK_EYEBROW_CLASS = 'mb-2 text-xs font-semibold uppercase tracking-[0.14em] min-[601px]:hidden'

/** From 601 to 900 pixels (one column, the words over the whole photo) heroLook shades the photo evenly. */
export const HERO_LOOK_TABLET_SHADE = 'rgba(13,19,34,0.78)'
