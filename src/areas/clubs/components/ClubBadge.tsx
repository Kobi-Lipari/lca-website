// src/areas/clubs/components/ClubBadge.tsx
//
// A club's round badge: its logo, or its initials where it has none (or the
// logo does not load). Drawn at the start of a club's row in the directory
// (clubCards), beside its nearest clubs and in the header of its own page
// (clubProfile). Decoration beside the club's name, so it has no words of its
// own for a screen reader. Only a logo at a path on this site is asked for,
// as on the club page's cover.
import { useState } from 'react'

import { cn } from '@/lib/utils'
import { LCA } from '@/lib/brand'
import { clubInitials } from '@/areas/clubs/clubPage'

/** The badge's side in pixels, for the picture's width and height. */
const SIDE = { row: 40, header: 80 } as const

export function ClubBadge({ name, logo = null, size = 'row' }: {
  name: string
  /** The logo's path on this site, or null. */
  logo?: string | null
  /** 'row' beside a name in a list, on the page's ground; 'header' in the profile's navy header. */
  size?: keyof typeof SIDE
}) {
  // The logo that did not load, so a new logo is tried afresh.
  const [failed, setFailed] = useState<string | null>(null)
  const src = logo && logo.startsWith('/') && !logo.startsWith('//') && logo !== failed ? logo : null
  const box = size === 'row' ? 'size-10 text-sm' : 'size-16 text-2xl sm:size-20 sm:text-3xl'
  if (src) {
    return (
      <img
        data-slot="club-badge"
        src={src}
        alt=""
        width={SIDE[size]}
        height={SIDE[size]}
        loading={size === 'row' ? 'lazy' : undefined}
        decoding="async"
        onError={() => setFailed(src)}
        className={cn('shrink-0 rounded-full object-cover', box)}
      />
    )
  }
  return (
    <span
      data-slot="club-badge"
      aria-hidden="true"
      className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-semibold leading-none', box, size === 'row' ? 'bg-brand-navy text-white ring-1 ring-hairline' : 'text-brand-navy')}
      style={size === 'header' ? { backgroundColor: LCA.cream } : undefined}
    >
      {clubInitials(name)}
    </span>
  )
}
