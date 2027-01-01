// domain/events/partnerPage.ts
//
// The rules of a partner page, /tournaments/p/:slug (WS04, Event-Partner-Final),
// for every way a hand-kept spreadsheet can be wrong or late. The listing is a
// row the clearinghouse sync copied from a sheet, so any field may be blank,
// a date may be TBA, a month alone or impossible, and a link may be bare or
// broken. The page never hides a row of facts, never invents what the listing
// does not say, and never offers a button it cannot stand behind. Pure code.
import { knownPlace } from './publicName'
import { formatDate } from '../format/date'
import { isDay, safeExternalUrl } from './discovery'
import { isLcaOrganizer } from './lcaListing'

/** What a blank row of facts reads. */
export const NOT_LISTED = 'Not in the listing yet'

/** What a date nobody can pin down reads. */
export const DATE_TO_CONFIRM = 'Date to be confirmed by the organizer'

export interface PartnerListing {
  name: string
  start_date: string
  end_date: string | null
  organizer: string | null
  city: string | null
  state: string | null
  venue: string | null
  rating_system: string | null
  eligibility: string | null
  contact: string | null
  link: string | null
  synced_at: string | null
}

/** True when the first day is a real day and any end day is a real day no earlier than it. */
export function dateIsConfirmed(listing: Pick<PartnerListing, 'start_date' | 'end_date'>): boolean {
  if (!isDay(listing.start_date)) return false
  if (listing.end_date && (!isDay(listing.end_date) || listing.end_date < listing.start_date)) return false
  return true
}

/** The dates in words with weekdays, or DATE_TO_CONFIRM. */
export function partnerDates(listing: Pick<PartnerListing, 'start_date' | 'end_date'>): string {
  if (!dateIsConfirmed(listing)) return DATE_TO_CONFIRM
  const first = formatDate(listing.start_date, { year: true })
  return listing.end_date && listing.end_date !== listing.start_date ? `${first} to ${formatDate(listing.end_date, { year: true })}` : first
}

export interface Fact { term: string; value: string; blank: boolean }

const text = (v: string | null | undefined): string | null => (v ?? '').trim() || null

/** The facts card: the same rows in the same order for every listing, a blank one saying so. */
export function partnerFacts(listing: PartnerListing): Fact[] {
  const place = [text(listing.city), text(listing.state)].filter(Boolean).join(', ')
  const rows: Array<[string, string | null]> = [
    ['Organizer', text(listing.organizer)],
    ['City and state', place || null],
    ['Venue', text(listing.venue)],
    ['Rating system', text(listing.rating_system)],
    ['Eligibility', text(listing.eligibility)],
    ['Contact', text(listing.contact)],
  ]
  return rows.map(([term, value]) => ({ term, value: value ?? NOT_LISTED, blank: value === null }))
}

/**
 * What the map and the drive times are drawn for: the venue with its city, or the city alone ("from the city
 * centre"), or nothing when there is no city, which hides both.
 */
export function mapTarget(listing: Pick<PartnerListing, 'venue' | 'city' | 'state'>): { query: string; approximate: boolean } | null {
  const city = knownPlace(listing.city)
  if (!city) return null
  const state = text(listing.state)
  const where = state ? `${city}, ${state}` : city
  const venue = text(listing.venue)
  // A venue still to be decided ("TBD") has nowhere to give directions to.
  if (venue && !knownPlace(venue)) return null
  return venue ? { query: `${venue}, ${where}`, approximate: false } : { query: where, approximate: true }
}

export type MainAction = { kind: 'site'; url: string } | { kind: 'contact'; contact: string | null }

/**
 * The page's main action: the organizer's site when the link is one a browser can open (a bare address gets
 * https://), else "Contact the organizer", with the contact as the listing gives it.
 */
export function mainAction(listing: Pick<PartnerListing, 'link' | 'contact'>): MainAction {
  const url = safeExternalUrl(listing.link)
  return url ? { kind: 'site', url } : { kind: 'contact', contact: text(listing.contact) }
}

/** "Listed from the Gulf South tournament calendar · updated Tue, Oct 6", or without the day when the sync never recorded one. */
export function sourceLine(syncedAt: string | null, manual = false, organizer: string | null = null): string {
  // LCA's own event never reads as someone else's calendar listing.
  if (manual || isLcaOrganizer(organizer)) return 'Listed by the Louisiana Chess Association'
  const base = 'Listed from the Gulf South tournament calendar'
  const day = syncedAt ? formatDate(syncedAt, { stored: 'utc' }) : ''
  return day && day !== syncedAt ? `${base} · updated ${day}` : base
}

/** A sync older than this many days is told to the reader in words; the page is kept. */
export const SYNC_STALE_DAYS = 3

/** Whole days since the sync, or null when it never recorded one. */
export function syncAgeDays(syncedAt: string | null, nowMs: number): number | null {
  if (!syncedAt) return null
  const ms = Date.parse(`${syncedAt.replace(' ', 'T')}Z`)
  return Number.isNaN(ms) ? null : Math.max(0, Math.floor((nowMs - ms) / 86_400_000))
}

/** The sentence for a stale sync, or null while it is fresh. */
export function staleNotice(syncedAt: string | null, nowMs: number): string | null {
  const age = syncAgeDays(syncedAt, nowMs)
  if (age === null || age < SYNC_STALE_DAYS) return null
  return `The tournament calendar has not updated this listing in ${age} days. Check the organizer's site before you plan around it.`
}
