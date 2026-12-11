// src/components/home/topStyle.ts
//
// Shared looks for the top of the homepage: the photo, the Glass panel and the
// trust line. Headings are Fraunces (the look's display face, with Georgia
// behind it until the face is loaded); everything else is the site's Geist
// with tabular figures. No monospace face is used.
import type { CSSProperties } from 'react'

export const HEADING_FONT: CSSProperties = {
  fontFamily: 'var(--font-fraunces, "Fraunces Variable", Fraunces, Georgia, "Times New Roman", serif)',
  fontWeight: 600,
  lineHeight: 1.1,
  letterSpacing: '-0.01em',
}

/** Gold text on the dark photo (the panel's label, the trust line's affiliate and the All events link). */
export const GOLD_ON_PHOTO = '#E2C873'
/** The soft white of text on the photo. */
export const SOFT_ON_PHOTO = '#DFE4EF'
/** The panel's lines and the trust line's text. */
export const LINE_ON_PHOTO = '#CFD6E4'

/**
 * A one pixel line in white at a fraction, written as a style rather than a
 * class: dark mode draws every bordered element's line at 2px in its own token
 * (decision 124), and the design's lines on the photo are 1px in both modes.
 */
export const hairline = (alpha: number): string => `1px solid rgba(255,255,255,${alpha})`
