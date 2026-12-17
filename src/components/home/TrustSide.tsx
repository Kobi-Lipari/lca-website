// src/components/home/TrustSide.tsx
//
// What the trust line carries on its right half in the wide layouts being compared (heroLook, from 1024 pixels): the
// next event with a Register link, or a way to find a club. Each is one line that never wraps and each tap target is
// 44 pixels tall. They read nothing of their own: the event is the one the hero already picked, and the clubs link is
// the nav entry.
import { ArrowUpRight, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'
import { eventLink } from '@/components/home/eventWords'
import { GOLD_ON_PHOTO, LINE_ON_PHOTO } from '@/components/home/topStyle'
import { TRUST_SIDE_WORDS } from '@/components/home/heroLook'
import { dateRangeWords } from '@domain/events/homeHero'
import { navEntry } from '@/lib/nav'

/** The wide trust line layouts: figures on the left with the next event on the right, with a club finder on the right, or one centered line. */
export type TrustVariant = 'split' | 'picker' | 'centered'

/** The next event as one line: its label, its date, its name (cut with an ellipsis before it would wrap) and a Register link. */
export function NextEventChip({ event }: { event: UnifiedTournament }) {
  const link = eventLink(event)
  const dates = dateRangeWords(event.start_date.slice(0, 10), event.end_date?.slice(0, 10))
  return (
    <div data-slot="trust-next-event" className="flex min-w-0 items-center justify-end gap-3 whitespace-nowrap text-sm">
      <span className="flex-none text-xs font-semibold uppercase tracking-[0.1em]" style={{ color: GOLD_ON_PHOTO }}>{TRUST_SIDE_WORDS.next}</span>
      <b className="flex-none font-bold tabular-nums text-white">{dates}</b>
      <span className="min-w-0 truncate" style={{ color: LINE_ON_PHOTO }}>{event.name}</span>
      {link && (
        link.external ? (
          <a href={link.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 flex-none items-center gap-1 rounded-sm font-semibold text-white underline decoration-white/60 underline-offset-4">
            {TRUST_SIDE_WORDS.register}<ArrowUpRight aria-hidden="true" className="size-4" /><span className="sr-only"> (opens in a new tab)</span>
          </a>
        ) : (
          <Link to={link.href} className="inline-flex min-h-11 flex-none items-center rounded-sm font-semibold text-white underline decoration-white/60 underline-offset-4">{TRUST_SIDE_WORDS.register}</Link>
        )
      )}
    </div>
  )
}

/** A link to the clubs page drawn as a search field with its button: one tap target, no new data. */
export function ClubPicker() {
  return (
    <div className="flex min-w-0 justify-end" data-slot="trust-club-picker">
      <Link
        to={navEntry('clubs').href ?? ''}
        className="flex h-11 min-h-11 w-full max-w-[24rem] items-center gap-2.5 rounded-xl py-1 pr-1 pl-3.5 text-sm"
        style={{ background: 'var(--hero-search-bg, #FFFFFF)', color: 'var(--hero-search-ink, #5A6275)', border: '1px solid var(--hero-search-edge, transparent)' }}
      >
        <Search aria-hidden="true" className="size-4 flex-none" />
        <span className="min-w-0 flex-1 truncate whitespace-nowrap">{TRUST_SIDE_WORDS.find}</span>
        <span aria-hidden="true" className="flex-none rounded-lg px-3 py-2 text-sm font-semibold" style={{ background: 'var(--hero-search-button, #1A2744)', color: 'var(--hero-search-button-ink, #FFFFFF)' }}>{TRUST_SIDE_WORDS.go}</span>
      </Link>
    </div>
  )
}
