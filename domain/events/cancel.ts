// domain/events/cancel.ts
//
// Cancelling an event (the cancelEvent switch), the rules and words the
// server (functions/api/admin/tournaments/[id]/cancel.ts) and the manage
// page share. No calls and no React; it imports only ./cancelled.ts.
//
// Cancelling deletes nothing. It writes the time on the event's row
// (tournaments.cancelled_at, migration 0113) and closes registration; every
// entry, payment, pairing and result stays as it was. The entrants are
// emailed once, and the page lists the entries whose fee was paid, so the
// people who make refunds know whom to refund. No money moves: a refund is
// made by hand, as before (docs/refunds.md).

/** The most characters of the note a director may add to the email. */
export const CANCEL_NOTE_MAX = 1000

// Whether an event is cancelled, and what its public page says, are in ./cancelled.ts: the public event page reads
// those two alone, so they are a file of their own and the rest of this one stays with the manage page.
import { isCancelled } from './cancelled'
export { CANCELLED_NOTICE, isCancelled } from './cancelled'

export const CANCEL_WORDS = {
  wrongName: 'Type the event\'s name exactly as it is written to cancel it.',
  already: 'This event is already cancelled.',
  finished: 'This event is finished, so it cannot be cancelled.',
  noteTooLong: `Keep the note to ${CANCEL_NOTE_MAX} characters or fewer.`,
  noteNotText: 'The note must be text.',
  sendGoingOut: 'An email to this event\'s entrants is still going out. Wait a few minutes, then cancel the event.',
  notCancelled: 'This event is not cancelled.',
  /** A save that would take entries for a cancelled event. */
  registrationHeld: 'This event is cancelled, so registration stays closed. Restore the event first.',
  off: 'Not on this site yet: it needs a site update first.',
} as const

/** What the cancel step is asked with. */
export interface CancelAsk {
  /** The event's name as the director typed it. */
  confirmName: unknown
  /** The note for the email, if any. */
  note?: unknown
}

/** The event as the cancel step reads it. */
export interface CancelEvent {
  name: string
  status: string
  cancelled_at?: unknown
}

/** Why the event cannot be cancelled as asked, in the page's words, or null when it can. Nothing is written for a refusal. */
export function cancelRefusal(event: CancelEvent, ask: CancelAsk): { words: string; status: 400 | 409 } | null {
  if (isCancelled(event.cancelled_at)) return { words: CANCEL_WORDS.already, status: 409 }
  if (event.status === 'completed') return { words: CANCEL_WORDS.finished, status: 409 }
  if (typeof ask.confirmName !== 'string' || ask.confirmName.trim() !== event.name.trim()) return { words: CANCEL_WORDS.wrongName, status: 400 }
  if (ask.note !== undefined && ask.note !== null && typeof ask.note !== 'string') return { words: CANCEL_WORDS.noteNotText, status: 400 }
  if (typeof ask.note === 'string' && ask.note.trim().length > CANCEL_NOTE_MAX) return { words: CANCEL_WORDS.noteTooLong, status: 400 }
  return null
}

/** The note as it is sent: trimmed, or empty when none was given. */
export function cancelNote(note: unknown): string {
  return typeof note === 'string' ? note.trim() : ''
}

/**
 * The email every entrant gets, as a subject and plain words. It says the event is off and that nothing is asked of
 * the reader. It promises no refund and names no amount: refunds are the organizers' to make and to explain.
 */
export function cancelEmail(event: { name: string; dateWords: string }, note: string): { subject: string; body: string } {
  const lines = [
    `${event.name}${event.dateWords ? `, ${event.dateWords},` : ''} has been cancelled. It will not be played.`,
    ...(note ? [note] : []),
    'You do not need to do anything. If you paid an entry fee, the organizers will be in touch about it.',
    'We are sorry for the change of plans.',
  ]
  return { subject: `Cancelled: ${event.name}`, body: lines.join('\n\n') }
}

/** One paid entry as the server reads it for the refund list. */
export interface PaidEntryRow {
  registration_id: string
  full_name: string
  section: string
  withdrawn_at: string | null
  /** The completed payment's amount in dollars, or null when the entry was marked paid with no payment recorded. */
  amount: number | null
  /** 1 when the payment went through the card checkout, 0 for cash or check at the door. */
  by_card: number | null
}

/** One line of the refund list. */
export interface RefundLine {
  registrationId: string
  name: string
  section: string
  /** Dollars paid, or null when no payment was recorded for the entry. */
  amount: number | null
  /** How it was paid: by card through the site, or cash or check at the door. */
  method: 'card' | 'door'
  /** The player had already withdrawn. */
  withdrawn: boolean
}

export interface RefundList {
  lines: RefundLine[]
  /** Dollars paid by card and at the door, over the lines whose amount is known. */
  totals: { card: number; door: number }
}

const cents = (amount: number) => Math.round(amount * 100)

/**
 * The entries to refund: every entry marked paid whose fee was above nothing, or whose amount is not known, by name.
 * A free entry is left out, since there is nothing to give back.
 */
export function refundList(rows: readonly PaidEntryRow[]): RefundList {
  const lines: RefundLine[] = rows
    .filter((row) => row.amount === null || row.amount > 0)
    .map((row) => ({
      registrationId: row.registration_id,
      name: row.full_name,
      section: row.section,
      amount: row.amount,
      method: row.by_card ? 'card' as const : 'door' as const,
      withdrawn: row.withdrawn_at !== null,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) || a.registrationId.localeCompare(b.registrationId))
  const sum = (method: 'card' | 'door') => lines.filter((l) => l.method === method).reduce((n, l) => n + cents(l.amount ?? 0), 0) / 100
  return { lines, totals: { card: sum('card'), door: sum('door') } }
}

/** What the server answers about an event's cancellation. */
export interface CancelState {
  /** When it was cancelled, as stored, or null. */
  cancelledAt: string | null
  refunds: RefundList
  /** How many entrants have an address the email can go to. */
  emailCount: number
  /** The players with no address (walk-ins), to be told in person. */
  noEmail: string[]
}

/** The answer of the cancel step itself: the state, and what came of the email. */
export interface CancelAnswer extends CancelState {
  /** The email's counts, or null when nobody had an address or the send could not be started. */
  email: { total: number; sent: number; failed: number; left: number; words: string } | null
  /** Why the email was not started, when it was not; the event is cancelled all the same. */
  emailProblem: string | null
}

/** An amount as the list shows it: a whole number of dollars plainly, anything else with its cents. */
export function moneyWords(amount: number): string {
  return Number.isInteger(amount) ? `$${amount}` : `$${amount.toFixed(2)}`
}
