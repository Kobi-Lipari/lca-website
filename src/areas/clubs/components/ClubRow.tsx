// src/areas/clubs/components/ClubRow.tsx
//
// One club in the directory's list with clubCards on, in place of ClubCard: a
// row to scan, its badge, its name, its town (and "about N mi" once the page
// knows a place) and short labels for when it meets. The whole row is one
// link to the club's page, as the card is, with the same marks on it, so the
// map lifts and finds it the same way. The rows share one panel and are split
// by hairlines; the row whose pin was pressed has a bar at its start and a
// tone, so it is not told by colour alone.
import { Link } from 'react-router-dom'

import { plainText } from '@domain/clubs/pageMeta'
import { ClubBadge } from '@/areas/clubs/components/ClubBadge'
import { DayLabels } from '@/areas/clubs/components/DayLabels'
import type { CardClub } from '@/areas/clubs/components/ClubCard'
import { cn } from '@/lib/utils'

export function ClubRow({ club, distance, selected = false, onLift }: {
  club: CardClub & { image_url: string | null }
  /** "about 12 mi", once the page knows a place; drawn after the town. */
  distance?: string | null
  /** The club's pin is the one pressed on the map. */
  selected?: boolean
  /** The row has the pointer over it or the focus (its id), or has lost them (null). */
  onLift?: (id: string | null) => void
}) {
  const name = plainText(club.name)
  const line = [plainText(club.city), distance ?? ''].filter(Boolean).join(' · ')
  return (
    <Link
      to={`/clubs/${encodeURIComponent(club.slug)}`}
      data-card={club.id}
      data-selected={selected ? 'true' : undefined}
      onMouseEnter={() => onLift?.(club.id)}
      onMouseLeave={() => onLift?.(null)}
      onFocus={() => onLift?.(club.id)}
      onBlur={() => onLift?.(null)}
      className={cn(
        'group flex min-h-11 items-start gap-3 px-3 py-3 text-sm text-ink outline-none transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-focus focus-visible:ring-inset',
        selected && 'border-l-4 border-ink bg-muted/50 pl-2',
      )}
    >
      <ClubBadge name={name} logo={club.image_url} />
      <span className="min-w-0 flex-1">
        <span className="block break-words text-base font-semibold leading-snug underline-offset-2 group-hover:underline">{name}</span>
        {line && <>{' '}<span className="block break-words text-ink-muted">{line}</span></>}
        {' '}
        <DayLabels statement={club.statement} className="mt-1.5" />
      </span>
    </Link>
  )
}
