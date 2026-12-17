// src/components/SitePhotoImage.tsx
//
// A site photo (sitePhotos) as a picture: its stored sizes in a srcset, its own width and height so the page holds its shape,
// and the focus point as object-position. A photo behind words is decorative: empty alt text and hidden from a screen reader.
// Where a photo carries content, its description is the alt text. A file that will not load tells the page, which goes back to
// the built-in picture. The dark cover that keeps words readable is `photoCover` (src/lib/sitePhotos.ts), drawn by the caller under its own shade.
import type { CSSProperties } from 'react'
import { sitePhotoFailed } from '@/lib/sitePhotos'
import { photoFallback, photoSrcSet, type PublicPhoto } from '@domain/settings/sitePhotos'

export interface SitePhotoImageProps {
  photo: PublicPhoto
  /** How wide the picture is drawn, as the sizes attribute says it. */
  sizes: string
  /** A photo behind words: empty alt text, hidden from a screen reader. */
  decorative?: boolean
  /** The page's largest picture, seen first: fetched ahead of the others and never lazy. */
  priority?: boolean
  className?: string
  style?: CSSProperties
}

export function SitePhotoImage({ photo, sizes, decorative = false, priority = false, className, style }: SitePhotoImageProps) {
  return (
    <img
      src={photoFallback(photo)}
      srcSet={photoSrcSet(photo)}
      sizes={sizes}
      width={photo.width}
      height={photo.height}
      alt={decorative ? '' : photo.alt}
      aria-hidden={decorative ? true : undefined}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : undefined}
      data-slot="site-photo"
      onError={() => sitePhotoFailed(photo.id)}
      className={className}
      style={{ objectPosition: `${photo.focusX}% ${photo.focusY}%`, ...style }}
    />
  )
}
