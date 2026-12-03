// src/areas/clubs/components/ClubPhotos.tsx
//
// The new club page's Photos (WS09 step 36): the club's photos as the answer
// gives them, up to six, in the club's order, each cut at its centre to the
// same 4 by 3 frame. Each image carries its caption as its alt text, which a
// person who cannot see it hears, and its width and height, so the page does
// not move as the pictures arrive; they load only as they come near the
// window. Photo 1 is also the cover (ClubCover.tsx). Each photo is one
// uploaded JPEG, not the build's own sized files, so it is drawn as a plain
// image rather than through ResponsiveImage. The page draws this section only
// when the answer names it and carries a photo (drawnSections in
// src/areas/clubs/clubPage.ts); a photo whose address is not the server's own
// is not drawn.
import { cn } from '@/lib/utils'
import { CLEAR_OF_BARS, photoSrc } from '@/areas/clubs/clubPage'
import { SectionHeading } from '@/areas/clubs/components/ClubAbout'
import type { ClubPhoto } from '@domain/contracts'

/** Each photo's frame, in pixels: 4 by 3, the size the widest of the page's three columns draws it at. */
const FRAME = { width: 480, height: 360 } as const

export function ClubPhotos({ id, photos }: { id: string; photos: readonly ClubPhoto[] }) {
  const drawn = photos.flatMap((photo) => {
    const src = photoSrc(photo.url)
    return src ? [{ ...photo, src }] : []
  })
  return (
    <section id={id} className={cn(CLEAR_OF_BARS, 'py-8')}>
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading compact={false}>Photos</SectionHeading>
        <ul className="mt-4 grid grid-cols-1 gap-3 @lg:grid-cols-2 @3xl:grid-cols-3">
          {drawn.map((photo) => (
            <li key={photo.id} data-slot="club-photo">
              <img
                src={photo.src}
                alt={photo.caption}
                width={FRAME.width}
                height={FRAME.height}
                loading="lazy"
                decoding="async"
                className="aspect-[4/3] h-auto w-full rounded-lg bg-surface-2 object-cover"
              />
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
