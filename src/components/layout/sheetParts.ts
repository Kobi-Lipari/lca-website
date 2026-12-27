// src/components/layout/sheetParts.ts
//
// What the Menu sheet (src/components/layout/MobileMenu.tsx) says about the
// person signed in, as plain functions of what the sign-in context already
// holds, so each is tested without drawing the sheet (decision 118):
//
// - the letters of the account card's round mark, from the member's name,
//   which the sheet never shows in words, as the header never does;
// - the membership words of the card's status line: active through a date
//   with its weekday, ended, or none yet;
// - the person's next event: the soonest entry that is still on, on a day
//   that has not passed in Louisiana, with its date and its town.
//
// A file of its own, not the sheet's, since the lint rule for fast refresh
// wants a file that exports a component to export components alone.
import { zonedParts } from '@domain/format/date'
import type { ApiMember, ApiRegistration } from '@/lib/api'
import { formatDate } from '@/lib/format'
import { isCancelled } from '@domain/events/cancelled'

/**
 * Up to two capital letters for the account card's round mark: the first
 * letters of the first and last names, else of the first and last words of
 * the full name; null when there is no name to take them from, and the card
 * then draws a person icon instead.
 */
export function initialsOf(member: Pick<ApiMember, 'full_name' | 'first_name' | 'last_name'> | null | undefined): string | null {
  if (!member) return null
  const first = member.first_name?.trim()
  const last = member.last_name?.trim()
  const words = first || last ? [first ?? '', last ?? ''].filter(Boolean) : (member.full_name ?? '').trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return null
  const pick = words.length === 1 ? [words[0]] : [words[0], words[words.length - 1]]
  const letters = pick.map((word) => Array.from(word)[0] ?? '').join('').toLocaleUpperCase('en-US')
  return /\p{L}/u.test(letters) ? letters : null
}

/** The member's standing, as the account card's status line shows it. */
export type MembershipState = 'active' | 'ended' | 'none'

/** The account card's status line: the state, for its mark, and its words. */
export interface MembershipLine {
  readonly state: MembershipState
  readonly words: string
}

/**
 * The status line's words for the member: "Membership active through" and
 * the end date with its weekday and year, "Membership active" when no end
 * is on record, "Membership ended" once it has run out, and "No membership
 * yet" for someone who has never had one. Null while the member is loading
 * or could not be read, rather than a wrong line.
 */
export function membershipLine(member: Pick<ApiMember, 'membership_status' | 'membership_expiry'> | null | undefined, loading: boolean): MembershipLine | null {
  if (loading || !member) return null
  switch (member.membership_status) {
    case 'active': {
      const until = member.membership_expiry ? formatDate(member.membership_expiry, { year: true }) : ''
      return { state: 'active', words: until ? `Membership active through ${until}` : 'Membership active' }
    }
    case 'expired':
      return { state: 'ended', words: 'Membership ended' }
    case 'none':
      return { state: 'none', words: 'No membership yet' }
    default:
      return null
  }
}

/** The person's next event, as the sheet's card shows it. */
export interface NextEvent {
  readonly tournamentId: string
  readonly name: string
  /** Its date with its weekday: "Sat, Jan 16". */
  readonly when: string
  /** Its town, or the place as written when no town can be read from it; null with no place on record. */
  readonly town: string | null
}

/** Louisiana's state, as a place's last part writes it: "LA", "La." or "Louisiana", with or without a ZIP code. */
const STATE = /^(?:la\.?|louisiana)(?:\s+\d{5}(?:-\d{4})?)?$/i

/**
 * The town of an event's place as it is written: the part before the state
 * in "Kenner, LA" or "1 Main Street, Kenner, LA 70062", the place itself
 * when it is one short part ("Kenner"), and otherwise the place as written,
 * which the card cuts to one line.
 */
export function townOf(location: string | null | undefined): string | null {
  const place = location?.trim()
  if (!place) return null
  const parts = place.split(',').map((part) => part.trim()).filter(Boolean)
  const state = parts.findIndex((part, i) => i > 0 && STATE.test(part))
  if (state > 0) return parts[state - 1]
  return place
}

/** A Louisiana calendar day as "YYYY-MM-DD", for comparing with an event's date. */
function dayKey(value: Date | string): string | null {
  const parts = zonedParts(value)
  if (!parts) return null
  return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`
}

/**
 * The person's next event: of their entries and their children's, those
 * still on (not withdrawn, not waiting on the waitlist, paid or awaiting
 * payment) for an event on a day that has not passed in Louisiana, the
 * soonest; null when there is none, and the sheet then draws no card.
 */
export function nextEvent(registrations: readonly ApiRegistration[] | null | undefined, now: Date = new Date()): NextEvent | null {
  const today = dayKey(now)
  if (!today || !registrations) return null
  let best: { reg: ApiRegistration; day: string } | null = null
  for (const reg of registrations) {
    if (reg.withdrawn_at || reg.waitlisted_at || isCancelled(reg.cancelled_at)) continue
    if (reg.payment_status !== 'paid' && reg.payment_status !== 'pending') continue
    const day = reg.tournament_date ? dayKey(reg.tournament_date) : null
    if (!day || day < today) continue
    if (!best || day < best.day) best = { reg, day }
  }
  if (!best) return null
  const { reg } = best
  return {
    tournamentId: reg.tournament_id,
    name: reg.tournament_name?.trim() || 'Your tournament',
    when: formatDate(reg.tournament_date),
    town: townOf(reg.tournament_location),
  }
}
