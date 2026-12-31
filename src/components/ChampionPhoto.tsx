// src/components/ChampionPhoto.tsx
//
// A champion's photograph at the size a page draws it: the sized WebP copies
// (src/lib/championPhotos.ts) in a srcset, so a phone takes the 64 by 80 or
// 160 by 208 file, or twice that on a sharp screen, and not the full-size
// photograph. A photograph without copies is drawn from its own address. If a
// copy is missing (a photograph added without running scripts/images.mjs)
// the img falls back to the full-size file at once.
import type { SyntheticEvent } from 'react'
import { championPhotoSet, type ChampionPhotoSize } from '@/lib/championPhotos'

export function ChampionPhoto({ url, alt, size, width, height, sizes, sharp = false, eager = false, className }: {
  url: string
  alt: string
  size: ChampionPhotoSize
  width: number
  height: number
  /** The width it is drawn at, where that is not the size's own box. */
  sizes?: string
  /** Drawn wider than the largest copy: a screen that needs more pixels than that takes the full-size file. */
  sharp?: boolean
  /** The first photograph of a page is drawn at once; the rest wait until they near the screen. */
  eager?: boolean
  className?: string
}) {
  const set = championPhotoSet(url, size)
  // The full-size files differ in width; 640 is a nominal figure above the largest copy.
  const srcSet = set && sharp ? `${set.srcSet}, ${url} 640w` : set?.srcSet
  const fallBack = (e: SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget
    if (img.getAttribute('src') === url) return
    img.removeAttribute('srcset')
    img.removeAttribute('sizes')
    img.src = url
  }
  return (
    <img
      src={set ? set.src : url}
      srcSet={srcSet}
      sizes={set ? sizes ?? set.sizes : undefined}
      alt={alt}
      width={width}
      height={height}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onError={set ? fallBack : undefined}
      className={className}
    />
  )
}
