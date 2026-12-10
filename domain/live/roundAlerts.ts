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
}

/** Lowercase and trim an address, as the mail tables do, so two spellings are one address. */
export function addressKey(address: string): string {
  return address.trim().toLowerCase()
}

/** "round:{tournament}:{n}:{member}", the dedupe key of one person's email for one round. */
export function roundAlertKey(tournamentId: string, round: number, memberId: string): string {
  return `round:${tournamentId}:${round}:${memberId}`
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
      lines: lines.map(({ name, text, reason, memberId }) => ({ name, text, reason, memberId })),
      memberIds,
      keyMemberId: memberIds[0],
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

/**
 * Quiet hours: nothing is sent from 9 PM to 7 AM Central, so a family is not woken for pairings. The one exception is
 * a round that starts within an hour, or has started (startsAtMs given and no later than an hour from now), which is
 * news whatever the hour. An email held by quiet hours stays queued and goes at the first run after 7 AM.
 */
export function inQuietHours(nowMs: number, startsAtMs: number | null = null): boolean {
  const hour = centralHour(nowMs)
  const quiet = hour >= QUIET_HOURS_START || hour < QUIET_HOURS_END
  if (!quiet) return false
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
