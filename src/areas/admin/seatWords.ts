// src/areas/admin/seatWords.ts
//
// What Admin asks before a board seat's holder is removed, on Board seats and in the Members table. Ending a term takes
// away what the seat opens for its holder at once (the seat's inbox, and for some seats the mail archive, the sponsors,
// the site's photos or group email), so one press of a small button no longer does it without a question.

/** Asked before one holder is removed from a seat. */
export function removeHolderQuestion(memberName: string, seatRole: string): string {
  return `Remove ${memberName} from ${seatRole}? Their term ends now, and they lose what the seat opens for them. Their account stays, and you can give them the seat again.`
}

/** Asked before every holder of a shared seat is removed at once. */
export function vacateSeatQuestion(seatRole: string, holders: number): string {
  return `Remove all ${holders} holders of ${seatRole}? Each term ends now, and they lose what the seat opens for them. Their accounts stay.`
}
