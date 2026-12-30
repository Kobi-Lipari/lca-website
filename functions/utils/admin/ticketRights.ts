// functions/utils/admin/ticketRights.ts
//
// What the caller may do with one message of the board inbox, from what requireSeatAccess answered. A null seat is the
// general inbox, which only an LCA admin deletes from.

import type { SeatAccess } from '../auth'

export function ticketRights(access: SeatAccess, seatId: string | null): { can_reply: boolean; can_delete: boolean } {
  return {
    can_reply: access.isAdmin || (seatId ? access.replySeatIds.includes(seatId) : access.replyGeneral),
    can_delete: access.isAdmin || (!!seatId && access.deleteSeatIds.includes(seatId)),
  }
}
