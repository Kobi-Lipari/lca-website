// src/components/home/bandsStyle.ts
//
// Shared looks for the homepage's Clubs, Champions and Membership bands.
// Headings are Fraunces (the look's display face, with Georgia behind it
// until the face is loaded); everything else is the site's Geist with
// tabular figures. No monospace face is used.
import type { CSSProperties } from 'react'

export const HEADING_FONT: CSSProperties = {
  fontFamily: 'var(--font-fraunces, "Fraunces Variable", Fraunces, Georgia, "Times New Roman", serif)',
  fontWeight: 600,
  lineHeight: 1.1,
  letterSpacing: '-0.01em',
}

/** The caps label above a section: Geist 600 11px, spaced, gold text. */
export const CAPS_LABEL = 'text-[11px] font-semibold uppercase tracking-[0.1em] text-gold-ink'

/** The section frame: padding by width (44 by 40, 34 by 28, 28 by 18) and the 1120px content width. */
export const BAND_PAD = 'px-[18px] py-7 min-[601px]:px-7 min-[601px]:py-[34px] min-[901px]:px-10 min-[901px]:py-11'
export const BAND_WIDTH = 'mx-auto w-full max-w-[1120px]'
