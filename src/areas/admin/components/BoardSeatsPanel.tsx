// src/areas/admin/components/BoardSeatsPanel.tsx
//
// Drop this into AdminPage as its own tab. It is the only place a seat's
// holders change; the governance board editor still owns the seat's role name
// and sort order.

import { PinnedNote } from '@/components/PinnedNote'
import { useEffect, useRef, useState } from 'react'
import { Building2, ChevronDown, History, RotateCcw, UserMinus, UserPlus, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  adminAssignBoardSeat,
  adminGetBoardSeats,
  adminReactivateBoardSeat,
  adminRemoveBoardSeatHolder,
  adminSetSeatRegions,
  adminUpdateMemberRole,
  type ApiAdminBoardSeat,
  type ApiSeatAssignment,
  type ApiSeatHolder,
} from '@/lib/api'
import { ADMIN_SCROLL, PHONE_FLOWS } from '@/lib/brand'
import { REGIONS } from '@/lib/regions'
import { cn } from '@/lib/utils'
import { formatDate } from '@/lib/format'
import { memberSearchWords, useMemberSearch } from '@/areas/admin/useMemberSearch'
import { removeHolderQuestion, roleChangeQuestion, roleSavedWords, vacateSeatQuestion } from '@/areas/admin/seatWords'
import { offeredRoles, ROLE_LABELS, type MemberRole } from '@/areas/admin/roles'
import { useAuth } from '@/contexts/auth-context'

/** A term's start or end as the site writes a date, in Louisiana, read as the UTC that datetime('now') wrote. */
function termDate(value: string | null): string {
  if (!value) return 'present'
  return formatDate(value, { stored: 'utc', year: true })
}

/**
 * Which club regions a regional representative's seat covers. Whoever holds
 * the seat manages every club in them.
 */
function SeatRegions({ seat, clubsByRegion, busy, onChange }: {
  seat: ApiAdminBoardSeat
  clubsByRegion: Map<string, number>
  busy: boolean
  onChange: (regions: string[]) => void
}) {
  const regions = seat.regions ?? []
  const clubCount = regions.reduce((n, r) => n + (clubsByRegion.get(r) ?? 0), 0)
  const toggle = (r: string) =>
    onChange(regions.includes(r) ? regions.filter((x) => x !== r) : [...regions, r])

  return (
    <div className="mt-3 rounded-lg border border-dashed px-3 py-2.5">
      <p className="flex items-center gap-1.5 text-xs font-medium text-ink">
        <Building2 className="size-3.5 text-gold-ink" />
        {regions.length === 0
          ? 'No region set: this seat doesn\u2019t manage any clubs yet'
          : `Manages ${clubCount} ${clubCount === 1 ? 'club' : 'clubs'} in ${regions.join(', ')}`}
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={`Regions covered by ${seat.role}`}>
        {REGIONS.map((r) => {
          const on = regions.includes(r)
          return (
            <button
              key={r}
              type="button"
              disabled={busy}
              aria-pressed={on}
              onClick={() => toggle(r)}
              className={cn(
                'inline-flex min-h-11 items-center rounded-full border px-2.5 py-0.5 text-xs transition-colors disabled:opacity-60',
                on ? 'border-brand-navy bg-brand-navy text-white' : 'text-muted-foreground hover:border-ink/40',
              )}
            >
              {r} <span className={on ? 'text-white/80' : 'text-muted-foreground'}>· {clubsByRegion.get(r) ?? 0}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function SeatRow({
  seat, holders, history, busy, clubsByRegion, onAssign, onRemove, onVacate, onSetRegions, onReactivate,
}: {
  seat: ApiAdminBoardSeat
  holders: ApiSeatHolder[]
  history: ApiSeatAssignment[]
  busy: boolean
  clubsByRegion: Map<string, number>
  onAssign: (seatId: string, memberId: string, memberName: string) => void
  onRemove: (seatId: string, memberId: string, memberName: string) => void
  onVacate: (seatId: string) => void
  onSetRegions: (seatId: string, regions: string[]) => void
  onReactivate: (seatId: string) => void
}) {
  const [picking, setPicking] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [query, setQuery] = useState('')

  // The search offers no member who already holds the seat. The server finds them, by name or email.
  const search = useMemberSearch(query, { exclude: holders.map((h) => h.member_id) })
  const matches = search.matches

  // On a shared seat, adding never evicts — so the button says what it does.
  const addLabel = seat.is_shared
    ? 'Add holder'
    : holders.length > 0
      ? 'Replace'
      : 'Assign'

  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          {/* Takes the focus after "Bring back", since that button goes once the seat is in use. */}
          <p id={`seat-title-${seat.id}`} tabIndex={-1} className="text-[11px] font-semibold uppercase tracking-wide text-ink">
            {seat.role}
            {seat.is_shared === 1 && (
              <span className="ml-2 inline-flex items-center gap-1 rounded bg-lca-gold/15 px-1.5 py-0.5 text-[10px] font-normal text-gold-ink-badge">
                <Users className="size-2.5" /> shared
              </span>
            )}
            {!seat.is_active && (
              <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-[10px] font-normal text-ink">
                retired
              </span>
            )}
            {seat.is_listed === 0 && (
              <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-[10px] font-normal text-ink">
                not shown publicly
              </span>
            )}
          </p>

          {holders.length > 0 ? (
            <ul className="mt-1.5 space-y-1">
              {holders.map((h) => (
                <li key={h.assignment_id} className="flex items-center gap-2 text-sm">
                  <span className="font-semibold text-ink">{h.member_name}</span>
                  <span className="text-xs text-muted-foreground">
                    since {termDate(h.started_at)}
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    // One press ended a term at once. It asks first now: the holder loses what the seat opens.
                    onClick={() => { if (window.confirm(removeHolderQuestion(h.member_name, seat.role))) onRemove(seat.id, h.member_id, h.member_name) }}
                    className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-muted-foreground hover:text-destructive"
                    aria-label={`Remove ${h.member_name} from ${seat.role}`}
                  >
                    <UserMinus className="size-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm italic text-muted-foreground">
              No account linked. Messages go to the LCA inbox.
            </p>
          )}

          <p className="mt-1.5 text-xs text-muted-foreground">
            {seat.ticket_count} {seat.ticket_count === 1 ? 'message' : 'messages'} on file{seat.is_listed !== 0 && (
              <>
                {' · '}
                <a href={`/contact?to=${seat.slug}`} className="text-ink underline underline-offset-2">Contact form for this seat</a>
              </>
            )}
          </p>

          {!seat.is_active && seat.is_listed !== 0 && (
            <p id={`seat-back-note-${seat.id}`} className="mt-1.5 text-xs text-muted-foreground">
              Bringing it back shows it on the Board page and in the contact form.
            </p>
          )}
        </div>

        <div className="flex flex-shrink-0 gap-2">
          {!seat.is_active && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11"
              disabled={busy}
              onClick={() => onReactivate(seat.id)}
              aria-label={`Bring back ${seat.role}`}
              aria-describedby={seat.is_listed !== 0 ? `seat-back-note-${seat.id}` : undefined}
            >
              <RotateCcw className="mr-1.5 size-3.5" /> Bring back
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11"
            disabled={busy}
            aria-expanded={picking}
            aria-label={addLabel === 'Add holder' ? `Add holder for ${seat.role}` : addLabel === 'Replace' ? `Replace holder of ${seat.role}` : `Assign ${seat.role}`}
            onClick={() => setPicking((p) => !p)}
          >
            <UserPlus className="mr-1.5 size-3.5" aria-hidden="true" /> {addLabel}
          </Button>
          {holders.length > 1 && (
            <Button type="button" variant="outline" size="sm" className="min-h-11" disabled={busy} aria-label={`Vacate all of ${seat.role}`} onClick={() => { if (window.confirm(vacateSeatQuestion(seat.role, holders.length))) onVacate(seat.id) }}>
              Vacate all
            </Button>
          )}
        </div>
      </div>

      {seat.category === 'regional_rep' && seat.is_active === 1 && (
        <SeatRegions
          seat={seat}
          clubsByRegion={clubsByRegion}
          busy={busy}
          onChange={(regions) => onSetRegions(seat.id, regions)}
        />
      )}

      {picking && (
        <div className="mt-3 rounded-lg border bg-muted/30 p-3">
          <Input
            className="h-11 text-sm"
            autoFocus
            aria-label={`Search members by name or email, to hold ${seat.role}`}
            placeholder="Search members by name or email"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {memberSearchWords(search) ? (
            <p className="mt-2 text-xs text-muted-foreground">{memberSearchWords(search)}</p>
          ) : search.searched && matches.length === 0 && (
            <p className="mt-2 text-xs text-muted-foreground">
              No match. They need a member account before they can hold a seat.
            </p>
          )}
          <div className="mt-2 space-y-1">
            {matches.map((m) => (
              <button
                key={m.id}
                type="button"
                disabled={busy}
                onClick={() => {
                  onAssign(seat.id, m.id, m.full_name)
                  setPicking(false)
                  setQuery('')
                }}
                className="flex min-h-11 w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-sm hover:bg-background"
              >
                <span className="font-medium text-ink">{m.full_name}</span>
                <span className="text-xs text-muted-foreground">{m.email}</span>
              </button>
            ))}
          </div>
          <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
            {seat.is_shared === 1
              ? 'This seat can be held by several people at once. Adding someone leaves the current holders in place.'
              : 'Assigning replaces the current holder. They keep their account, ratings and registrations; they just stop seeing this inbox.'}
          </p>
        </div>
      )}

      {history.length > 0 && (
        <div className="mt-3">
          <button
            type="button"
            onClick={() => setShowHistory((s) => !s)}
            aria-expanded={showHistory}
            aria-label={`${history.length} ${history.length === 1 ? 'term' : 'terms'} on record for ${seat.role}`}
            className="inline-flex min-h-11 items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <History className="size-3" />
            {history.length} {history.length === 1 ? 'term' : 'terms'} on record
            <ChevronDown className={`size-3 transition-transform ${showHistory ? 'rotate-180' : ''}`} />
          </button>
          {showHistory && (
            <ul className="mt-2 space-y-1 border-l-2 border-muted pl-3 text-xs text-muted-foreground">
              {history.map((h) => (
                <li key={h.id}>
                  <span className="font-medium text-foreground">{h.member_name ?? 'Unknown'}</span>
                  {' · '}
                  {termDate(h.started_at)} to {termDate(h.ended_at)}
                  {h.note && <span className="italic">: {h.note}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

/** Someone whose term just ended: the site role they still have, which ending a seat does not change, and a way to change it. */
function RoleLeft({ holder }: { holder: ApiSeatHolder }) {
  const { user } = useAuth()
  const [role, setRole] = useState(holder.member_role as MemberRole)
  const [chosen, setChosen] = useState(role)
  const [note, setNote] = useState<{ words: string; failed: boolean } | null>(null)
  const [busy, setBusy] = useState(false)

  async function change() {
    if (!window.confirm(roleChangeQuestion(holder.member_name, role, chosen, holder.member_id === user?.id).message)) return
    setBusy(true)
    setNote(null)
    try {
      await adminUpdateMemberRole(holder.member_id, chosen)
      setRole(chosen)
      setNote({ words: roleSavedWords(holder.member_name, chosen), failed: false })
    } catch (err) {
      setNote({ words: err instanceof Error ? err.message : 'Could not change the role.', failed: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-lg border bg-card p-3 text-sm">
      <p className="text-ink">{holder.member_name} still has the site role {ROLE_LABELS[role] ?? role}. Ending a seat does not change it.</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <select className="min-h-11 rounded-md border bg-background px-2 text-sm" aria-label={`Site role for ${holder.member_name}`} value={chosen} onChange={(e) => setChosen(e.target.value as MemberRole)}>
          {offeredRoles(role).map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
        </select>
        <Button type="button" variant="outline" size="sm" className="min-h-11" disabled={busy || chosen === role} onClick={change}>Change role</Button>
      </div>
      {note && <p role={note.failed ? 'alert' : 'status'} className={cn('mt-2', note.failed ? 'text-destructive' : 'text-ok')}>{note.words}</p>}
    </div>
  )
}

export function BoardSeatsPanel() {
  const [seats, setSeats] = useState<ApiAdminBoardSeat[]>([])
  const [holders, setHolders] = useState<ApiSeatHolder[]>([])
  const [history, setHistory] = useState<ApiSeatAssignment[]>([])
  const [regionClubs, setRegionClubs] = useState<{ region: string; clubs: number }[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Said once a seat is back in use (the focus then goes to that seat's title), and after a holder is set or removed.
  const [status, setStatus] = useState('')
  const focusSeatId = useRef<string | null>(null)
  // The people whose terms the last change ended.
  const [ended, setEnded] = useState<ApiSeatHolder[]>([])

  useEffect(() => {
    if (!focusSeatId.current) return
    document.getElementById(`seat-title-${focusSeatId.current}`)?.focus()
    focusSeatId.current = null
  }, [seats])

  async function load() {
    const seatData = await adminGetBoardSeats()
    setSeats(seatData.seats)
    setHolders(seatData.holders)
    setHistory(seatData.history)
    setRegionClubs(seatData.regionClubs ?? [])
  }

  useEffect(() => {
    let cancelled = false
    adminGetBoardSeats()
      .then((seatData) => {
        if (cancelled) return
        setSeats(seatData.seats)
        setHolders(seatData.holders)
        setHistory(seatData.history)
        setRegionClubs(seatData.regionClubs ?? [])
      })
      .catch(() => { if (!cancelled) setError('Could not load board seats. Reload to try again.') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [])

  async function run(action: () => Promise<void>, failure: string): Promise<boolean> {
    setBusy(true)
    setError(null)
    setStatus('')
    setEnded([])
    try {
      await action()
      await load()
      return true
    } catch {
      setError(failure)
      return false
    } finally {
      setBusy(false)
    }
  }

  const clubsByRegion = new Map<string, number>(regionClubs.map((r) => [r.region, r.clubs] as [string, number]))
  const clubsWithoutRegion = clubsByRegion.get('') ?? 0

  if (loading) return <p className="text-sm text-muted-foreground">Loading…</p>

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-bold text-ink">Board seats</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Link member accounts to each seat. Messages sent through the board page
          stay with the seat, so whoever holds it next sees the full history.
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          Regional representative seats also pick the regions they cover. Whoever holds the seat can
          manage every club in those regions: the club page, news and logo.
        </p>
        {clubsWithoutRegion > 0 && (
          <p className="mt-2 rounded-md bg-lca-gold/10 px-3 py-2 text-xs text-gold-ink-badge">
            {clubsWithoutRegion} {clubsWithoutRegion === 1 ? 'club has' : 'clubs have'} no region set, so no
            regional representative manages {clubsWithoutRegion === 1 ? 'it' : 'them'}. Set the region on each club&rsquo;s page under Clubs.
          </p>
        )}
      </div>

      {error && (
        <PinnedNote>
          <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {error}
          </div>
        </PinnedNote>
      )}

      <p role="status" className={status ? 'text-sm text-ink' : 'sr-only'}>{status}</p>

      {ended.filter((h) => h.member_role).map((h) => <RoleLeft key={h.assignment_id} holder={h} />)}

      <div className={`${ADMIN_SCROLL} ${PHONE_FLOWS} space-y-3 pr-1`}>
        {seats.map((seat) => (
          <SeatRow
            key={seat.id}
            seat={seat}
            holders={holders.filter((h) => h.seat_id === seat.id)}
            history={history.filter((h) => h.seat_id === seat.id)}
            busy={busy}
            clubsByRegion={clubsByRegion}
            onSetRegions={(seatId, regions) =>
              run(
                async () => { await adminSetSeatRegions(seatId, regions) },
                'Could not save those regions. Try again.',
              )
            }
            onAssign={async (seatId, memberId, memberName) => {
              const replaced = seat.is_shared ? [] : holders.filter((h) => h.seat_id === seatId && h.member_id !== memberId)
              const done = await run(
                () => adminAssignBoardSeat(seatId, memberId),
                'That change didn\u2019t save. Try again.',
              )
              if (done) { setStatus(`${memberName} now holds ${seat.role}.`); setEnded(replaced) }
            }}
            onRemove={async (seatId, memberId, memberName) => {
              const done = await run(
                () => adminRemoveBoardSeatHolder(seatId, memberId),
                'Could not remove that holder.',
              )
              if (done) { setStatus(`${memberName} no longer holds ${seat.role}.`); setEnded(holders.filter((h) => h.seat_id === seatId && h.member_id === memberId)) }
            }}
            onVacate={async (seatId) => {
              const done = await run(
                () => adminAssignBoardSeat(seatId, null),
                'Could not vacate that seat.',
              )
              if (done) { setStatus(`Nobody holds ${seat.role} now.`); setEnded(holders.filter((h) => h.seat_id === seatId)) }
            }}
            onReactivate={async (seatId) => {
              // The list read after the press moves the focus to this seat's title.
              focusSeatId.current = seatId
              const done = await run(
                () => adminReactivateBoardSeat(seatId),
                'Could not bring that seat back. Try again.',
              )
              if (!done) {
                focusSeatId.current = null
                return
              }
              setStatus(`${seat.role} is back in use.`)
            }}
          />
        ))}
      </div>
    </div>
  )
}