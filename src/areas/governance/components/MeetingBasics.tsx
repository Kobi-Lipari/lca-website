// src/areas/governance/components/MeetingBasics.tsx
//
// Under the "Next meeting" card on the Annual meeting page: three short cards on what is true every year, and a row
// that opens the newest minutes by name when they can be read. The words come from the page
// (src/pages/annualMeetingWords.ts). With no minutes, or the list unreadable, the row still opens the page that holds them.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { getGovernanceDocuments } from '@/lib/api'
import { newestMinutes } from '@/areas/governance/governanceYears'
import { useHeritageHook } from '@/contexts/heritage-layout'
import { FEATURES } from '@/lib/features'
import { navEntry } from '@/lib/nav'
import { PAGES } from '@/lib/pageNames'

export interface MeetingCardWords {
  title: string
  lines: readonly string[]
}

export interface MeetingMinutesRowWords {
  label: string
  fallbackTitle: string
  action: string
}

export function MeetingBasics({ cards, minutesRow }: { cards: readonly MeetingCardWords[]; minutesRow: MeetingMinutesRowWords }) {
  const hook = useHeritageHook()
  const [newest, setNewest] = useState<{ id: string; title: string } | null>(null)
  useEffect(() => {
    let live = true
    getGovernanceDocuments('minutes').then(
      (docs) => { if (live) setNewest(newestMinutes(docs)) },
      () => { if (live) setNewest(null) },
    )
    return () => { live = false }
  }, [])
  const title = newest?.title
  const href = !FEATURES.recordsPage ? navEntry('minutes').href ?? '/governance/minutes' : newest ? `${PAGES.records.path}/${newest.id}` : `${PAGES.records.path}#minutes`
  return (
    <div data-slot="meeting-basics" className="mb-5 space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        {cards.map((card) => (
          <section key={card.title} aria-labelledby={`meeting-card-${card.title.replace(/\s+/g, '-').toLowerCase()}`} data-heritage={hook('card')} className="rounded-xl border bg-card p-4 shadow-sm">
            <h2 id={`meeting-card-${card.title.replace(/\s+/g, '-').toLowerCase()}`} className="text-base font-semibold text-ink">{card.title}</h2>
            {card.lines.map((line) => <p key={line} className="mt-2 text-sm leading-relaxed text-ink">{line}</p>)}
          </section>
        ))}
      </div>
      <Link
        to={href}
        data-slot="meeting-minutes-row"
        data-heritage={hook('card')}
        className="flex min-h-11 items-center justify-between gap-3 rounded-xl border bg-card p-4 shadow-sm hover:bg-muted/30"
      >
        <span className="min-w-0">
          <span className="block text-sm text-muted-foreground">{minutesRow.label}</span>
          <span className="block font-semibold text-ink">{title ?? minutesRow.fallbackTitle}</span>
          <span className="block text-sm font-medium text-ink underline underline-offset-4">{minutesRow.action}</span>
        </span>
        <ChevronRight className="size-5 flex-shrink-0 text-muted-foreground" aria-hidden="true" />
      </Link>
    </div>
  )
}
