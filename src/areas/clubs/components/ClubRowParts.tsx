// src/areas/clubs/components/ClubRowParts.tsx
//
// The two parts a club's row is made of, in one file because every page
// that draws one draws the other (one request, not two).
//
// ClubBadge: a club's round badge: its logo, or its initials where it has none (or the
// logo does not load). Drawn at the start of a club's row in the directory
// (clubCards), beside its nearest clubs and in the header of its own page
// (clubProfile). Decoration beside the club's name, so it has no words of its
// own for a screen reader. Only a logo at a path on this site is asked for,
// as on the club page's cover.
//
// DayLabels: when a club meets, as short labels to scan ("Sat 10 AM", "Wed 6 PM"), read
// from the sentence the club wrote (domain/clubs/dayLabels.ts). Where its
// words give no day and time for certain, the club's own first sentence
// stands in their place, held to two lines; and a club that has said nothing
// has one neutral label, "Ask for times". Spans alone, so it can sit inside a
// row that is one link, with a space between the labels for a screen reader.
import { Fragment, useState } from 'react'

import { cn } from '@/lib/utils'
import { LCA } from '@/lib/brand'
import { clubInitials } from '@/areas/clubs/clubPage'
import { ASK_FOR_TIMES } from '@/areas/clubs/profileWords'
import { plainText } from '@domain/clubs/pageMeta'
import { SUMMER_ONLY, firstSentence, meetingLabels } from '@domain/clubs/dayLabels'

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
  // The logo that has arrived; until then the initials stand under it.
  const [loaded, setLoaded] = useState<string | null>(null)
  const src = logo && logo.startsWith('/') && !logo.startsWith('//') && logo !== failed ? logo : null
  const box = size === 'row' ? 'size-10 text-sm' : 'size-16 text-2xl sm:size-20 sm:text-3xl'
  const initials = (
    <span
      data-slot={src ? 'club-badge-initials' : 'club-badge'}
      aria-hidden="true"
      className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-semibold leading-none', box, size === 'row' && 'bg-brand-navy text-white ring-1 ring-hairline')}
      style={size === 'header' ? { backgroundColor: LCA.cream, color: LCA.navy } : undefined}
    >
      {clubInitials(name)}
    </span>
  )
  if (!src) return initials
  return (
    <span className={cn('relative inline-flex shrink-0 rounded-full', box)}>
      {loaded !== src && initials}
      <img
        data-slot="club-badge"
        src={src}
        alt=""
        width={SIDE[size]}
        height={SIDE[size]}
        loading={size === 'row' ? 'lazy' : undefined}
        decoding="async"
        onLoad={() => setLoaded(src)}
        onError={() => setFailed(src)}
        className={cn('absolute inset-0 rounded-full object-cover', box)}
      />
    </span>
  )
}

const LABEL = 'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold'

export function DayLabels({ statement, className }: { statement: string | null; className?: string }) {
  const words = plainText(statement)
  if (!words) {
    return (
      <span data-slot="day-labels" className={cn('flex flex-wrap gap-1.5', className)}>
        <span className={cn(LABEL, 'border border-hairline text-ink-muted')}>{ASK_FOR_TIMES}</span>
      </span>
    )
  }
  const { short, summerOnly } = meetingLabels(statement)
  if (short.length === 0) return <span data-slot="day-sentence" className={cn('line-clamp-2 block break-words text-sm text-ink', className)}>{plainText(firstSentence(statement))}</span>
  return (
    <span data-slot="day-labels" className={cn('flex flex-wrap gap-1.5', className)}>
      {short.map((label, i) => (
        <Fragment key={label}>
          {i > 0 && ' '}
          <span className={cn(LABEL, 'bg-surface-2 text-ink')}>{label}</span>
        </Fragment>
      ))}
      {summerOnly && (
        <>
          {' '}
          <span className={cn(LABEL, 'border border-hairline text-ink')}>{SUMMER_ONLY}</span>
        </>
      )}
    </span>
  )
}
