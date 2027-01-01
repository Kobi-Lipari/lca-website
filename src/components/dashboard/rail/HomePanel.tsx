// src/components/dashboard/rail/HomePanel.tsx
//
// Home of the rail (decision 126): To do, with one hero row and one gold
// button, then Coming up, the next event and the entries after it. The rows
// come from todoRules.ts; this file only draws them. The only gold
// button on the panel is the hero's: View event and Browse tournaments lead to
// another page and commit to nothing (docs/style/buttons.md).
import { useState, type ReactNode } from 'react'
import { ArrowRight, Check, Clock } from 'lucide-react'
import { Link } from 'react-router-dom'

import type { EventRow } from '@domain/contracts'
import type { ApiRegistration } from '@/areas/registration/api'
import { Button } from '@/components/ui/button'
import { NextTournaments } from '@/components/dashboard/rail/NextTournaments'
import { RoundLine } from '@/components/dashboard/rail/PlayLine'
import { Chip, EntryList, EntryRow, StatusChip } from '@/components/dashboard/rail/RailParts'
import { searchForItem } from '@/components/dashboard/rail/railAddress'
import { PayNowButton, PayNowNotice } from '@/components/dashboard/rail/payNow'
import type { PayNow } from '@/components/dashboard/rail/usePayNow'
import { rowHref } from '@/components/dashboard/rail/railLinks'
import { dateBlock, entryStatus, eventHref, eventNameOf, nextStep, payDetail, rangeWords, splitRegistrations, whenParts } from '@/components/dashboard/rail/railWords'
import { dayOf, nextEntry, splitTodo, type TodoRow } from '@/components/dashboard/rail/todoRules'
import { cn } from '@/lib/utils'

function TodoRowView({ row, registrations, hero, pay }: { row: TodoRow; registrations: ReadonlyArray<ApiRegistration>; hero: boolean; pay: PayNow }) {
  const action = row.action
  const reg = action.kind === 'pay' ? registrations.find((r) => r.id === action.registrationId) : undefined
  const detail = reg ? payDetail(reg) : null
  // A second Pay now row names whom it is for on the button itself ("Pay now for Ada"); the hero's reads as it did.
  const entrant = !hero && reg?.is_child_entry && reg?.player_name?.trim() ? reg.player_name.trim().split(/\s+/)[0] : null
  const button = entrant ? `${row.button} for ${entrant}` : row.button
  return (
    <li
      className={cn(
        'flex flex-col gap-3 rounded-xl border bg-card shadow-sm sm:flex-row sm:items-center sm:justify-between sm:gap-4',
        hero ? 'border-l-4 border-l-lca-gold p-5' : 'px-4 py-3',
      )}
    >
      <div className="min-w-0">
        {hero && (
          <p className="mb-1 inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
            <Clock className="size-4 text-ink" aria-hidden="true" />
            {row.rank <= 2 ? 'Payment due' : 'Next step'}
          </p>
        )}
        <p className={cn('break-words text-ink', hero ? 'text-lg font-bold' : 'font-semibold')}>{row.words}</p>
        {detail && <p className="mt-1 break-words text-sm text-muted-foreground">{detail}</p>}
      </div>
      {action.kind === 'pay' && reg ? (
        <PayNowButton pay={pay} registrationId={reg.id} label={`${button}, ${row.words}`} variant={hero ? 'gold' : 'outline'} className="self-start sm:self-center">{button}</PayNowButton>
      ) : (
        <Button asChild variant={hero ? 'gold' : 'outline'} className="min-h-11 shrink-0 self-start sm:self-center">
          <Link to={rowHref(row, registrations)} aria-label={`${button}, ${row.words}`}>{button}</Link>
        </Button>
      )}
    </li>
  )
}

/** To do: the hero, at most two more rows, and the rest behind "Show n more", which keeps the focus on its own button. */
export function TodoHero({ rows, registrations, pay }: { rows: ReadonlyArray<TodoRow>; registrations: ReadonlyArray<ApiRegistration>; pay: PayNow }) {
  const [all, setAll] = useState(false)
  const { hero, more, later } = splitTodo(rows)
  if (!hero) {
    return (
      <p className="flex items-center gap-2 rounded-xl border bg-card px-4 py-4 text-ink shadow-sm">
        <Check className="size-5 text-ok" aria-hidden="true" />
        Nothing is waiting on you. You are all caught up.
      </p>
    )
  }
  return (
    <div>
      <ul className="space-y-3">
        <TodoRowView row={hero} registrations={registrations} pay={pay} hero />
        {more.map((row) => <TodoRowView key={row.id} row={row} registrations={registrations} pay={pay} hero={false} />)}
        {all && later.map((row) => <TodoRowView key={row.id} row={row} registrations={registrations} pay={pay} hero={false} />)}
      </ul>
      {later.length > 0 && (
        <Button type="button" variant="outline" className="mt-3 min-h-11" aria-expanded={all} onClick={() => setAll((v) => !v)}>
          {all ? 'Show fewer' : `Show ${later.length} more`}
        </Button>
      )}
    </div>
  )
}

/** The next event: status chips, its name, a date block, the day and the time in Central time, the place, one line on what to do next and View event. */
export function NextEventCard({ reg, now }: { reg: ApiRegistration; now: Date }) {
  const name = eventNameOf(reg)
  const first = dayOf(reg.tournament_date)
  const block = first ? dateBlock(first) : null
  const round = whenParts(reg.first_round_at)
  const when = first ? rangeWords(first, dayOf(reg.tournament_end_date)) : null
  const childName = reg.is_child_entry && reg.player_name?.trim() ? reg.player_name.trim() : null
  return (
    <div className="flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-sm sm:flex-row sm:items-start">
      {block && (
        <div aria-hidden="true" className="w-14 shrink-0 overflow-hidden rounded-lg border bg-card text-center">
          <div className="bg-brand-navy py-0.5 text-[11px] font-bold tracking-wide text-white">{block.weekday}</div>
          <div className="text-2xl font-bold leading-tight text-ink">{block.date}</div>
          <div className="pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground">{block.month}</div>
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap gap-2">
          <StatusChip status={entryStatus(reg)} />
          <Chip className="bg-muted text-ink">{childName ? `For ${childName}` : 'You are playing'}</Chip>
        </div>
        <h4 className="mt-2 break-words text-lg font-bold text-ink">{name}</h4>
        {when && (
          <p className="mt-1 break-words text-sm text-muted-foreground">
            {when}
            {!reg.current_pairing && round?.time ? `, Round 1 at ${round.time} Central time` : ''}
          </p>
        )}
        {reg.tournament_location && <p className="break-words text-sm text-muted-foreground">{reg.tournament_location}</p>}
        <RoundLine reg={reg} />
        <p className="mt-3 flex items-start gap-2 break-words text-sm text-ink">
          <ArrowRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          {nextStep(reg, now)}
        </p>
      </div>
      <Button asChild variant="outline" className="min-h-11 shrink-0 self-start">
        <Link to={eventHref(reg)} aria-label={`View event, ${name}`}>View event</Link>
      </Button>
    </div>
  )
}

/**
 * Home: To do, then Coming up. With no entry coming up and `lead` given, the membership card comes first, what waits next (one
 * line when nothing does), then LCA's next tournaments.
 */
export function HomePanel({ rows, registrations, now, pay, lead }: {
  rows: ReadonlyArray<TodoRow>
  registrations: ReadonlyArray<ApiRegistration>
  now: Date
  pay: PayNow
  /** For someone with no entry coming up: their card, null for none to show, and the next events, null while they load. */
  lead?: { card: ReactNode; events: readonly EventRow[] | null }
}) {
  const next = nextEntry(registrations, now)
  const { upcoming } = splitRegistrations(registrations, now)
  const also = upcoming.filter((reg) => reg.id !== next?.id).slice(0, 2)
  const waiting = rows.length
  const calm = lead !== undefined && waiting === 0
  return (
    <div className={lead ? 'space-y-6' : 'space-y-10'}>
      {lead?.card}
      {calm ? (
        <p className="flex items-center gap-2 text-[15px] text-ink-muted">
          <Check className="size-5 flex-none text-ok" aria-hidden="true" />
          Nothing is waiting on you.
        </p>
      ) : <section aria-labelledby="home-todo">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4">
          <h3 id="home-todo" className="text-lg font-bold text-ink">To do</h3>
          {waiting > 0 && <p className="text-sm text-muted-foreground">{waiting === 1 ? '1 thing waiting' : `${waiting.toLocaleString('en-US')} things waiting`}</p>}
        </div>
        <PayNowNotice pay={pay} />
        <TodoHero rows={rows} registrations={registrations} pay={pay} />
      </section>}

      {lead && (lead.events === null || lead.events.length > 0) ? <NextTournaments events={lead.events} /> : <section aria-labelledby="home-coming">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4">
          <h3 id="home-coming" className="text-lg font-bold text-ink">Coming up</h3>
          {upcoming.length > 0 && <p className="text-sm text-muted-foreground">{upcoming.length === 1 ? '1 registration' : `${upcoming.length.toLocaleString('en-US')} registrations`}</p>}
        </div>
        {next ? (
          <NextEventCard reg={next} now={now} />
        ) : (
          <div className="rounded-xl border bg-card p-5 shadow-sm">
            <p className="font-semibold text-ink">Nothing coming up yet</p>
            <p className="mt-1 text-sm text-muted-foreground">Your next tournament will show here, with its day, place and what to do before it.</p>
            <Button asChild variant={waiting > 0 ? 'outline' : 'do'} className="mt-4 min-h-11">
              <Link to="/tournaments">Browse tournaments</Link>
            </Button>
          </div>
        )}
        {also.length > 0 && (
          <div className="mt-6">
            <h4 className="mb-2 text-base font-semibold text-ink">Also registered</h4>
            <EntryList label="Also registered">{also.map((reg) => <EntryRow key={reg.id} reg={reg} upcoming />)}</EntryList>
          </div>
        )}
        {upcoming.length > 1 && (
          <Link to={`/dashboard${searchForItem('', 'registrations')}`} className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-ink underline underline-offset-4">
            See all {upcoming.length.toLocaleString('en-US')} registrations
          </Link>
        )}
      </section>}
    </div>
  )
}
