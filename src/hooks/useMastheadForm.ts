// src/hooks/useMastheadForm.ts
//
// Which layout the home page's tucked masthead (src/components/layout/Masthead.tsx)
// is drawn in, from the build spec's breakpoints: the phone's up to 600
// pixels, the tablet's from 601 to 900 and the desktop's from 901 up. Each
// is read from the browser's own media query and followed as the window
// changes. Where there is no matchMedia (the unit tests' page), and when
// drawn to a string, the answer is the phone's. These are the masthead's
// widths alone: the condensed bar that takes its place on scroll keeps the
// chrome's own (src/hooks/useWideScreen.ts).
import { useSyncExternalStore } from 'react'

/** The masthead's three layouts. */
export type MastheadForm = 'desktop' | 'tablet' | 'phone'

/** The width from which the desktop layout is drawn. */
export const MASTHEAD_DESKTOP_QUERY = '(min-width: 901px)'

/** The width from which the tablet layout is drawn, up to the desktop's. */
export const MASTHEAD_TABLET_QUERY = '(min-width: 601px)'

function mediaStore(media: string) {
  const query = (): MediaQueryList | null => (typeof window.matchMedia === 'function' ? window.matchMedia(media) : null)
  return {
    subscribe(changed: () => void): () => void {
      const list = query()
      if (!list) return () => {}
      list.addEventListener('change', changed)
      return () => list.removeEventListener('change', changed)
    },
    matches: (): boolean => query()?.matches ?? false,
    server: (): boolean => false,
  }
}

const desktop = mediaStore(MASTHEAD_DESKTOP_QUERY)
const tablet = mediaStore(MASTHEAD_TABLET_QUERY)

/** The layout for a window's width in pixels, for the tests and anything that has the width and no window. */
export function mastheadFormFor(width: number): MastheadForm {
  return width >= 901 ? 'desktop' : width >= 601 ? 'tablet' : 'phone'
}

export function useMastheadForm(): MastheadForm {
  const wide = useSyncExternalStore(desktop.subscribe, desktop.matches, desktop.server)
  const mid = useSyncExternalStore(tablet.subscribe, tablet.matches, tablet.server)
  return wide ? 'desktop' : mid ? 'tablet' : 'phone'
}
