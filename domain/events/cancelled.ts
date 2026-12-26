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

/**
 * How a list's read asks for the cancel time. The bare, double-quoted name is the column where migration 0113 has run,
 * and D1 reads it as plain text where it has not, which isCancelled refuses, so the lists answer in both.
 */
export const CANCEL_TIME_COLUMN = '"cancelled_at" AS cancelled_at'

/**
 * A row as a list answers it: an event that is on carries no cancel time at all, so its answer is as it was before the
 * column; a cancelled one carries its time, and takes no entries whatever its registration switch says.
 */
export function listedRow<Row extends object>(row: Row): Row {
  const out = { ...row } as Record<string, unknown>
  if (!isCancelled(out.cancelled_at)) delete out.cancelled_at
  else if ('registration_status' in out) out.registration_status = 'closed'
  return out as Row
}

/** What a list calls a cancelled event. */
export const CANCELLED_WORD = 'Cancelled'

/** What a cancelled event answers to anything that would ask for money or make a new place in it. */
export const CANCELLED_REFUSALS = {
  pay: 'This event has been cancelled, so there is nothing to pay.',
  enter: 'This event has been cancelled, so it takes no entries. Nothing was charged.',
  change: 'This event has been cancelled, so its entries cannot be changed this way.',
  manage: 'This event is cancelled. Restore it first.',
} as const

/** What a cancelled event's public page says at its top. */
export const CANCELLED_NOTICE = 'This event has been cancelled. It will not be played.'
