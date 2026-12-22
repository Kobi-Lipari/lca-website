// src/areas/admin/queueWords.ts
//
// How long a Needs attention row has waited, in words, and when the words turn amber (from 7 days, WS08). A time
// the database stores is UTC with no zone, so it is read as the instant it is.

/** Days of waiting from which the words are amber. */
export const AMBER_DAYS = 7

const DAY_MS = 86_400_000

/** Whole days since a stored time; 0 for a time in the future or one that cannot be read. */
export function waitingDays(since: string, nowMs: number = Date.now()): number {
  const started = Date.parse(`${since.replace(' ', 'T')}Z`)
  if (!Number.isFinite(started)) return 0
  return Math.max(0, Math.floor((nowMs - started) / DAY_MS))
}

/** "Today", "1 day" or "12 days". */
export function waitingWords(since: string, nowMs: number = Date.now()): string {
  const days = waitingDays(since, nowMs)
  return days === 0 ? 'Today' : days === 1 ? '1 day' : `${days} days`
}

/** Whether the words are amber. */
export function waitingIsAmber(since: string, nowMs: number = Date.now()): boolean {
  return waitingDays(since, nowMs) >= AMBER_DAYS
}

/** Days of waiting from which the admin frame marks a row as waiting; the same line as the queue's "Waiting 2+ days". */
export const WAITING_DAYS = 2

/** The three ages the admin frame marks: under 2 days, 2 to 6 days, and 7 days or more. */
export type WaitingStep = 'new' | 'waiting' | 'late'

export function waitingStep(since: string, nowMs: number = Date.now()): WaitingStep {
  const days = waitingDays(since, nowMs)
  return days >= AMBER_DAYS ? 'late' : days >= WAITING_DAYS ? 'waiting' : 'new'
}
