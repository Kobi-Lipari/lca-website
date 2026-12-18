// src/components/TypeSwitches.tsx
//
// Keeps <html data-serif-titles> right as a visitor moves between the public pages and the staff pages
// (src/lib/typeSwitches.ts). Draws nothing. With serifTitles off it does nothing at all, so the attribute never
// appears and the page is exactly what it was.
import { useLayoutEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { FEATURES } from '@/lib/features'
import { applyTypeSwitches } from '@/lib/typeSwitches'

export function TypeSwitches() {
  const { pathname } = useLocation()
  useLayoutEffect(() => {
    if (!FEATURES.serifTitles) return
    applyTypeSwitches(document.documentElement, FEATURES, pathname)
  }, [pathname])
  return null
}
