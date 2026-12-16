// src/areas/scanner/components/useReviewLayout.ts
//
// Whether the review lays its three panes side by side (a laptop, from
// Tailwind's lg width) or as three tabs (a phone or a narrow window),
// followed as the window changes. Where the browser cannot be asked, as in
// a test or on the server, it is the laptop's.
import { useCallback, useSyncExternalStore } from 'react'

export type ReviewLayout = 'laptop' | 'phone'

/** Tailwind's lg breakpoint, 64rem. */
export const LAPTOP_QUERY = '(min-width: 64rem)'

export function useReviewLayout(forced?: ReviewLayout): ReviewLayout {
  const list = useCallback(
    (): MediaQueryList | null => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(LAPTOP_QUERY) : null),
    [],
  )
  const subscribe = useCallback(
    (changed: () => void) => {
      const query = list()
      if (!query) return () => {}
      query.addEventListener('change', changed)
      return () => query.removeEventListener('change', changed)
    },
    [list],
  )
  const wide = useSyncExternalStore(subscribe, () => list()?.matches ?? true, () => true)
  return forced ?? (wide ? 'laptop' : 'phone')
}
