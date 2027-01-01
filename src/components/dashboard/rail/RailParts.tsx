// src/components/dashboard/rail/RailParts.tsx
//
// The small pieces the rail's panels share (decision 126): a status chip whose
// words carry the status (the color and the icon only help), one row of an
// entry, and the loading shape. Plain markup under the site's own tokens, so
// the dark palette follows without a rule of its own.
import { moneyWords } from '@domain/events/cancel'
import { RoundLine, ScoreLine } from '@/components/dashboard/rail/PlayLine'
import { Ban, Check, Clock, Hourglass, RotateCcw } from 'lucide-react'
import { Link } from 'react-router-dom'

import type { ApiRegistration } from '@/areas/registration/api'
import { PayNowButton } from '@/components/dashboard/rail/payNow'
import type { PayNow } from '@/components/dashboard/rail/usePayNow'
import { dayOf } from '@/components/dashboard/rail/todoRules'
import { entryStatus, eventHref, eventNameOf, rangeWords, STATUS_WORDS, type EntryStatus } from '@/components/dashboard/rail/railWords'
import { cn } from '@/lib/utils'

const CHIP: Record<EntryStatus, string> = {
  paid: 'bg-ok-100 text-ok',
  pending: 'bg-lca-gold/20 text-ink',
  waitlisted: 'bg-muted text-ink',
  refunded: 'bg-muted text-ink',
  cancelled: 'bg-bad-100 text-bad-700',
}

const CHIP_ICON: Record<EntryStatus, typeof Check> = { paid: Check, pending: Clock, waitlisted: Hourglass, refunded: RotateCcw, cancelled: Ban }

/** A chip: its icon is for the eye, its words are the status. */
export function Chip({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold', className)}>{children}</span>
}

export function StatusChip({ status }: { status: EntryStatus }) {
  const Icon = CHIP_ICON[status]
  return (
    <Chip className={CHIP[status]}>
      <Icon className="size-3.5" aria-hidden="true" />
      {STATUS_WORDS[status]}
    </Chip>
  )
}

/** One entry as a row of a list: the event, who it is for, the day, the place and section, its status, and View. */
export function EntryRow({ reg, linkRef, pay, upcoming = false }: { reg: ApiRegistration; linkRef?: (el: HTMLAnchorElement | null) => void; pay?: PayNow; upcoming?: boolean }) {
  const changeBy = upcoming && entryStatus(reg) === 'paid'
  const name = eventNameOf(reg)
  const first = dayOf(reg.tournament_date)
  const detail = [
    reg.is_child_entry && reg.player_name ? `For ${reg.player_name}` : null,
    reg.section || null,
    first ? rangeWords(first, dayOf(reg.tournament_end_date)) : null,
    reg.tournament_location || null,
  ].filter(Boolean)
  return (
    <li className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <div className="min-w-0">
        <p className="break-words font-semibold text-ink">{name}</p>
        <p className="break-words text-sm text-muted-foreground">{detail.join(' · ')}</p>
        <RoundLine reg={reg} />
        <ScoreLine reg={reg} />
        {changeBy && (
          <p className="text-sm text-muted-foreground">
            To change your section, <Link to="/contact" className="font-medium text-ink underline underline-offset-4">contact the organizers</Link>.
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <StatusChip status={entryStatus(reg)} />
        {pay && !!reg.payment_amount && <span className="text-sm text-ink">Amount due: {moneyWords(reg.payment_amount)}</span>}
        {pay && <PayNowButton pay={pay} registrationId={reg.id} label={`Pay now, ${reg.is_child_entry && reg.player_name?.trim() ? `${reg.player_name.trim()}’s entry in ` : 'your entry in '}${name}`} className="px-3" />}
        <Link ref={linkRef} to={eventHref(reg)} aria-label={`View ${name}`} className="inline-flex min-h-11 items-center px-1 text-sm font-semibold text-ink underline underline-offset-4">
          View
        </Link>
      </div>
    </li>
  )
}

/** A list of entries in one bordered card. */
export function EntryList({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <ul aria-label={label} className="divide-y divide-border overflow-hidden rounded-xl border bg-card shadow-sm">
      {children}
    </ul>
  )
}

/** The loading shape: the rail and two cards drawn quiet, and "Loading your page" for a screen reader. It is still: nothing in src pulses (the status badge's rule), so it is the same for everyone, those who ask for less motion included. */
export function RailSkeleton() {
  const bar = 'rounded-md bg-muted'
  return (
    <div role="status" aria-live="polite" className="grid gap-8 md:grid-cols-[232px_minmax(0,1fr)]">
      <span className="sr-only">Loading your page</span>
      <div aria-hidden="true" className="space-y-3">
        <div className={cn(bar, 'h-4 w-10')} />
        {[0, 1, 2, 3].map((i) => <div key={i} className={cn(bar, 'h-11 w-full')} />)}
      </div>
      <div aria-hidden="true" className="space-y-4">
        <div className={cn(bar, 'h-8 w-40')} />
        {[0, 1].map((i) => (
          <div key={i} className="space-y-3 rounded-xl border bg-card p-5">
            <div className={cn(bar, 'h-4 w-1/3')} />
            <div className={cn(bar, 'h-4 w-3/4')} />
            <div className={cn(bar, 'h-11 w-28')} />
          </div>
        ))}
      </div>
    </div>
  )
}
