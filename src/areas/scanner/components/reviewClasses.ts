// src/areas/scanner/components/reviewClasses.ts
//
// The class strings the review's controls share, so every one of them has
// the same focus ring and a target at least 44 by 44 pixels (WCAG 2.2),
// and the board's square colours.

/** The shared focus ring (the --focus token), as the WS01 controls draw it. */
export const FOCUS_RING = 'outline-none focus-visible:ring-3 focus-visible:ring-focus'

/** A target at least 44 pixels high and wide. */
export const TARGET = 'min-h-11 min-w-11'

/** Light and dark squares: decoration only, never behind words. */
export const SQUARE_LIGHT = '#f0d9b5'
export const SQUARE_DARK = '#b58863'
