// domain/events/jsonLd.ts
//
// Event structured data (WS04) for the two detail page types, an LCA event's
// and a partner listing's, so search engines can show them as events. Pure
// code: the page function hands in what it read and gets an object back, or
// null. It is written for listed events only; the caller never asks for a
// member-created event or a hidden draft, whose pages carry no structured
// data (D26), and it gives nothing for a date that is not a real day, so the
// markup never says what the listing does not.
import { isDay } from './discovery'

export interface EventLdInput {
  name: string
  /** First day, YYYY-MM-DD; anything else gives no markup. */
  start: string
  end: string | null
  venue: string | null
  city: string | null
  state: string | null
  organizer: string | null
  /** The page's own address, absolute. */
  url: string
  /** An LCA event's entry: its price now, and whether people can enter. Absent for a partner listing. */
  offer?: { price: number; availability: 'open' | 'full' | 'closed' | 'announced'; url: string } | null
  /** True for an event that is called off. */
  cancelled?: boolean
}

const AVAILABILITY = {
  open: 'https://schema.org/InStock',
  full: 'https://schema.org/SoldOut',
  closed: 'https://schema.org/SoldOut',
  announced: 'https://schema.org/PreOrder',
} as const

/** The Event object, or null when the day is not a real one or the name is empty. */
export function eventJsonLd(input: EventLdInput): Record<string, unknown> | null {
  if (!isDay(input.start) || !input.name.trim()) return null
  const end = input.end && isDay(input.end) && input.end >= input.start ? input.end : null
  const place: Record<string, unknown> = { '@type': 'Place' }
  if (input.venue) place.name = input.venue
  const address: Record<string, unknown> = { '@type': 'PostalAddress', addressCountry: 'US' }
  if (input.city) address.addressLocality = input.city
  if (input.state) address.addressRegion = input.state
  if (input.city || input.state) place.address = address
  const ld: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: input.name,
    startDate: input.start,
    ...(end ? { endDate: end } : {}),
    eventStatus: input.cancelled ? 'https://schema.org/EventCancelled' : 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    url: input.url,
  }
  if (place.name || place.address) ld.location = place
  if (input.organizer) ld.organizer = { '@type': 'Organization', name: input.organizer }
  if (input.offer) {
    ld.offers = { '@type': 'Offer', price: input.offer.price, priceCurrency: 'USD', availability: AVAILABILITY[input.offer.availability], url: input.offer.url }
  }
  return ld
}

/**
 * The object as the text inside a <script type="application/ld+json"> element.
 * "<" is written as < so no value can close the element or open another
 * one, and the line separators JSON allows but a script may not are escaped.
 */
export function jsonLdScript(ld: Record<string, unknown>): string {
  const json = JSON.stringify(ld).replace(/</g, '\\u003c').split(String.fromCharCode(0x2028)).join('\\u2028').split(String.fromCharCode(0x2029)).join('\\u2029')
  return `<script type="application/ld+json">${json}</script>`
}
