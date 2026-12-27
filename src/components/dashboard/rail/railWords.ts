// src/components/dashboard/rail/railWords.ts
//
// The words and dates the rail's panels draw (decision 126): a day with its
// weekday, a time with "Central time", an entry's status and what to do next.
// Pure functions; nothing here reads a switch or draws a thing. Dates are
// stored calendar days or "YYYY-MM-DD HH:MM" text in Central time, so they
// are read as written and never shifted by the viewer's own zone.
import type { ApiRegistration } from '@/areas/registration/api'
import type { RailItemId } from '@/components/dashboard/rail/railAddress'
import { dayOf, isUpcoming, owesPayment } from '@/components/dashboard/rail/todoRules'
import { CANCELLED_WORD, isCancelled } from '@domain/events/cancelled'

const DAY = /^(\d{4})-(\d{2})-(\d{2})/

function utcDate(day: string): Date | null {
  const m = DAY.exec(day)
  if (!m) return null
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  return Number.isNaN(date.getTime()) ? null : date
}

/** "Sat, Dec 12, 2026" for a stored day; the text as given when it cannot be read. */
export function dayWords(day: string, opts: { year?: boolean } = {}): string {
  const date = utcDate(day)
  if (!date) return day
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', ...(opts.year === false ? {} : { year: 'numeric' }), timeZone: 'UTC' })
}

/** "Saturday, December 12, 2026" for a stored day, for a sentence; the stored text if it cannot be read. */
export function longDayWords(day: string): string {
  const date = utcDate(day)
  if (!date) return day
  return date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
}

/** "Sat, Dec 12 to Sun, Dec 13, 2026" for a two day event, the one day for one. */
export function rangeWords(first: string, last: string | null): string {
  if (!last || last <= first) return dayWords(first)
  const a = utcDate(first)
  const b = utcDate(last)
  if (!a || !b) return dayWords(first)
  const sameYear = a.getUTCFullYear() === b.getUTCFullYear()
  return `${dayWords(first, { year: !sameYear })} to ${dayWords(last)}`
}

/** The pieces of a calendar block: "SAT", "12", "DEC". */
export function dateBlock(day: string): { weekday: string; date: string; month: string } | null {
  const date = utcDate(day)
  if (!date) return null
  const part = (opts: Intl.DateTimeFormatOptions) => date.toLocaleDateString('en-US', { ...opts, timeZone: 'UTC' })
  return { weekday: part({ weekday: 'short' }).toUpperCase(), date: part({ day: 'numeric' }), month: part({ month: 'short' }).toUpperCase() }
}

/** "9:30 a.m." for "09:30", "9:30", "9:30 AM" or "9:30 pm"; null when there is no time to read. */
export function timeWords(text: string | null | undefined): string | null {
  const m = text ? /(\d{1,2}):(\d{2})\s*([ap])?\.?m?\.?/i.exec(text) : null
  if (!m) return null
  let hour = Number(m[1])
  const minute = m[2]
  const marker = m[3]?.toLowerCase()
  if (hour > 23 || Number(minute) > 59) return null
  let pm: boolean
  if (marker) {
    if (hour < 1 || hour > 12) return null
    pm = marker === 'p'
    hour = hour % 12
  } else {
    pm = hour >= 12
    hour = hour % 12
  }
  return `${hour === 0 ? 12 : hour}:${minute} ${pm ? 'p.m.' : 'a.m.'}`
}

/** A stored "2026-12-12 09:30" split into its day and its time words (null when the time is blank). */
export function whenParts(value: string | null | undefined): { day: string; time: string | null } | null {
  const day = dayOf(value)
  if (!day || !value) return null
  return { day, time: timeWords(value.slice(10)) }
}

/** "Sat, Dec 12, 2026, 9:30 a.m. Central time", or the day alone when there is no time. */
export function whenWords(value: string | null | undefined): string | null {
  const w = whenParts(value)
  if (!w) return null
  return w.time ? `${dayWords(w.day)} at ${w.time} Central time` : dayWords(w.day)
}

/** An amount in dollars: "$25", "$12.50". */
export function dollars(amount: number): string {
  return Number.isInteger(amount) ? `$${amount}` : `$${amount.toFixed(2)}`
}

export const eventNameOf = (reg: Pick<ApiRegistration, 'tournament_name' | 'tournament_id'>) => reg.tournament_name?.trim() || 'Tournament'

export type EntryStatus = 'paid' | 'pending' | 'waitlisted' | 'refunded' | 'cancelled'

/** An entry's status, for a chip: the words are the whole signal, so the color never carries it alone. */
export function entryStatus(reg: Pick<ApiRegistration, 'payment_status' | 'waitlisted_at' | 'cancelled_at'>): EntryStatus {
  if (isCancelled(reg.cancelled_at)) return 'cancelled'
  if (reg.waitlisted_at) return 'waitlisted'
  if (reg.payment_status === 'refunded') return 'refunded'
  return reg.payment_status === 'paid' ? 'paid' : 'pending'
}

export const STATUS_WORDS: Record<EntryStatus, string> = {
  paid: 'Paid',
  pending: 'Payment pending',
  waitlisted: 'Waitlisted',
  refunded: 'Refunded',
  cancelled: CANCELLED_WORD,
}

/** Where an entry's event is: its page, which is also where its entry is paid for now. */
export const eventHref = (reg: Pick<ApiRegistration, 'tournament_id'>) => `/tournaments/${encodeURIComponent(reg.tournament_id)}`

/** The detail line under a Pay now row: the fee, the day, the place and when entry closes. */
export function payDetail(reg: ApiRegistration): string {
  const parts: string[] = []
  if (typeof reg.payment_amount === 'number' && reg.payment_amount > 0) parts.push(`${dollars(reg.payment_amount)} entry fee`)
  const first = dayOf(reg.tournament_date)
  if (first) parts.push(rangeWords(first, dayOf(reg.tournament_end_date)))
  if (reg.tournament_location) parts.push(reg.tournament_location)
  let line = parts.join(' · ')
  const closes = whenWords(reg.registration_closes_at)
  if (closes) line += `${line ? '. ' : ''}Registration closes ${closes}.`
  return line
}

/** The one line on what to do next for the next event. */
export function nextStep(reg: ApiRegistration, now: Date): string {
  const name = reg.is_child_entry && reg.player_name?.trim() ? reg.player_name.trim() : null
  if (owesPayment(reg, now)) return name ? `Pay for ${name}’s entry to keep the spot.` : 'Pay for your entry to keep your spot.'
  if (reg.payment_status === 'pending') return name ? `${name}’s entry is saved.` : 'Your entry is saved.'
  return name ? `${name} is set. Bring a chess set and a clock if you have them.` : 'You are set. Bring a chess set and a clock if you have them.'
}

/** The entries to list under Upcoming, soonest first, and under Past, most recent first. Withdrawn entries are left out. */
export function splitRegistrations(registrations: ReadonlyArray<ApiRegistration>, now: Date): { upcoming: ApiRegistration[]; past: ApiRegistration[] } {
  const live = registrations.filter((reg) => !reg.withdrawn_at)
  const first = (reg: ApiRegistration) => dayOf(reg.tournament_date) ?? ''
  const upcoming = live.filter((reg) => reg.payment_status !== 'refunded' && isUpcoming(reg, now)).sort((a, b) => first(a).localeCompare(first(b)) || a.registered_at.localeCompare(b.registered_at))
  const past = live.filter((reg) => !upcoming.includes(reg)).sort((a, b) => first(b).localeCompare(first(a)) || b.registered_at.localeCompare(a.registered_at))
  return { upcoming, past }
}

/** What each rail item's count means when read aloud: "Registrations, 2 with payment pending". */
const COUNT_WORDS: Partial<Record<RailItemId, (n: number) => string>> = {
  home: (n) => `${n.toLocaleString('en-US')} to do`,
  registrations: (n) => `${n.toLocaleString('en-US')} with payment pending`,
  membership: () => 'needs renewing',
}

/** The spoken name of a rail item: its label and, when a count waits, what that count means. */
export function itemLabel(label: string, id: RailItemId, count: number | null): string {
  if (count === null) return label
  return `${label}, ${(COUNT_WORDS[id] ?? ((n: number) => `${n.toLocaleString('en-US')} waiting`))(count)}`
}
