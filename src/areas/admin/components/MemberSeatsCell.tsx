// src/areas/admin/components/MemberSeatsCell.tsx
//
// Member-side view of board_seat_assignments: "what does this person hold?"
// The Board seats tab is the same data read the other way round ("who holds
// this office?"). Both write through /api/admin/board-seats.

import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import type {
  ApiAdminBoardSeat,
  ApiAdminMember,
  ApiSeatHolder,
} from '@/lib/api'

export function MemberSeatsCell({
  member, name = member.full_name, seats, holders, busy, onAdd, onRemove,
}: {
  member: ApiAdminMember
  /** Who the cell's buttons are for, as the row's other controls name them. */
  name?: string
  seats: ApiAdminBoardSeat[]
  holders: ApiSeatHolder[]
  busy: boolean
  onAdd: (seatId: string, memberId: string) => void
  onRemove: (seatId: string, memberId: string) => void
}) {
  const [open, setOpen] = useState(false)
  // Set when picking an unshared seat someone else holds — assigning would
  // evict them, so it asks first rather than silently replacing.
  const [confirming, setConfirming] = useState<ApiAdminBoardSeat | null>(null)

  const held = holders.filter((h) => h.member_id === member.id)
  const heldSeatIds = new Set(held.map((h) => h.seat_id))
  const available = seats.filter((s) => s.is_active && !heldSeatIds.has(s.id))

  function occupantOf(seat: ApiAdminBoardSeat): ApiSeatHolder | undefined {
    return holders.find((h) => h.seat_id === seat.id)
  }

  function pick(seat: ApiAdminBoardSeat) {
    const occupant = occupantOf(seat)
    if (occupant && !seat.is_shared) {
      setConfirming(seat)
      return
    }
    onAdd(seat.id, member.id)
    setOpen(false)
  }

  return (
    <div className="relative">
      <div className="flex flex-wrap items-center gap-1">
        {held.map((h) => {
          const seat = seats.find((s) => s.id === h.seat_id)
          return (
            <span
              key={h.assignment_id}
              className="inline-flex items-center rounded-full border border-lca-gold/40 bg-lca-gold/10 pl-3 text-xs font-medium text-gold-ink-badge"
            >
              {seat?.role ?? 'Seat'}
              <button
                type="button"
                disabled={busy}
                onClick={() => onRemove(h.seat_id, member.id)}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full hover:text-destructive disabled:opacity-40"
                aria-label={`Remove ${name} from ${seat?.role ?? 'seat'}`}
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </span>
          )
        })}

        <button
          type="button"
          disabled={busy}
          onClick={() => { setOpen((o) => !o); setConfirming(null) }}
          // With a seat held, the button shows the plus alone, so its name says what it does and for whom.
          aria-label={`Add a seat for ${name}`}
          className={cn(
            'inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-full border border-dashed px-3 text-xs text-muted-foreground transition-colors hover:border-lca-gold hover:text-gold-ink-badge',
            held.length === 0 && 'border-solid',
          )}
        >
          <Plus className="size-3.5" aria-hidden="true" /> {held.length === 0 ? 'Seat' : ''}
        </button>
      </div>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => { setOpen(false); setConfirming(null) }} />
          <div className="absolute left-0 top-full z-50 mt-1 max-h-64 w-64 overflow-y-auto rounded-lg border bg-background p-1 shadow-lg">
            {confirming ? (
              <div className="p-2">
                <p className="text-xs text-foreground">
                  <span className="font-semibold">{confirming.role}</span> is held by{' '}
                  {occupantOf(confirming)?.member_name}. Assigning {member.full_name}{' '}
                  ends their term and removes their access to that inbox.
                </p>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    className="min-h-11 flex-1 rounded-md bg-brand-navy px-2 py-1 text-xs font-medium text-white"
                    onClick={() => {
                      onAdd(confirming.id, member.id)
                      setConfirming(null)
                      setOpen(false)
                    }}
                  >
                    Replace
                  </button>
                  <button
                    type="button"
                    className="min-h-11 flex-1 rounded-md border px-2 py-1 text-xs"
                    onClick={() => setConfirming(null)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : available.length === 0 ? (
              <p className="px-2 py-3 text-center text-xs text-muted-foreground">
                No other seats available.
              </p>
            ) : (
              available.map((seat) => {
                const occupant = occupantOf(seat)
                return (
                  <button
                    key={seat.id}
                    type="button"
                    onClick={() => pick(seat)}
                    className="block min-h-11 w-full rounded-md px-2 py-1.5 text-left text-xs hover:bg-muted"
                  >
                    <span className="font-medium text-ink">{seat.role}</span>
                    {seat.is_shared === 1 ? (
                      <span className="ml-1 text-[10px] text-muted-foreground">· shared</span>
                    ) : occupant ? (
                      <span className="ml-1 text-[10px] text-muted-foreground">
                        · held by {occupant.member_name}
                      </span>
                    ) : null}
                  </button>
                )
              })
            )}
          </div>
        </>
      )}
    </div>
  )
}