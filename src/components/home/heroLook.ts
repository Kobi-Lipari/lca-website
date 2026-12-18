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

/** The words the trust strip's right half adds (rules 1 to 4 in trustRule.ts). They need the association's approval before any of them ships. */
export const TRUST_SIDE_WORDS = {
  monthEvents: 'events this month',
  calendar: 'See the calendar',
  latest: 'Latest results:',
  soon: 'Coming up',
  join: 'Join US Chess, join LCA',
  renew: 'Renew your LCA membership',
} as const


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

/**
 * The navy behind a hero chip's label, as red, green, blue and opacity. With the photo showing through, a chip's white
 * label was only 2.8 to 3.2 to 1 over the light floor and the blue cooler, so each chip gets this backing inside its outline.
 * At this opacity white words hold 4.5 to 1 even over a pure white photo (the worst case), so a photo an admin chooses in
 * Site photos cannot take them under; test/unit/home-hero-chip-contrast.test.ts measures that.
 */
export const HERO_CHIP_BACKING = { rgb: [13, 19, 34], alpha: 0.6 } as const

/** The "In 4 weeks" badge's own backing, lighter since it sits on the Next up panel's glass. */
export const HERO_BADGE_BACKING = { rgb: [13, 19, 34], alpha: 0.35 } as const
/** The Next up panel's glass at its lightest, 55 percent navy (the panel never goes under it). */
export const HERO_PANEL_GLASS_LEAST = 0.55

/** The "In 4 weeks" badge: white words on its navy backing, in the same gold outline as before. */
export const HERO_BADGE_STYLE: CSSProperties = {
  background: `rgba(${HERO_BADGE_BACKING.rgb.join(',')},${HERO_BADGE_BACKING.alpha})`,
  color: '#FFFFFF',
  border: '1px solid rgba(226,200,115,0.45)',
}

/**
 * A chip's drawn pill (inside its 44 pixel link). With heroLook it is outline only on a phone, where the photo is a dark band
 * behind it. From 601 pixels the outline is 2 px and the pill has the navy backing (HERO_CHIP_BACKING, written out in the class
 * below because Tailwind reads whole class names; the unit test holds the two equal), with a soft halo behind the words.
 */
export function chipSpan(look: boolean): string {
  return look ? `${CHIP_BASE} ${HERO_LOOK_TEXT_SHADOW} !border-white/60 min-[601px]:!border-2 min-[601px]:!border-white/72 min-[601px]:bg-[rgba(13,19,34,0.6)]` : CHIP_BASE
}


/** From 601 to 900 pixels (one column, the words over the whole photo) heroLook shades the photo evenly. */
export const HERO_LOOK_TABLET_SHADE = 'rgba(13,19,34,0.78)'


/**
 * The same shades as stops, for a photo an admin chose (sitePhotos): each stop is raised to the photo's measured cover
 * (coverGradient in domain/settings/sitePhotos.ts), so the shade is the stronger of the two at every point. A test holds each
 * list equal to the gradient above it.
 */
export const HERO_SHADE_STOPS = [{ at: 0, alpha: 0.93 }, { at: 100, alpha: 0.4 }] as const
export const HERO_LOOK_SHADE_STOPS = [{ at: 0, alpha: 0.76 }, { at: 100, alpha: 0.4 }] as const
export const HERO_PHOTO_SHADE_STOPS = [{ at: 0, alpha: 0.94 }, { at: 42, alpha: 0.86 }, { at: 100, alpha: 0.3 }] as const
export const HERO_LOOK_PHOTO_SHADE_STOPS = [{ at: 0, alpha: 0.76 }, { at: 45, alpha: 0.62 }, { at: 100, alpha: 0.2 }] as const
export const HERO_LOOK_FADE_STOPS = [{ at: 0, alpha: 0.12 }, { at: 8, alpha: 0.22 }, { at: 15, alpha: 0.8 }, { at: 34, alpha: 0.8 }, { at: 50, alpha: 0.54 }, { at: 85, alpha: 0.54 }, { at: 100, alpha: 1 }] as const
/** The fade's own colours: the light ground's navy and the dark ground's. */
export const HERO_FADE_RGB_LIGHT = [13, 19, 34] as const
export const HERO_FADE_RGB_DARK = [11, 14, 21] as const
/** Above this place on the phone's fade (percent) there are no words, so a photo's cover does not raise it: the photo shows clear at the top. */
export const HERO_FADE_CLEAR_ABOVE = 10
/** The strongest of the tablet shade and a photo's cover. */
export const tabletShadeFor = (cover: number): string => `rgba(13,19,34,${Math.max(0.78, cover)})`
