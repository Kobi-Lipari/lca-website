// domain/live/roundAlerts.ts
//
// The pure rules of the round-ready emails (WS07): how an email's lines are grouped, what its subject says, the key
// that keeps one email per person per round, when a send waits for morning, and how a failed send is tried again.
// No database, no clock and no network: the callers hand in what they read.

import { zonedParts } from '../format/date'

/** A failed send is tried again until it has been tried this many times, then it stays failed. */
export const ROUND_ALERT_MAX_ATTEMPTS = 3

/** The first hour of the day, Central, on which a round email may be sent, and the first on which it may not. */
export const QUIET_HOURS_END = 7
export const QUIET_HOURS_START = 21

/** A round that starts within this many minutes is news at any hour, so quiet hours do not hold its email. */
export const STARTS_SOON_MINUTES = 60

/** The kind a round-ready email's outbox row carries. */
export const ROUND_ALERT_KIND = 'round_ready'

/** The word a line carries when it reaches a person only because they follow the player or the event. */
export type AlertReason = 'player' | 'guardian' | 'follower'

/** One line of a round email: the player it is about (a first name), the words, and why this person gets it. */
export interface AlertLine {
  /** The player's first name, or the event's name for a line a follower of the event gets. */
  name: string
  text: string
  reason: AlertReason
  /** The member who would have switched this line off: the player, a guardian or the follower. */
  memberId: string
  /** The section the line is about (its id, or its name for an entry that has no id yet); null for a line about the event itself. */
  sectionId: string | null
  /** The US Chess id followed, on a line a person gets by following a player; left out on every other line. */
  followKey?: string
}

/** A person's candidate lines, before the grouping: the address they go to. */
export interface CandidateLine extends AlertLine {
  address: string
}

/** One email to plan: an address, its lines in order, and the members whose switches the unsubscribe link turns off. */
export interface PlannedAlert {
  address: string
  lines: AlertLine[]
  /** Every member behind this address's lines, sorted, so the same people always make the same key. */
  memberIds: string[]
  /** The member the dedupe key names: the first of memberIds. */
  keyMemberId: string
  /** Every section the lines are about, sorted: the sections one email covers, so a later publish of another section is its own email. */
  sectionIds: string[]
}

/** Lowercase and trim an address, as the mail tables do, so two spellings are one address. */
export function addressKey(address: string): string {
  return address.trim().toLowerCase()
}

/**
 * "round:{tournament}:{n}:{sections}:{member}", the dedupe key of one person's email for one round and the sections it
 * covers. The sections are in the key so a parent with children in two sections, published one after the other, gets
 * both pairings: the second publish is a different email, not one the first already made. The same publish pressed
 * twice makes the same key and queues nothing new. `sections` empty (an email about the event itself) reads "all".
 */
export function roundAlertKey(tournamentId: string, round: number, sectionIds: readonly string[], memberId: string): string {
  const sections = [...new Set(sectionIds)].sort().join('+') || 'all'
  return `round:${tournamentId}:${round}:${sections}:${memberId}`
}

/** The time a round with a date and no time starts, when the event sets none either: nine in the morning, Central. */
export const DEFAULT_ROUND_START = '09:00'

/**
 * The wall-clock start of a round (Central, "2026-12-12T09:00"), from the date and time the schedule holds. A round
 * with a date and no time starts at the event's own start time (the first time its schedule sets) when it has one, and
 * otherwise at DEFAULT_ROUND_START: never midnight, which would read as already started and exempt the email from
 * quiet hours.
 */
export function roundStartWall(date: string, time: string | null, scheduleStart: string | null): string {
  return `${date}T${(time ?? '').trim() || (scheduleStart ?? '').trim() || DEFAULT_ROUND_START}`
}

/**
 * Groups candidate lines per address: a parent of two entered children gets one email, not two. Lines keep the order
 * they came in, a repeated (name, text) line at one address appears once, and an address with no line gets no email.
 */
export function planAlerts(candidates: readonly CandidateLine[]): PlannedAlert[] {
  const byAddress = new Map<string, CandidateLine[]>()
  for (const c of candidates) {
    const key = addressKey(c.address)
    if (key === '') continue
    const list = byAddress.get(key) ?? []
    if (!list.some((l) => l.name === c.name && l.text === c.text)) list.push(c)
    byAddress.set(key, list)
  }
  const planned: PlannedAlert[] = []
  for (const [address, lines] of byAddress) {
    const memberIds = [...new Set(lines.map((l) => l.memberId))].sort()
    planned.push({
      address,
      lines: lines.map(({ name, text, reason, memberId, sectionId, followKey }) => ({ name, text, reason, memberId, sectionId, ...(followKey ? { followKey } : {}) })),
      memberIds,
      keyMemberId: memberIds[0],
      sectionIds: [...new Set(lines.map((l) => l.sectionId).filter((x): x is string => x !== null))].sort(),
    })
  }
  return planned.sort((a, b) => a.address.localeCompare(b.address))
}

/** "Round 3 pairings: Maya, Leo": the round, then each name once, in order. A line about the event itself names no one. */
export function roundSubject(round: number, names: readonly string[]): string {
  const unique = [...new Set(names.map((n) => n.trim()).filter((n) => n !== ''))]
  return unique.length === 0 ? `Round ${round} pairings` : `Round ${round} pairings: ${unique.join(', ')}`
}

/** The hour of the day, 0 to 23, at an instant in Central time. */
export function centralHour(nowMs: number): number {
  return zonedParts(nowMs)?.hour ?? 0
}

/** Whether the hour of an instant, Central, is one of the quiet ones (9 PM to 7 AM). */
export function isQuietHour(nowMs: number): boolean {
  const hour = centralHour(nowMs)
  return hour >= QUIET_HOURS_START || hour < QUIET_HOURS_END
}

/**
 * Quiet hours: nothing is sent from 9 PM to 7 AM Central, so a family is not woken for pairings. The one exception is
 * a round that starts within an hour, or has started (startsAtMs given and no later than an hour from now), which is
 * news whatever the hour. An email held by quiet hours stays queued and goes at the first run after 7 AM.
 */
export function inQuietHours(nowMs: number, startsAtMs: number | null = null): boolean {
  if (!isQuietHour(nowMs)) return false
  if (startsAtMs !== null && Number.isFinite(startsAtMs) && startsAtMs - nowMs <= STARTS_SOON_MINUTES * 60_000) return false
  return true
}

/** Whether a row that has been tried `attempts` times may be tried again. */
export function mayRetry(attempts: number): boolean {
  return attempts < ROUND_ALERT_MAX_ATTEMPTS
}

/** The words of a member-created event's line, which every one of its emails carries. */
export function organizedByLine(organizer: string): string {
  return `Organized by ${organizer}. Not an LCA event.`
}

/** Outbox rows older than this many days are deleted; by then they were sent, or failed, long ago. */
export const NOTIFICATION_KEEP_DAYS = 60

/** The hour, Central, at whose first run of the day the old outbox rows are cleared. */
export const CLEANUP_HOUR = 3

/** Whether this five-minute run is the day's one for the outbox cleanup: the first of 3 AM Central, so it runs once a day. */
export function cleanupDue(nowMs: number): boolean {
  const parts = zonedParts(nowMs)
  return parts !== null && parts.hour === CLEANUP_HOUR && (parts.minute ?? 0) < 5
}
