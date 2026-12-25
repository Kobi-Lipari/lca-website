// domain/events/cancelled.ts
//
// Whether an event is cancelled (tournaments.cancelled_at, migration 0113), and what its public page says when it
// is. The two things every reader of a cancelled event needs, the public event page among them; the cancel step's
// own rules are in ./cancel.ts. This file imports nothing.

/**
 * Whether a value read from tournaments.cancelled_at says the event is cancelled: a stored time. Anything else is
 * "not cancelled": NULL, a missing key, and the column's own name as text, which is what a database the migration
 * has not reached answers when the column is asked for by name.
 */
export function isCancelled(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(value)
}

/** What a cancelled event's public page says at its top. */
export const CANCELLED_NOTICE = 'This event has been cancelled. It will not be played.'
