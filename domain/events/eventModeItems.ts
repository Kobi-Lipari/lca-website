// domain/events/eventModeItems.ts
// The pure parts of GET /api/me/event-mode that sit around the phase machine
// (domain/events/eventMode.ts), kept out of the handler so each can be tested
// by itself (WS02 step 13): whether every section's last scheduled round has
// its results, which round the hide key and the strip's words name for each
// phase, how often the strip asks again, how the person's events are put in
// order, and an instant written with Louisiana's offset.
//
// `eventPhase` stays the one definition of the phases, in eventMode.ts; this
// file only reads the schedule's rounds to say which round a phase belongs to.
// Nothing here reads the database, a clock or a host time zone.
import { lcaTimeToMs } from '../format/centralTime'
import { zonedParts } from '../format/date'
import type { EventPhase } from './eventMode'

/** The phases the strip asks about every 20 seconds; every other phase waits 5 minutes. */
const FAST_PHASES: ReadonlySet<EventPhase> = new Set(['checkin', 'eventDay', 'roundPosted', 'roundInProgress', 'between'])

/** Seconds before the strip asks again, for the one phase: 20 while play is near, 300 otherwise. */
export function pollSecondsFor(phase: EventPhase): 20 | 300 {
  return FAST_PHASES.has(phase) ? 20 : 300
}

/**
 * Seconds before the strip asks again for a list of events: 20 when any of
 * them is in a phase that needs it, so a person in two events is not made to
 * wait on the quieter one, and 300 otherwise.
 */
export function pollSecondsForAll(phases: readonly EventPhase[]): 20 | 300 {
  return phases.some((phase) => pollSecondsFor(phase) === 20) ? 20 : 300
}

/** A section as the answer reads it: its name and how many entries it still holds (not withdrawn, not waitlisted). */
export interface SectionEntries {
  name: string
  entries: number
}

/** A game as the answer reads it: where it was played and its result as stored. */
export interface GameResult {
  section: string
  round: number
  result: string
}

/**
 * True when every section that still has entries has a result for its last
 * scheduled round (the brief's "a non-null result in every section's last
 * scheduled round", read as a result other than 'pending', since
 * `tournament_games.result` is NOT NULL and starts as 'pending'). A forfeit
 * or a bye is a result. A section with no entries left is left out; a
 * section with entries and no game in its last round is not complete; and an
 * event with no section left, or no scheduled round, is not complete.
 */
export function lastRoundResultsComplete(
  sections: readonly SectionEntries[],
  games: readonly GameResult[],
  lastRound: number | null,
): boolean {
  if (lastRound === null) return false
  const held = sections.filter((s) => s.entries > 0)
  if (held.length === 0) return false
  return held.every((s) => {
    const inRound = games.filter((g) => g.section === s.name && g.round === lastRound)
    return inRound.length > 0 && inRound.every((g) => g.result !== 'pending')
  })
}

/** One round of the primary schedule as the endpoint reads it (a date or time not set is ''). */
export interface PlanRound {
  round: number
  date: string
  time: string
}

export interface RoundPlan {
  /** The round the key names; absent when the phase has none or the event has no rounds written. */
  round?: number
  /** The round the next start belongs to (the one the words name). */
  nextRound?: number
  /** That round's start, an instant with Louisiana's offset; absent when its date or time is not set, or it has passed. */
  nextRoundStart?: string
}

const DAY = /^\d{4}-\d{2}-\d{2}$/
const CLOCK = /^(\d{1,2}):(\d{2})(?::\d{2})?$/

function readDay(value: string): string | null {
  const v = value.trim()
  return DAY.test(v) && zonedParts(v) ? v : null
}

function readClock(value: string): string | null {
  const m = CLOCK.exec(value.trim())
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null
  return `${m[1].padStart(2, '0')}:${m[2]}`
}

/** The calendar day `n` days after `day`. */
function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d + n))
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`
}

/**
 * The event day an instant belongs to: the Louisiana calendar day, except
 * before 6:00 AM, when it is still the day before (the phases change at 6:00
 * AM, not at midnight).
 */
export function eventDayAt(now: number): string | null {
  const p = zonedParts(now)
  if (!p || p.hour === undefined) return null
  const today = `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`
  return p.hour < 6 ? addDays(today, -1) : today
}

/** An instant written the way the answer gives it: Louisiana's wall clock with its offset, "2027-06-12T10:00:00-05:00". */
export function centralInstant(ms: number): string {
  const minute = Math.floor(ms / 60000) * 60000
  const p = zonedParts(minute)
  if (!p || p.hour === undefined || p.minute === undefined) return new Date(ms).toISOString()
  const offsetMinutes = Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - minute) / 60000)
  const sign = offsetMinutes < 0 ? '-' : '+'
  const abs = Math.abs(offsetMinutes)
  const two = (n: number) => String(n).padStart(2, '0')
  const seconds = Math.floor((ms - minute) / 1000)
  return `${p.year}-${two(p.month)}-${two(p.day)}T${two(p.hour)}:${two(p.minute)}:${two(seconds)}${sign}${two(Math.floor(abs / 60))}:${two(abs % 60)}`
}

interface ReadRound {
  round: number
  day: string | null
  startMs: number | null
}

function readRounds(rounds: readonly PlanRound[]): ReadRound[] {
  return rounds
    .map((r) => {
      const day = readDay(r.date)
      const clock = readClock(r.time)
      const startMs = day && clock ? lcaTimeToMs(`${day} ${clock}`) : null
      return { round: r.round, day, startMs: Number.isFinite(startMs) ? startMs : null }
    })
    .sort((a, b) => a.round - b.round)
}

/**
 * True when a round has no date or no time yet, or the event has no round
 * written at all: the director's "round times missing" fix-it. A round time
 * not set shows to players as "time to be announced".
 */
export function roundTimesMissing(rounds: readonly PlanRound[]): boolean {
  if (rounds.length === 0) return true
  return readRounds(rounds).some((r) => r.startMs === null)
}

/**
 * The round a phase belongs to, for the hide key and the words (brief 1.4's
 * "Event mode" API note):
 * - `week` and `dayBefore`: the first round of the next playing day (round 1
 *   before day 1; round 2 on the off days after a weekly event's round 1), so
 *   a strip hidden on the day before day 1 comes back before round 2;
 * - `checkin` and `eventDay`: the first round of the event day `now` belongs
 *   to, which for `eventDay` is not the next round to start; the next start is
 *   named apart, as `nextRound`;
 * - `final` and `after` happen once and name no round.
 * The round phases (WS07) pass their own round and are not planned here.
 * When the schedule has no dated round for the day (rounds still being
 * written), the round is 1, or the first round written; with no round
 * written at all it is absent.
 */
export function planRounds(rounds: readonly PlanRound[], phase: EventPhase, now: number): RoundPlan {
  if (phase === 'final' || phase === 'after') return {}
  if (phase === 'roundPosted' || phase === 'roundInProgress' || phase === 'between') return {}
  const read = readRounds(rounds)
  if (read.length === 0) return {}
  const today = eventDayAt(now)
  const firstOf = (day: string | null) => (day === null ? undefined : read.find((r) => r.day === day)?.round)
  const fallback = read[0].round
  const withStart = (r: ReadRound | undefined): RoundPlan => {
    if (!r) return {}
    return r.startMs !== null && r.startMs > now
      ? { round: r.round, nextRound: r.round, nextRoundStart: centralInstant(r.startMs) }
      : { round: r.round, nextRound: r.round }
  }
  if (phase === 'week' || phase === 'dayBefore') {
    const days = [...new Set(read.flatMap((r) => (r.day !== null && today !== null && r.day > today ? [r.day] : [])))].sort()
    const target = days[0] ?? null
    const first = target === null ? undefined : read.find((r) => r.day === target)
    return first ? withStart(first) : { round: fallback, nextRound: fallback }
  }
  // checkin, eventDay
  const key = firstOf(today) ?? fallback
  const todays = read.filter((r) => r.day === today)
  if (phase === 'checkin') return todays[0] ? withStart(todays[0]) : { round: key, nextRound: key }
  const upcoming = todays.find((r) => r.startMs !== null && r.startMs > now)
  return upcoming
    ? { round: key, nextRound: upcoming.round, nextRoundStart: centralInstant(upcoming.startMs as number) }
    : { round: key }
}

/** What the order reads of an item. */
export interface OrderedItem {
  tournamentId: string
  phase: EventPhase
  nextRoundStart?: string
}

/**
 * The events in the order the strip takes them: the one whose next moment is
 * sooner first. An event's next moment is its next round's start; an event
 * whose phase is on but names no start (round times not set yet) counts as
 * now, since it needs the person today; an event that is over (`final` or
 * `after`) goes last. Ties keep the events' ids in order, so the answer does
 * not change between asks. Returns a new list.
 */
export function soonerFirst<T extends OrderedItem>(items: readonly T[], now: number): T[] {
  const moment = (item: T): number => {
    if (item.nextRoundStart) {
      const ms = lcaTimeToMs(item.nextRoundStart)
      if (Number.isFinite(ms)) return ms
    }
    return item.phase === 'final' || item.phase === 'after' ? Number.POSITIVE_INFINITY : now
  }
  return [...items].sort((a, b) => {
    const ma = moment(a)
    const mb = moment(b)
    if (ma !== mb) return ma < mb ? -1 : 1
    return a.tournamentId < b.tournamentId ? -1 : a.tournamentId > b.tournamentId ? 1 : 0
  })
}
