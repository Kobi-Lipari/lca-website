// src/pages/tournamentManage/CheckInList.tsx
//
// The check-in list at the top of an event's Registration tab, made for a
// director's phone (the checkInList switch): one search box, a row of filters
// and one large button for each player. The button is the navy one: gold is
// kept for a screen's one main action (docs/style/buttons.md). Its rules are in
// src/areas/workspace/checkInList.ts; the check-in itself is the Registration
// tab's own (handleRosterUpdate), so the list and the table under it always
// agree.
import { useId, useState } from 'react'
import { Check } from 'lucide-react'
import { FilterChip } from '@/components/ui/filter-chip'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import type { ApiManageRosterPlayer } from '@/lib/api'
import { CHOSEN } from './classes'
import {
  CHECK_IN_START, EVERY_SECTION, checkInDetail, checkInEmptyWords, checkInRows, checkInTally, owesFee,
  type CheckInQuery,
} from '@/areas/workspace/checkInList'

interface CheckInListProps {
  roster: readonly ApiManageRosterPlayer[]
  /** The event's sections, in its own order. */
  sections: readonly string[]
  /** The entry being saved, if any. */
  saving: string | null
  onCheckIn: (player: ApiManageRosterPlayer, checkedIn: boolean) => void
  /** The rest of what the table under the list changes, offered when a player's name is tapped. */
  onChange: (player: ApiManageRosterPlayer, patch: PlayerPatch) => void
  rounds: number
  /** Only an LCA admin may mark an entry refunded, or change one that is. */
  canRefund: boolean
}

export interface PlayerPatch {
  section?: string
  paymentStatus?: 'paid' | 'pending' | 'refunded'
  byeRounds?: number[]
  withdrawn?: boolean
}

export function CheckInList({ roster, sections, saving, onCheckIn, onChange, rounds, canRefund }: CheckInListProps) {
  const [open, setOpen] = useState<string | null>(null)
  const field = useId()
  const [query, setQuery] = useState<CheckInQuery>(CHECK_IN_START)
  // A section taken off the event leaves the filter on every section.
  const section = sections.includes(query.section) ? query.section : EVERY_SECTION
  const asked = { ...query, section }
  const tally = checkInTally(roster, section)
  const rows = checkInRows(roster, asked)

  return (
    <section aria-labelledby={`${field}-h`} className="space-y-4 rounded-xl border bg-card p-4 shadow-sm sm:p-6">
      <div>
        <h2 id={`${field}-h`} className="text-lg font-bold text-ink">Check-in</h2>
        <p className="mt-1 text-sm text-muted-foreground" aria-live="polite">
          <strong className="text-ink">{tally.here}</strong> of <strong className="text-ink">{tally.all}</strong> checked in
          {section !== EVERY_SECTION ? ` in ${section}` : ''}
        </p>
      </div>
      <div className="space-y-1">
        <Label htmlFor={field}>Name or US Chess ID</Label>
        <Input
          id={field}
          type="search"
          className="min-h-12 text-base"
          autoComplete="off"
          enterKeyHint="search"
          value={query.search}
          onChange={(e) => setQuery((q) => ({ ...q, search: e.target.value }))}
        />
      </div>
      <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
        <FilterChip large label="All" count={tally.all} pressed={query.show === 'all'} onPressedChange={() => setQuery((q) => ({ ...q, show: 'all' }))} />
        <FilterChip large label="Not here" count={tally.notHere} pressed={query.show === 'notHere'} onPressedChange={() => setQuery((q) => ({ ...q, show: 'notHere' }))} />
        <FilterChip large label="Here" count={tally.here} pressed={query.show === 'here'} onPressedChange={() => setQuery((q) => ({ ...q, show: 'here' }))} />
      </div>
      {sections.length > 1 && (
        <div className="space-y-1">
          <Label htmlFor={`${field}-s`}>Section</Label>
          <select
            id={`${field}-s`}
            className="min-h-11 w-full rounded-md border bg-background px-3 py-2 text-base sm:w-auto sm:text-sm"
            value={section}
            onChange={(e) => setQuery((q) => ({ ...q, section: e.target.value }))}
          >
            <option value={EVERY_SECTION}>All sections</option>
            {sections.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </div>
      )}
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{checkInEmptyWords(roster, asked)}</p>
      ) : (
        <ul aria-label="Players" className="divide-y rounded-lg border">
          {rows.map((p) => {
            const here = Boolean(p.checked_in_at)
            return (
              <li key={p.registration_id} className="flex min-h-16 flex-wrap items-center justify-between gap-x-3 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p>
                    <button
                      type="button"
                      aria-expanded={open === p.registration_id}
                      onClick={() => setOpen((id) => (id === p.registration_id ? null : p.registration_id))}
                      className="min-h-11 max-w-full break-words text-left font-semibold text-ink underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-focus"
                    >
                      {p.full_name}
                    </button>
                  </p>
                  <p className="text-xs text-muted-foreground">{checkInDetail(p, roster)}</p>
                  {owesFee(p) && (
                    <p className="mt-1">
                      <span className="rounded-full bg-lca-gold/20 px-2 py-0.5 text-[11px] font-medium text-ink">Fee not paid</span>
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  aria-pressed={here}
                  aria-label={`${here ? 'Here' : 'Check in'}: ${p.full_name}`}
                  disabled={saving === p.registration_id}
                  onClick={() => {
                    // The next player's name is typed into an empty box.
                    if (!here) setQuery((q) => ({ ...q, search: '' }))
                    onCheckIn(p, !here)
                  }}
                  className={cn(
                    'inline-flex min-h-12 w-28 shrink-0 items-center justify-center gap-1.5 rounded-lg border px-3 text-base font-semibold transition-colors disabled:opacity-60',
                    'outline-none focus-visible:ring-3 focus-visible:ring-focus',
                    here
                      ? 'border-ok-700 bg-ok-50 text-ok-900'
                      : 'border-transparent bg-primary text-primary-foreground hover:bg-primary/80',
                  )}
                >
                  {here && <Check className="size-4" aria-hidden="true" />}
                  {here ? 'Here' : 'Check in'}
                </button>
                {open === p.registration_id && (
                  <PlayerChanges player={p} sections={sections} rounds={rounds} canRefund={canRefund} busy={saving === p.registration_id} onChange={(patch) => onChange(p, patch)} />
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

const PICK = 'mt-1 block min-h-11 w-full rounded-md border bg-background px-3 py-2 text-base'

/** Section, payment, half-point byes and withdrawal for one player, under their row. */
function PlayerChanges({ player, sections, rounds, canRefund, busy, onChange }: {
  player: ApiManageRosterPlayer
  sections: readonly string[]
  rounds: number
  canRefund: boolean
  busy: boolean
  onChange: (patch: PlayerPatch) => void
}) {
  const byes = player.bye_rounds ?? []
  return (
    <div role="group" aria-label={`Changes for ${player.full_name}`} className="mt-2 w-full space-y-3 border-t pt-3 pb-1 text-sm">
      <label className="block font-medium text-ink">
        Section
        <select className={PICK} value={player.section} disabled={busy} onChange={(e) => onChange({ section: e.target.value })}>
          {sections.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
      </label>
      <label className="block font-medium text-ink">
        Payment
        <select
          className={PICK}
          value={player.payment_status}
          disabled={busy || (!canRefund && player.payment_status === 'refunded')}
          onChange={(e) => onChange({ paymentStatus: e.target.value as PlayerPatch['paymentStatus'] })}
        >
          <option value="pending">pending</option>
          <option value="paid">paid</option>
          <option value="refunded" disabled={!canRefund}>{canRefund ? 'refunded' : 'refunded (admin)'}</option>
        </select>
      </label>
      <div>
        <p className="font-medium text-ink">Half-point byes</p>
        <div className="mt-1 flex flex-wrap gap-2">
          {Array.from({ length: rounds }, (_, i) => i + 1).map((round) => {
            const on = byes.includes(round)
            return (
              <button
                key={round}
                type="button"
                disabled={busy}
                aria-pressed={on}
                onClick={() => onChange({ byeRounds: on ? byes.filter((r) => r !== round) : [...byes, round].sort((a, b) => a - b) })}
                className={cn('min-h-11 rounded-lg border px-3 font-medium disabled:opacity-60', on ? CHOSEN : 'text-ink')}
              >
                Round {round}
              </button>
            )
          })}
        </div>
      </div>
      <button type="button" disabled={busy} onClick={() => onChange({ withdrawn: true })} className="min-h-11 rounded-lg border px-4 font-medium text-ink disabled:opacity-60">
        Withdraw
      </button>
    </div>
  )
}
