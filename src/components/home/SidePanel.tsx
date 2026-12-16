// src/components/home/SidePanel.tsx
//
// The column of cards beside the homepage's event list (build spec 5.4). pickSideCards (domain/events/sideCards.ts)
// says which cards show and in what order for the page's width and the day; this draws them. The cards sit in one
// column of 14px gaps from 1100 pixels, two side by side on a tablet and one on a phone.
import { useMemo, useState } from 'react'
import { usePageWidth } from '@/components/home/usePageWidth'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'
import type { ApiChampion } from '@/areas/events/api'
import { pickSideCards, sideCardCount, type SideCardKey } from '@domain/events/sideCards'
import { sideData, type SideClub } from '@/components/home/sideCardData'
import { SideCard, SideCardTitle } from '@/components/home/SideCard'
import { WeekendCard } from '@/components/home/WeekendCard'
import { ClosingCard } from '@/components/home/ClosingCard'
import { ScholasticCard } from '@/components/home/ScholasticCard'
import { ChampionCard } from '@/components/home/ChampionCard'
import { SubscribeCard } from '@/components/home/SubscribeCard'
import { OrganizersCard } from '@/components/home/OrganizersCard'

export interface SidePanelProps {
  events: readonly UnifiedTournament[]
  clubs: readonly SideClub[]
  champions: readonly ApiChampion[]
  /** The moment the cards are for; the page's own clock unless a test gives one. */
  now?: Date
  /** The page's width; measured from the window unless a test gives one. */
  width?: number
  /** Cards to leave out after the pick, such as the calendar card while the list's own empty state shows it. */
  omit?: readonly SideCardKey[]
  /** The calendar could not be loaded: the weekend card says so instead of reading the empty list as a quiet weekend. */
  failed?: boolean
}

function WeekendFailed() {
  return (
    <SideCard label="This weekend" labelId="side-weekend">
      <SideCardTitle id="side-weekend">The calendar could not be loaded</SideCardTitle>
      <p className="mt-1 text-sm text-ink-muted">Try again in a moment.</p>
    </SideCard>
  )
}

export function SidePanel({ events, clubs, champions, now, width, omit, failed = false }: SidePanelProps) {
  const measured = usePageWidth()
  const w = width ?? measured
  const [clock] = useState(() => new Date())
  const at = now ?? clock
  const data = useMemo(() => sideData(events, clubs, champions, at), [events, clubs, champions, at])
  const keys = pickSideCards(w, at, data.available).filter((k) => !omit?.includes(k))
  return (
    <div role="group" aria-label="This weekend and more" data-side-count={sideCardCount(w)} className="grid gap-3.5 min-[601px]:grid-cols-2 min-[1100px]:grid-cols-1 min-[1100px]:content-start">
      {keys.map((key) => {
        switch (key) {
          case 'weekend': return failed ? <WeekendFailed key={key} /> : <WeekendCard key={key} data={data.weekend} />
          case 'closing': return data.closing ? <ClosingCard key={key} data={data.closing} /> : null
          case 'scholastic': return data.scholastic ? <ScholasticCard key={key} data={data.scholastic} /> : null
          case 'champion': return data.champion ? <ChampionCard key={key} champion={data.champion} /> : null
          case 'subscribe': return <SubscribeCard key={key} />
          case 'organizers': return <OrganizersCard key={key} />
        }
      })}
    </div>
  )
}
