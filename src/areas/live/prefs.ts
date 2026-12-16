// src/areas/live/prefs.ts
//
// The two device preferences of the live pages: the text size and the Night
// look. Both live in this device's local storage and nowhere else; storage is
// read and written inside try/catch, so a blocked store gives the defaults
// and the page never throws.
export type TextSize = 'small' | 'medium' | 'large'

export const TEXT_SIZES: readonly TextSize[] = ['small', 'medium', 'large']
export const DEFAULT_TEXT_SIZE: TextSize = 'medium'

export const TEXT_SIZE_KEY = 'lca.live.textSize'
export const NIGHT_KEY = 'lca.live.night'

export function readTextSize(): TextSize {
  try {
    const raw = window.localStorage.getItem(TEXT_SIZE_KEY)
    return TEXT_SIZES.find((s) => s === raw) ?? DEFAULT_TEXT_SIZE
  } catch {
    return DEFAULT_TEXT_SIZE
  }
}

export function writeTextSize(size: TextSize): void {
  try {
    window.localStorage.setItem(TEXT_SIZE_KEY, size)
  } catch { /* blocked storage: the choice lasts until the page closes */ }
}

/** Night is on unless the visitor turned it off on this device. */
export function readNight(): boolean {
  try {
    return window.localStorage.getItem(NIGHT_KEY) !== 'off'
  } catch {
    return true
  }
}

export function writeNight(on: boolean): void {
  try {
    window.localStorage.setItem(NIGHT_KEY, on ? 'on' : 'off')
  } catch { /* blocked storage */ }
}
