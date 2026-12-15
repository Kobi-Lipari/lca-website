// src/areas/governance/boardEntries.ts
//
// What the Board page still needs from each person on it: a photo, a short
// bio, or both. Read by the reminder on My Profile (BoardEntryPrompt) and the
// Board page list in Admin (BoardPageChecklist), from the Board page's own
// seat list, so both name exactly the entries the page shows. An open seat
// needs nothing: it shows no one.
import type { ApiBoardSeat } from '@/lib/api'
import { holderNameOf } from '@/areas/governance/seatHolder'

export interface BoardEntryGap {
  seatId: string
  role: string
  /** The member's id for a seat holder; undefined for a seat with no member linked. */
  memberId?: string
  name: string
  needsPhoto: boolean
  needsBio: boolean
}

/** The key My Profile's "Not now" is kept under, in this browser only, one for each member. */
export const boardPromptKey = (memberId: string) => `lca-board-entry-prompt-hidden:${memberId}`

/** The id of a seat's card in the Board page's editable view, so a link can open on it. */
export const seatCardId = (seatId: string) => `seat-card-${seatId}`

/** Each entry on the Board page that has no photo or no bio, in the page's order. */
export function boardEntryGaps(seats: ApiBoardSeat[]): BoardEntryGap[] {
  const gaps: BoardEntryGap[] = []
  for (const seat of seats) {
    const holders = seat.holders ?? []
    if (holders.length > 0) {
      for (const h of holders) {
        const needsPhoto = !h.photo_url
        const needsBio = !h.bio
        if (needsPhoto || needsBio) gaps.push({ seatId: seat.id, role: seat.role, memberId: h.member_id, name: h.name, needsPhoto, needsBio })
      }
      continue
    }
    const typed = holderNameOf(seat)
    if (typed === null) continue
    const needsPhoto = !seat.photo_url
    const needsBio = !seat.bio
    if (needsPhoto || needsBio) gaps.push({ seatId: seat.id, role: seat.role, name: typed, needsPhoto, needsBio })
  }
  return gaps
}

/** "a photo", "a short bio" or "a photo and a short bio". */
export function missingWords(gap: Pick<BoardEntryGap, 'needsPhoto' | 'needsBio'>): string {
  if (gap.needsPhoto && gap.needsBio) return 'a photo and a short bio'
  return gap.needsPhoto ? 'a photo' : 'a short bio'
}
