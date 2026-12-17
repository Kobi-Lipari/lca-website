// src/components/home/TrustRight.tsx
//
// The right half of the trust strip, drawn from the choice the rule made (trustRule.ts, useTrustChoice.ts). One line that
// never wraps; each link is 44 pixels tall. Rule 3 drops its last row, then the one before, while the line does not fit.
import { useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { eventLink } from '@/components/home/eventWords'
import { TRUST_SIDE_WORDS } from '@/components/home/heroLook'
import { GOLD_ON_PHOTO, LINE_ON_PHOTO } from '@/components/home/topStyle'
import type { TrustHalf } from '@/components/home/useTrustChoice'
import { dateRangeWords } from '@domain/events/homeHero'
import { navEntry } from '@/lib/nav'

const LINK = 'inline-flex min-h-11 flex-none items-center gap-1.5 rounded-sm font-semibold text-white underline decoration-white/60 underline-offset-4'
const ROW = 'min-w-0 flex-none'

function Soon({ rows }: { rows: Extract<TrustHalf['choice'], { rule: 3 }>['rows'] }) {
  const ref = useRef<HTMLDivElement>(null)
  const key = rows.map((r) => r.id).join('|')
  const [drop, setDrop] = useState({ key, count: 0 })
  const dropped = drop.key === key ? drop.count : 0
  const shown = Math.max(1, rows.length - dropped)
  useLayoutEffect(() => {
    const el = ref.current
    if (el && shown > 1 && el.scrollWidth > el.clientWidth + 1) setDrop({ key, count: dropped + 1 })
  }, [key, dropped, shown])
  return (
    <div ref={ref} data-slot="trust-soon" className="flex min-w-0 flex-1 items-center gap-4 overflow-hidden whitespace-nowrap text-sm">
      <span className="flex-none text-xs font-semibold uppercase tracking-[0.1em]" style={{ color: GOLD_ON_PHOTO }}>{TRUST_SIDE_WORDS.soon}</span>
      {rows.slice(0, shown).map((e) => {
        const link = eventLink(e)
        const body = <><b className="font-bold tabular-nums">{dateRangeWords(e.start_date.slice(0, 10), e.end_date?.slice(0, 10))}</b><span className="max-w-[9rem] truncate underline decoration-white/60 underline-offset-4">{e.name}</span></>
        if (!link) return <span key={e.id} className={`${ROW} inline-flex min-h-11 items-center text-white`}>{body}</span>
        return link.external
          ? <a key={e.id} href={link.href} target="_blank" rel="noopener noreferrer" className={`${LINK} font-normal no-underline`}>{body}<span className="sr-only"> (opens in a new tab)</span></a>
          : <Link key={e.id} to={link.href} className={`${LINK} font-normal no-underline`}>{body}</Link>
      })}
    </div>
  )
}

export function TrustRight({ half }: { half: TrustHalf }) {
  const c = half.choice
  if (c.rule === 1) {
    return (
      <div data-slot="trust-month" className="flex min-w-0 items-center justify-end gap-4 whitespace-nowrap text-sm">
        <span style={{ color: LINE_ON_PHOTO }}><b className="font-bold tabular-nums text-white">{c.count}</b> {TRUST_SIDE_WORDS.monthEvents}</span>
        <Link to={navEntry('tournaments').href ?? ''} className={LINK}>{TRUST_SIDE_WORDS.calendar}</Link>
      </div>
    )
  }
  if (c.rule === 2) {
    const dates = dateRangeWords(c.event.date.slice(0, 10), c.event.end_date?.slice(0, 10))
    return (
      <div data-slot="trust-results" className="flex min-w-0 items-center justify-end gap-2 whitespace-nowrap text-sm">
        <span className="flex-none" style={{ color: LINE_ON_PHOTO }}>{TRUST_SIDE_WORDS.latest}</span>
        <Link to={`/tournaments/${c.event.id}`} className={`${LINK} min-w-0 flex-initial`}><span className="truncate">{c.event.name}, {dates}</span></Link>
      </div>
    )
  }
  if (c.rule === 3) return <Soon rows={c.rows} />
  const renew = half.slot === 'renew'
  const entry = navEntry(half.slot)
  return (
    <div data-slot="trust-join" className="flex min-w-0 items-center justify-end gap-4 whitespace-nowrap text-sm">
      <span className="min-w-0 truncate" style={{ color: LINE_ON_PHOTO }}>{renew ? TRUST_SIDE_WORDS.renew : TRUST_SIDE_WORDS.join}</span>
      <Link to={entry.href ?? ''} className="inline-flex min-h-11 flex-none items-center rounded-[10px] px-4 text-sm font-semibold" style={{ background: '#C8A94A', color: '#1A2744' }}>{entry.label}</Link>
    </div>
  )
}
