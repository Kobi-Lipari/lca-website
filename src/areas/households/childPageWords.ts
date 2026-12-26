// src/areas/households/childPageWords.ts
//
// The words of a child's page (decision 104), apart from the page so each
// can be tested: a date in full, the child's membership and US Chess
// details in words, the entries split into coming and past by today in
// Central time, the question Withdraw asks, and the page's own words for an
// edit the server refused. No word here says "you" of the child: the parent
// reads the page.
import type { ApiChildPage, ApiChildPageEntry } from '@/areas/households/api'
import { CANCELLED_WORD, isCancelled } from '@domain/events/cancelled'

/** The child's page's Help, behind the mark beside the h1: its term and its words. */
export const FAMILY_PAGE_HELP = [
  'Switching to a child',
  'To open a child\'s page, choose their name under Switch to on your dashboard. To add a child, choose Add a child on your dashboard. Switching to a child shows their tournaments and details. Entries and payments made here are for that child and are paid from your account. To go back, choose Back to my page.',
] as const

/** The words of a page that is not the parent's to see. */
export const NOT_AVAILABLE = 'This page is not available.'

/** "Saturday, May 1, 2027" for a stored calendar date; the text as given when it cannot be read. */
export function longDate(value: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (!m) return value
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
}

/** "Sunday, January 17 to Monday, January 18, 2027" for an event of more than one day; the one day for one. */
export function longDateRange(first: string, last: string | null | undefined): string {
  if (!last || last.slice(0, 10) <= first.slice(0, 10)) return longDate(first)
  const end = longDate(last)
  const start = longDate(first)
  // The first day drops its year when both days are in the same one.
  const year = /, (\d{4})$/
  const sameYear = year.exec(start)?.[1] !== undefined && year.exec(start)?.[1] === year.exec(end)?.[1]
  return `${sameYear ? start.replace(year, '') : start} to ${end}`
}

/** Today's date in Central time, "YYYY-MM-DD". */
export function todayCentral(nowMs: number = Date.now()): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date(nowMs))
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

type Child = ApiChildPage['child']

/** The child's LCA membership in words, for each state the row can hold. */
export function membershipWords(child: Pick<Child, 'membership_status' | 'membership_expiry' | 'membership_type'>): string {
  const until = child.membership_expiry ? longDate(child.membership_expiry) : null
  if (child.membership_status === 'active') {
    if (child.membership_type === 'family') {
      return until ? `Covered by your family membership until ${until}` : 'Covered by your family membership'
    }
    return until ? `Member until ${until}` : 'Member, with no end date'
  }
  if (child.membership_status === 'expired') return until ? `Membership ended ${until}` : 'Membership ended'
  return 'Not a member'
}

/** The child's US Chess details in words: the ID, the rating, and the membership's end when it is known. */
export function usChessWords(child: Pick<Child, 'uscf_id' | 'uscf_rating' | 'uscf_expiration'>, today: string): string[] {
  if (!child.uscf_id) return ['No US Chess ID yet']
  const lines = [`US Chess ID ${child.uscf_id}`]
  lines.push(child.uscf_rating !== null ? `Rating ${child.uscf_rating}` : 'No rating yet')
  if (child.uscf_expiration) {
    const day = child.uscf_expiration.slice(0, 10)
    lines.push(day >= today ? `US Chess membership until ${longDate(day)}` : `US Chess membership ended ${longDate(day)}`)
  }
  return lines
}

/**
 * Whether an entry is for an event still to come: under way, or ending
 * today or later (its last day, or its one day when it has no end date),
 * and neither completed nor cancelled.
 */
export function isComing(entry: ApiChildPageEntry, today: string): boolean {
  if (entry.tournament_status === 'completed' || entry.tournament_status === 'cancelled') return false
  // An event under way is still coming, whatever day it began.
  if (entry.tournament_status === 'active') return true
  // An empty end date, as one admin path stores it, counts as none.
  return (entry.tournament_end_date || entry.tournament_date).slice(0, 10) >= today
}

/** The entries split into coming (soonest first) and past (latest first). */
export function splitEntries(entries: readonly ApiChildPageEntry[], today: string): { coming: ApiChildPageEntry[]; past: ApiChildPageEntry[] } {
  const coming = entries.filter((e) => isComing(e, today)).sort((a, b) => a.tournament_date.localeCompare(b.tournament_date))
  const past = entries.filter((e) => !isComing(e, today)).sort((a, b) => b.tournament_date.localeCompare(a.tournament_date))
  return { coming, past }
}

/** An entry's state in words: never by colour alone. */
export function entryStatusWords(entry: ApiChildPageEntry): string {
  if (isCancelled(entry.cancelled_at)) return CANCELLED_WORD
  if (entry.withdrawn_at) return 'Withdrawn'
  if (entry.waitlisted_at) return 'Waitlisted'
  if (entry.payment_status === 'paid') return 'Paid'
  if (entry.payment_status === 'refunded') return 'Refunded'
  return 'Payment pending'
}

/** Pay now is offered for a pending payment on a coming entry (so never a cancelled or completed event), neither waitlisted nor withdrawn. */
export function canPayNow(entry: ApiChildPageEntry, today: string): boolean {
  return !isCancelled(entry.cancelled_at) && entry.payment_status === 'pending' && !entry.waitlisted_at && !entry.withdrawn_at && isComing(entry, today)
}

/** Withdraw is offered on a coming entry that is not withdrawn. */
export function canWithdraw(entry: ApiChildPageEntry, today: string): boolean {
  return !entry.withdrawn_at && isComing(entry, today)
}

/** The question Withdraw asks first, naming the child and the event. */
export function withdrawQuestion(childName: string, entry: ApiChildPageEntry): string {
  if (entry.waitlisted_at) {
    return `Take ${childName} off the waitlist for ${entry.tournament_name}? Only the tournament director can put ${childName} back on it.`
  }
  // A free entry is stored as paid too, so the words do not say a fee was paid.
  const refunds = entry.payment_status === 'paid' ? ' If an entry fee was paid, refunds are up to the organizers.' : ''
  return `Withdraw ${childName} from ${entry.tournament_name}? Only the tournament director can put ${childName} back in.${refunds}`
}

/** What the page says once a Withdraw went through: off the waitlist, or withdrawn. */
export function withdrawnWords(childName: string, entry: ApiChildPageEntry): string {
  return entry.waitlisted_at
    ? `${childName} is off the waitlist for ${entry.tournament_name}.`
    : `${childName} is withdrawn from ${entry.tournament_name}.`
}

/**
 * The page's words for a Withdraw the server refused: once pairings are out
 * (a 403 that says so), words that name the child; otherwise the server's
 * own words.
 */
export function withdrawRefusedWords(childName: string, err: unknown): string {
  const status = typeof err === 'object' && err !== null && 'status' in err ? (err as { status: unknown }).status : null
  const message = err instanceof Error ? err.message : ''
  if (status === 403 && /pairings/i.test(message)) return `Pairings are out. Ask the tournament director to withdraw ${childName}.`
  return message || 'The withdrawal did not go through.'
}

/** A US Chess ID is 8 digits; an empty box clears it. */
export function usChessIdProblem(value: string): string | null {
  const id = value.trim()
  if (id === '' || /^\d{8}$/.test(id)) return null
  return 'A US Chess ID is 8 digits.'
}

/** The page's own words for an edit the server refused, by its status. */
export function editRefusedWords(status: number | null): string {
  if (status === 409) return 'That US Chess ID is already on another account.'
  if (status === 400) return 'Check the name and the US Chess ID, then save again.'
  return 'The changes could not be saved. Try again.'
}
