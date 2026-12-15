// src/areas/governance/seatHolder.ts
//
// Who holds a seat, and so whether it is open: the one rule the Board page,
// its reminders and the Contact form's "Send to" list all read, so they never
// tell a visitor two things about the same seat.
//
// The server answers each seat with holder_name: the current holders' names
// joined with " & ", or, when no member account is linked, the name typed on
// the seat itself (src/areas/governance/api.ts, functions/api/board/seats.ts).
// A seat is open when that name is empty or "TBD", the word the seats are
// seeded with (migrations/0011_governance.sql). A seat with a typed name and
// no linked account is not open: it has a named officer, whose messages go to
// the LCA inbox until an account is linked. The count of linked accounts
// (holder_count) says where a message goes, never whether the seat is filled.
import type { ApiBoardSeat } from '@/lib/api'

type SeatHolder = Pick<ApiBoardSeat, 'holder_name'> & Partial<Pick<ApiBoardSeat, 'holders'>>

/** The name of the person (or the people, joined with " & ") in a seat, or null when the seat is open. */
export function holderNameOf(seat: SeatHolder): string | null {
  if ((seat.holders?.length ?? 0) > 0) return seat.holder_name
  const typed = (seat.holder_name ?? '').trim()
  return typed === '' || typed.toUpperCase() === 'TBD' ? null : typed
}

/** True when nobody is named in the seat. */
export const seatIsOpen = (seat: SeatHolder): boolean => holderNameOf(seat) === null
