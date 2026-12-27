// domain/events/eventPage.ts
// What the unified event page works out from an event's own columns: the stage
// it is in on a given moment, the entry fee ladder it shows, and the day text.
// Pure: the page passes plain values in, so the stage and the fee lines read
// the same on the server and in the browser, and the tests need no clock.
//
// The stage follows the dates and the registration switch only. Everyone sees
// the same stage; nothing here depends on who is looking.

import { hasPassed, lcaTimeToMs } from '../format/centralTime'
import { formatDate, zonedParts } from '../format/date'
import { eventEndMs } from './eventMode'

/** Where an event is for the people reading its page. */
export const EVENT_STAGES = ['before', 'open', 'closed', 'live', 'finished'] as const
export type EventStage = (typeof EVENT_STAGES)[number]

export interface EventStageInput {
  /** Day 1, "YYYY-MM-DD". */
  date: string
  /** The last day, or null for a one-day event. */
  endDate: string | null
  status: 'upcoming' | 'active' | 'completed'
  registrationStatus: 'draft' | 'open' | 'closed'
  /** When registration is set to open, Central wall-clock; null when not scheduled. */
  registrationOpensAt: string | null
  /** When online entry ends: the closing time, else the deadline. */
  registrationClosesAt: string | null
}

/**
 * before: registration has not opened. open: entries are taken. closed: online
 * entry has ended and the event has not started. live: day 1 has begun and the
 * last day has not ended. finished: the event is over or marked completed.
 */
export function eventStage(input: EventStageInput, nowMs: number): EventStage {
  if (input.status === 'completed') return 'finished'
  const end = eventEndMs(input)
  if (end !== null && end <= nowMs) return 'finished'
  if (input.status === 'active') return 'live'
  if (lcaTimeToMs(`${input.date} 00:00`) <= nowMs) return 'live'
  if (input.registrationStatus === 'closed') return 'closed'
  if (input.registrationStatus === 'open') {
    if (input.registrationOpensAt && !hasPassed(input.registrationOpensAt, nowMs)) return 'before'
    return hasPassed(input.registrationClosesAt, nowMs) ? 'closed' : 'open'
  }
  return 'before'
}

/** The dates with their weekdays: "Sat, Oct 24, 2026" or "Sat, Oct 24 to Sun, Oct 25, 2026". */
export function eventDatesText(date: string, endDate: string | null): string {
  if (!endDate || endDate === date) return formatDate(date, { year: true })
  return `${formatDate(date)} to ${formatDate(endDate, { year: true })}`
}

/** Whole Central calendar days from `nowMs` to day 1; 0 on the day or after. */
export function daysToStart(date: string, nowMs: number): number {
  const today = zonedParts(nowMs)
  const first = zonedParts(`${date} 12:00`)
  if (!today || !first) return 0
  const asDay = (p: { year: number; month: number; day: number }) => Date.UTC(p.year, p.month - 1, p.day)
  return Math.max(0, Math.round((asDay(first) - asDay(today)) / 86_400_000))
}

export interface FeeLine {
  key: 'early' | 'regular' | 'late'
  /** "Early entry", "Entry fee" or "Late entry". */
  label: string
  /** "$50", or "$40 to $60" where sections differ. */
  amount: string
  /** When the tier ends or starts, with its weekday; null for the regular line. */
  when: string | null
  /** True for the tier that applies at the moment asked. */
  current: boolean
}

interface LadderSection { fees: { regular: number; early: number | null; late: number | null } }
interface LadderTournament { early_deadline?: string | null; late_after?: string | null }

const dollars = (n: number) => (n <= 0 ? 'Free' : `$${Number.isInteger(n) ? n : n.toFixed(2)}`)

function range(values: number[]): string {
  const low = Math.min(...values)
  const high = Math.max(...values)
  return low === high ? dollars(low) : `${dollars(low)} to ${dollars(high)}`
}

/**
 * The entry fee ladder, only the tiers the setup has: one line "Entry fee $50"
 * when only the regular price exists, with early and late lines around it
 * otherwise. No member price anywhere (D11).
 */
export function feeLadder(sections: readonly LadderSection[], tournament: LadderTournament, nowMs: number): FeeLine[] {
  if (sections.length === 0) return []
  const early = sections.map((s) => s.fees.early).filter((n): n is number => n !== null)
  const late = sections.map((s) => s.fees.late).filter((n): n is number => n !== null)
  const hasEarly = early.length > 0 && !!tournament.early_deadline
  const hasLate = late.length > 0 && !!tournament.late_after
  const earlyOpen = hasEarly && !hasPassed(tournament.early_deadline, nowMs)
  const lateOn = hasLate && hasPassed(tournament.late_after, nowMs)
  const lines: FeeLine[] = []
  if (hasEarly) {
    lines.push({
      key: 'early', label: 'Early entry', amount: range(early),
      when: `through ${formatDate(tournament.early_deadline)}`, current: earlyOpen,
    })
  }
  lines.push({
    key: 'regular', label: hasEarly || hasLate ? 'Regular entry' : 'Entry fee',
    amount: range(sections.map((s) => s.fees.regular)), when: null, current: !earlyOpen && !lateOn,
  })
  if (hasLate) {
    lines.push({
      key: 'late', label: 'Late entry', amount: range(late),
      when: `from ${formatDate(tournament.late_after)}`, current: lateOn,
    })
  }
  return lines
}

/** A venue's directions link: opens the maps app with the place filled in. No request is made here. */
export function directionsUrl(venue: string | null, location: string): string {
  const place = [venue, location].filter(Boolean).join(', ')
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place)}`
}
