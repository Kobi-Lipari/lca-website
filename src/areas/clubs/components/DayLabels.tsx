// src/areas/clubs/components/DayLabels.tsx
//
// When a club meets, as short labels to scan ("Sat 10 AM", "Wed 6 PM"), read
// from the sentence the club wrote (domain/clubs/dayLabels.ts). Where its
// words give no day and time for certain, the club's own first sentence
// stands in their place, held to two lines; and a club that has said nothing
// has one neutral label, "Ask for times". Spans alone, so it can sit inside a
// row that is one link, with a space between the labels for a screen reader.
import { Fragment } from 'react'

import { cn } from '@/lib/utils'
import { ASK_FOR_TIMES } from '@/areas/clubs/profileWords'
import { plainText } from '@domain/clubs/pageMeta'
import { SUMMER_ONLY, firstSentence, meetingLabels } from '@domain/clubs/dayLabels'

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
