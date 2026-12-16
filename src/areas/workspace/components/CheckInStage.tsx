// src/areas/workspace/components/CheckInStage.tsx
//
// The check-in stage: one search field, Scan a card, counts in words, filter
// chips and 64 px rows with one action each. A checked-in player's row says
// Here in words on a green tint with dark words (never white on a light
// green), and shows no club.
import { useId, useMemo, useState } from 'react'
import { Check } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { FilterChip } from '@/components/ui/filter-chip'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { ApiManageRosterPlayer } from '@/lib/api'
import { FEATURES } from '@/lib/features'
import { cn } from '@/lib/utils'
import { activePlayers, checkInCounts, searchRoster } from '../consoleState'
import { CardScanField } from './CardScanField'
import { QrCheckIn } from './QrCheckIn'

type Filter = 'all' | 'needs' | 'notHere' | 'byes'

/** A US Chess ID's last four digits, as the row shows it. */
const idEnding = (id: string | null) => (id ? `US Chess ID ending ${id.slice(-4)}` : 'No US Chess ID')

export function CheckInStage({ tournamentId, onCardCheckedIn, roster, saving, canEdit, onCheckIn, onCheckInMany }: {
  tournamentId: string
  onCardCheckedIn?: () => void | Promise<void>
  roster: readonly ApiManageRosterPlayer[]
  /** The registration being saved, if any. */
  saving: string | null
  canEdit: boolean
  onCheckIn: (player: ApiManageRosterPlayer, checkedIn: boolean) => void
  /** Mark everyone left as here. */
  onCheckInMany: (players: ApiManageRosterPlayer[]) => void
}) {
  const field = useId()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const active = useMemo(() => activePlayers(roster), [roster])
  const counts = checkInCounts(roster)
  const needsLook = (p: ApiManageRosterPlayer) => !p.uscf_id
  const rows = useMemo(() => searchRoster(active, query).filter((p) => {
    if (filter === 'needs') return needsLook(p)
    if (filter === 'notHere') return !p.checked_in_at
    if (filter === 'byes') return p.bye_rounds.includes(1)
    return true
  }), [active, query, filter])
  const left = active.filter((p) => !p.checked_in_at)

  return (
    <section aria-labelledby="checkin-h" className="space-y-4 rounded-xl border bg-card p-4">
      <h2 id="checkin-h" className="text-lg font-bold text-ink">Check-in</h2>
      <p className="text-sm text-ink-muted">
        <strong className="text-ink">{counts.here}</strong> here · <strong className="text-ink">{counts.byes}</strong> byes ·{' '}
        <strong className="text-ink">{counts.notHere}</strong> not here yet · <strong className="text-ink">{counts.withdrew}</strong> withdrew
      </p>
      <div className="space-y-1">
        <Label htmlFor={field}>Name or US Chess ID</Label>
        <Input id={field} className="min-h-11" type="search" value={query} autoComplete="off" onChange={(e) => setQuery(e.target.value)} />
      </div>
      {FEATURES.memberCardQr && <CardScanField tournamentId={tournamentId} disabled={!canEdit} onCheckedIn={onCardCheckedIn} />}
      <QrCheckIn roster={active} disabled={!canEdit} onCheckIn={(p) => onCheckIn(p, true)} />
      <div role="group" aria-label="Show" className="flex flex-wrap gap-2 [&_button]:min-h-11">
        <FilterChip className="min-h-11" label="All" pressed={filter === 'all'} count={active.length} onPressedChange={() => setFilter('all')} />
        <FilterChip className="min-h-11" label="Needs a look" pressed={filter === 'needs'} count={active.filter(needsLook).length} onPressedChange={() => setFilter('needs')} />
        <FilterChip className="min-h-11" label="Not here" pressed={filter === 'notHere'} count={left.length} onPressedChange={() => setFilter('notHere')} />
        <FilterChip className="min-h-11" label="Byes" pressed={filter === 'byes'} count={counts.byes + active.filter((p) => p.checked_in_at && p.bye_rounds.includes(1)).length} onPressedChange={() => setFilter('byes')} />
      </div>
      {canEdit && left.length > 0 && (
        <Button type="button" variant="outline" className="min-h-11" disabled={saving !== null} onClick={() => onCheckInMany(left)}>
          Mark everyone left as here ({left.length})
        </Button>
      )}
      {rows.length === 0 ? (
        <p className="text-sm text-ink-muted">{query ? 'No player matches that search.' : 'No players in this view.'}</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {rows.map((p) => {
            const here = Boolean(p.checked_in_at)
            return (
              <li key={p.registration_id} className="flex min-h-16 flex-wrap items-center justify-between gap-3 px-3 py-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-ink">{p.full_name}</p>
                  <p className="text-xs text-ink-muted">
                    {p.section} · {p.uscf_rating ?? 'Unrated'} · {idEnding(p.uscf_id)}
                    {p.bye_rounds.length > 0 ? ` · Bye round ${p.bye_rounds.join(', ')}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  aria-pressed={here}
                  disabled={!canEdit || saving === p.registration_id}
                  onClick={() => onCheckIn(p, !here)}
                  aria-label={`${here ? 'Here' : 'Check in'}: ${p.full_name}`}
                  className={cn(
                    'inline-flex min-h-11 min-w-[7rem] items-center justify-center gap-1 rounded-md border px-4 text-sm font-semibold disabled:opacity-60',
                    here ? 'border-ok-700 bg-ok-50 text-ok-900' : 'bg-background text-ink hover:bg-muted',
                  )}
                >
                  {here && <Check className="size-4" aria-hidden="true" />}
                  {here ? 'Here' : 'Check in'}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
