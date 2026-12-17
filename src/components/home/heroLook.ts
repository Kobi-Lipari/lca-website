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

/** The shading with heroLook alone: a little lighter than today's, on the same side. */
export const HERO_LOOK_SHADE = 'linear-gradient(90deg, rgba(13,19,34,0.92), rgba(13,19,34,0.62))'

/** heroPhoto's shading: strong behind the words, easing off to the right, where the Next up panel carries its own glass. */
export const HERO_PHOTO_SHADE = 'linear-gradient(90deg, rgba(13,19,34,0.94) 0%, rgba(13,19,34,0.86) 42%, rgba(13,19,34,0.3) 100%)'

/** heroPhoto's crop: down to the boards. */
export const HERO_PHOTO_POSITION = '50% 78%'

/** The height of the clear photo band above the words on a phone (600 pixels and under), in pixels. */
export const HERO_PHOTO_BAND = 220

/** On a phone, heroLook draws the photo as a band this many pixels tall behind the headline, faded into the ground below it. */
export const HERO_LOOK_BAND = 330

/** The fade over that band, from a light veil at the top, where the photo shows clear, to a heavy one behind the headline (so its words keep at least 4.5 to 1), and on to the ground's own navy at the bottom: the light ground's, then the dark ground's. */
export const HERO_LOOK_FADE_LIGHT = 'linear-gradient(180deg, rgba(13,19,34,0.12) 0%, rgba(13,19,34,0.22) 12%, rgba(13,19,34,0.8) 20%, rgba(13,19,34,0.84) 45%, rgba(13,19,34,0.96) 74%, #0D1322 100%)'
export const HERO_LOOK_FADE_DARK = 'linear-gradient(180deg, rgba(11,14,21,0.12) 0%, rgba(11,14,21,0.22) 12%, rgba(11,14,21,0.8) 20%, rgba(11,14,21,0.84) 45%, rgba(11,14,21,0.96) 74%, #0B0E15 100%)'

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

/** The phone looks for the search field and chips being compared: A frosted glass, B outline only, C one glass bar holding both. */
export type GlassOption = 'a' | 'b' | 'c'

/** Option C's bar: translucent white over the photo with a blur and a thin light edge, on a phone only. */
export const GLASS_C_PANEL = 'max-[600px]:mt-[22px] max-[600px]:rounded-2xl max-[600px]:border max-[600px]:border-white/30 max-[600px]:bg-white/15 max-[600px]:p-3 max-[600px]:backdrop-blur-xl'

const CHIP_BASE = 'inline-flex min-h-8 items-center rounded-full px-3 py-[7px]'
/** A chip's drawn pill (inside its 44 pixel link): heroLook adds a faint navy fill from 901 pixels, and option A a frosted fill on a phone. */
export function chipSpan(look: boolean, glass?: GlassOption): string {
  if (!look) return CHIP_BASE
  return `${CHIP_BASE} min-[901px]:bg-[rgba(13,19,34,0.55)]${glass === 'a' ? ' max-[600px]:bg-white/25 max-[600px]:backdrop-blur-md' : ''}`
}

/**
 * The fade over the phone's photo band. With a glass option the heavy part stays behind the headline and eases to about
 * half behind the search and chips, so more photo shows there (option B keeps the heavy fade: its text sits straight on the photo).
 */
export function fadeFor(glass: GlassOption | undefined, dark: boolean): string {
  if (glass !== 'a' && glass !== 'c') return dark ? HERO_LOOK_FADE_DARK : HERO_LOOK_FADE_LIGHT
  const c = dark ? '11,14,21' : '13,19,34'
  // Frosted glass lifts what is behind it, so option A keeps a heavier veil there than option C does.
  const under = glass === 'a' ? 0.66 : 0.5
  return `linear-gradient(180deg, rgba(${c},0.12) 0%, rgba(${c},0.22) 12%, rgba(${c},0.8) 20%, rgba(${c},0.8) 34%, rgba(${c},${under}) 50%, rgba(${c},${under}) 85%, ${dark ? '#0B0E15' : '#0D1322'} 100%)`
}
