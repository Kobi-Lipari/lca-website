// functions/utils/events/registrationState.ts
//
// Whether an LCA event takes entries, in the four words the home hero's
// primary action follows: open (Register), full (Join the waitlist), closed
// online (Event details) and announced (Email me when registration opens).
// Each rule is one function of the event's own columns and the time asked, by
// the same stage the event page reads (eventStage), so the hero and the page
// never disagree. A row with a registration_url takes entries on the
// organizer's site, so it is closed online here whatever its switch says.
import { eventStage } from '../../../domain/events/eventPage'
import { hasPassed } from '../../../domain/format/centralTime'

export interface RegistrationFacts {
  /** First day, YYYY-MM-DD. */
  date: string
  end_date: string | null
  status: string
  registration_status: string
  registration_opens_at: string | null
  registration_closes_at: string | null
  registration_url?: string | null
  max_players: number | null
  /** Entries counted, withdrawn and waitlisted left out. */
  registered: number
}

function stageOf(t: RegistrationFacts, nowMs: number) {
  const status = t.status === 'active' || t.status === 'completed' ? t.status : 'upcoming'
  const registrationStatus = t.registration_status === 'open' || t.registration_status === 'closed' ? t.registration_status : 'draft'
  return eventStage({
    date: t.date,
    endDate: t.end_date,
    status,
    registrationStatus,
    registrationOpensAt: t.registration_opens_at,
    registrationClosesAt: t.registration_closes_at,
  }, nowMs)
}

/** Every place is taken: a cap is set and the entries have reached it. */
function atCap(t: RegistrationFacts): boolean {
  return t.max_players !== null && t.max_players > 0 && t.registered >= t.max_players
}

/** Online entry is taken now and a place is left. */
export function isOpen(t: RegistrationFacts, nowMs: number): boolean {
  return !t.registration_url && stageOf(t, nowMs) === 'open' && !atCap(t)
}

/** Online entry is taken now and every place is taken: the waitlist. */
export function isFull(t: RegistrationFacts, nowMs: number): boolean {
  return !t.registration_url && stageOf(t, nowMs) === 'open' && atCap(t)
}

/** The event has not started and online entry is not taken: ended, switched off, or on the organizer's site. */
export function isClosedOnline(t: RegistrationFacts, nowMs: number): boolean {
  if (stageOf(t, nowMs) === 'live' || stageOf(t, nowMs) === 'finished') return false
  return Boolean(t.registration_url) || stageOf(t, nowMs) === 'closed'
}

/** The event is announced and entry has not opened yet. */
export function isAnnounced(t: RegistrationFacts, nowMs: number): boolean {
  return !t.registration_url && stageOf(t, nowMs) === 'before'
}

/**
 * The registration switch as a list should read it at `nowMs`: an event still switched open whose closing time has
 * passed is closed. The daily job turns the stored switch off once a morning, but the entry endpoints refuse an entry
 * from the closing time itself, so a list that read the stored switch offered Register through the night after entry
 * had ended. The closing time is Louisiana wall-clock time, as the director typed it.
 */
export function registrationStatusAt(status: string, closesAt: string | null | undefined, nowMs: number): string {
  return status === 'open' && hasPassed(closesAt, nowMs) ? 'closed' : status
}
