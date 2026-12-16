// src/components/home/usePageWidth.ts
//
// The page's width in pixels, kept up to date as it changes: the side panel counts its cards by it.
import { useEffect, useState } from 'react'

/** The page's width in pixels, kept up to date as it changes. */
export function usePageWidth(): number {
  const read = () => (typeof document === 'undefined' ? 1200 : document.documentElement.clientWidth)
  const [width, setWidth] = useState(read)
  useEffect(() => {
    const update = () => setWidth(read())
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])
  return width
}
