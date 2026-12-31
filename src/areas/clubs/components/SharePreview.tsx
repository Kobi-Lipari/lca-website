// src/areas/clubs/components/SharePreview.tsx
//
// What a shared link to a club's page shows, drawn in the club editor's
// preview column: the club's photo 1, cut at its centre to the card, while
// the club's photos and the new club pages are both on (WS09 step 36), as a
// real share shows it only then; else its logo; else its initials
// in white on navy; then the site, the page's title and its description, the
// same words the search preview uses. A screen reader reads the picture as
// what it shows: a photo by its caption. A photo is drawn only from its
// address on this site, as the server answers it, and the logo only
// from the club's own stored path on this site (ownLogo), never from an
// address someone typed, so the preview makes no request to any other site.
// Its heading says "your page" only to the club's own rep, and "the club's
// page" to anyone else who keeps the club.
import { SITE_HOST, clubPageDescription, clubPageTitle } from '@domain/clubs/pageMeta'
import { clubInitials, ownLogo } from '@/areas/clubs/previews'
import { photoSrc } from '@/areas/clubs/clubPage'
import type { ClubPhoto } from '@domain/contracts'

export function SharePreview({
  own, name, city, about, statement, logo, photo = null,
}: {
  /** The club is the reader's own. */
  own: boolean
  name: string
  city: string
  about: string
  statement: string
  /** The club's stored logo, as the club's answer gives it. */
  logo: string | null | undefined
  /** The club's photo 1, the share picture, while the club's photos are on. */
  photo?: ClubPhoto | null
}) {
  const stored = ownLogo(logo)
  const cover = photo ? photoSrc(photo.url) : null
  const initials = clubInitials(name)
  const description = clubPageDescription(about, statement, city)
  return (
    <section aria-labelledby="preview-share-title" className="space-y-2">
      <h3 id="preview-share-title" className="text-sm font-semibold text-ink">{own ? 'When someone shares your page' : 'When someone shares the club\'s page'}</h3>
      <div className="overflow-hidden rounded-lg border border-hairline bg-card">
        {cover && photo ? (
          <img src={cover} alt={photo.caption} width={1200} height={630} className="aspect-[1200/630] h-auto w-full bg-card object-cover" />
        ) : stored ? (
          <img src={stored} alt="The club's logo" className="h-36 w-full bg-card object-contain p-4" />
        ) : (
          <div role="img" aria-label={`The initials ${initials} in white on navy`} className="flex h-36 items-center justify-center bg-brand-navy">
            <span aria-hidden="true" className="text-4xl font-bold tracking-wide text-white">{initials}</span>
          </div>
        )}
        <dl className="space-y-1 border-t border-hairline p-3">
          <dt className="sr-only">Site</dt>
          <dd className="text-xs text-muted-foreground">{SITE_HOST}</dd>
          <dt className="sr-only">Title</dt>
          <dd className="break-words text-sm font-medium text-ink">{clubPageTitle(name, city)}</dd>
          <dt className="sr-only">Description</dt>
          <dd className="line-clamp-2 break-words text-sm text-muted-foreground">{description || 'No description yet.'}</dd>
        </dl>
      </div>
    </section>
  )
}
