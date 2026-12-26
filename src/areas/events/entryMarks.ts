// src/areas/events/entryMarks.ts
//
// Which events the person, or a child of theirs, is already entered in, in
// the words the Tournaments list and the event page say. Read from the
// entries GET /api/me gives. A withdrawn or refunded entry and one for a
// cancelled event mark nothing. The person's own entry is named first.
import { isCancelled } from '@domain/events/cancelled'
import type { ApiRegistration } from '@/areas/registration/api'

export interface EntryMark {
  readonly words: string
  /** True for the person's own entry: the page then offers no Register button. */
  readonly self: boolean
}

export function entryMarks(registrations: ReadonlyArray<ApiRegistration>): Map<string, EntryMark> {
  const by = new Map<string, ApiRegistration[]>()
  for (const reg of registrations) {
    if (reg.withdrawn_at || reg.payment_status === 'refunded' || isCancelled(reg.cancelled_at)) continue
    by.set(reg.tournament_id, [...(by.get(reg.tournament_id) ?? []), reg])
  }
  const marks = new Map<string, EntryMark>()
  for (const [id, entries] of by) {
    const own = entries.find((r) => !r.is_child_entry)
    if (own) {
      marks.set(id, { words: own.waitlisted_at ? 'You’re on the waitlist' : 'You’re entered', self: true })
      continue
    }
    const names = entries.map((r) => ({ first: r.player_name?.trim().split(/\s+/)[0] || 'Your child', waiting: !!r.waitlisted_at }))
    const said = names.map((n) => `${n.first} is ${n.waiting ? 'on the waitlist' : 'entered'}`)
    marks.set(id, { words: said.join(', '), self: false })
  }
  return marks
}
