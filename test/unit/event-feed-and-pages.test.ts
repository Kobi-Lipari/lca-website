// test/unit/event-feed-and-pages.test.ts
// The calendar feed (domain/feeds/eventsIcs.ts), the structured data
// (domain/events/jsonLd.ts) and the partner page's rules (domain/events/partnerPage.ts).
// Every name, address and organizer here is made up.
import { describe, expect, it } from 'vitest'
import { eventsCalendar, foldLine, icsText, type FeedEvent } from '../../domain/feeds/eventsIcs'
import { eventJsonLd, jsonLdScript } from '../../domain/events/jsonLd'
import {
  DATE_TO_CONFIRM, NOT_LISTED, dateIsConfirmed, mainAction, mapTarget, partnerDates, partnerFacts, sourceLine, staleNotice, type PartnerListing,
} from '../../domain/events/partnerPage'

const event = (over: Partial<FeedEvent> = {}): FeedEvent => ({
  id: 'fall-open', source: 'lca', name: 'Fall Open', start_date: '2026-10-24', end_date: '2026-10-25', venue: 'Example Hall', city: 'Kenner', state: 'LA',
  organizer: 'Example Chess Club', url: 'https://example.org/tournaments/fall-open', ...over,
})
const listing = (over: Partial<PartnerListing> = {}): PartnerListing => ({
  name: 'Gulfport Open', start_date: '2026-12-05', end_date: null, organizer: 'Example Partner Club', city: 'Gulfport', state: 'MS', venue: 'Example Hall',
  rating_system: 'US Chess', eligibility: 'Open to all', contact: 'partner@example.org', link: 'partner.example.org/entry', synced_at: '2026-12-08 06:00:00', ...over,
})

describe('the calendar feed', () => {
  const now = Date.UTC(2026, 11, 9, 15, 30, 0)
  const text = eventsCalendar([event(), event({ id: 'p-1', source: 'partner', name: 'Gulfport Open; the "big" one, 2027', start_date: '2026-12-05', end_date: null })], { name: 'LCA tournaments', nowMs: now })

  it('is a calendar of all-day events, every line ending in CRLF', () => {
    expect(text.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true)
    expect(text.endsWith('END:VCALENDAR\r\n')).toBe(true)
    expect(text.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/)
    expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(2)
  })

  it('ends an all-day event the day after its last day, and a one-day event the day after its day', () => {
    expect(text).toContain('DTSTART;VALUE=DATE:20261024\r\nDTEND;VALUE=DATE:20261026')
    expect(text).toContain('DTSTART;VALUE=DATE:20261205\r\nDTEND;VALUE=DATE:20261206')
    expect(text).toContain('DTSTAMP:20261209T153000Z')
  })

  it('gives each event one stable id, so a subscriber\'s calendar updates it', () => {
    expect(text).toContain('UID:lca-fall-open@louisianachess.org')
    expect(text).toContain('UID:partner-p-1@louisianachess.org')
  })

  it('escapes what a name may hold and says where an event is', () => {
    expect(text).toContain('SUMMARY:Gulfport Open\\; the "big" one\\, 2027')
    expect(text).toContain('LOCATION:Example Hall\\, Kenner\\, LA')
    expect(icsText('a\\b;c,d\ne')).toBe('a\\\\b\\;c\\,d\\ne')
  })

  it('leaves out an event with no real first day, and ignores an end day before it', () => {
    const odd = eventsCalendar([event({ start_date: 'TBA' }), event({ id: 'b', start_date: '2026-11-07', end_date: '2026-11-01' })], { name: 'x', nowMs: now })
    expect(odd.match(/BEGIN:VEVENT/g)).toHaveLength(1)
    expect(odd).toContain('DTSTART;VALUE=DATE:20261107\r\nDTEND;VALUE=DATE:20261108')
  })

  it('folds a long line at 75 octets, never inside a character', () => {
    const long = `SUMMARY:${'é'.repeat(60)}`
    const folded = foldLine(long)
    for (const line of folded.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
    expect(folded.replace(/\r\n /g, '')).toBe(long)
    expect(foldLine('SUMMARY:short')).toBe('SUMMARY:short')
  })
})

describe('structured data', () => {
  const base = { name: 'Fall Open', start: '2026-10-24', end: '2026-10-25', venue: 'Example Hall', city: 'Kenner', state: 'LA', organizer: 'Example Chess Club', url: 'https://example.org/tournaments/fall-open' }

  it('writes an Event with its place and organizer, and offers for an LCA event alone', () => {
    const lca = eventJsonLd({ ...base, offer: { price: 30, availability: 'open', url: base.url } })!
    expect(lca).toMatchObject({
      '@type': 'Event', startDate: '2026-10-24', endDate: '2026-10-25', eventStatus: 'https://schema.org/EventScheduled',
      location: { name: 'Example Hall', address: { addressLocality: 'Kenner', addressRegion: 'LA' } },
      organizer: { name: 'Example Chess Club' }, offers: { price: 30, priceCurrency: 'USD', availability: 'https://schema.org/InStock' },
    })
    expect(eventJsonLd(base)).not.toHaveProperty('offers')
    expect(eventJsonLd({ ...base, cancelled: true })).toMatchObject({ eventStatus: 'https://schema.org/EventCancelled' })
  })

  it('says nothing the listing does not: no markup for an unreal date, no place for none, no end before the start', () => {
    expect(eventJsonLd({ ...base, start: 'TBA' })).toBeNull()
    expect(eventJsonLd({ ...base, start: '2026-10' })).toBeNull()
    expect(eventJsonLd({ ...base, name: ' ' })).toBeNull()
    expect(eventJsonLd({ ...base, end: '2026-10-01' })).not.toHaveProperty('endDate')
    const bare = eventJsonLd({ ...base, venue: null, city: null, state: null, organizer: null })!
    expect(bare).not.toHaveProperty('location')
    expect(bare).not.toHaveProperty('organizer')
  })

  it('cannot be closed early by a value, nor carry a line separator', () => {
    const script = jsonLdScript(eventJsonLd({ ...base, name: '</script><script>alert(1)</script> ' })!)
    expect(script.startsWith('<script type="application/ld+json">')).toBe(true)
    expect(script.endsWith('</script>')).toBe(true)
    expect(script.slice(35, -9)).not.toContain('<')
    expect(script).not.toContain(' ')
    expect(JSON.parse(script.slice(35, -9)).name).toBe('</script><script>alert(1)</script> ')
  })
})

describe('the partner page', () => {
  it('reads a TBA, month-only, unparseable or impossible date as "Date to be confirmed by the organizer"', () => {
    for (const start of ['TBA', '2027-01', 'someday', '2026-02-30', '']) {
      expect(dateIsConfirmed({ start_date: start, end_date: null }), start).toBe(false)
      expect(partnerDates({ start_date: start, end_date: null }), start).toBe(DATE_TO_CONFIRM)
    }
    expect(partnerDates({ start_date: '2026-12-05', end_date: '2026-12-01' })).toBe(DATE_TO_CONFIRM)
    expect(partnerDates({ start_date: '2026-12-05', end_date: null })).toBe('Sat, Dec 5, 2026')
    expect(partnerDates({ start_date: '2026-12-05', end_date: '2026-12-06' })).toBe('Sat, Dec 5, 2026 to Sun, Dec 6, 2026')
  })

  it('never hides a row of facts: a blank one reads "Not in the listing yet"', () => {
    const facts = partnerFacts(listing({ venue: null, eligibility: '  ', contact: null, city: null }))
    expect(facts.map((f) => f.term)).toEqual(['Organizer', 'City and state', 'Venue', 'Rating system', 'Eligibility', 'Contact'])
    expect(facts.filter((f) => f.blank).map((f) => [f.term, f.value])).toEqual([
      ['City and state', 'MS'.length ? 'MS' : NOT_LISTED], ['Venue', NOT_LISTED], ['Eligibility', NOT_LISTED], ['Contact', NOT_LISTED],
    ].filter(([t]) => t !== 'City and state'))
    expect(facts[1].value).toBe('MS')
  })

  it('draws the map for the venue and city, the city alone when there is no venue, and nothing with no city', () => {
    expect(mapTarget(listing())).toEqual({ query: 'Example Hall, Gulfport, MS', approximate: false })
    expect(mapTarget(listing({ venue: null }))).toEqual({ query: 'Gulfport, MS', approximate: true })
    expect(mapTarget(listing({ city: null }))).toBeNull()
  })

  it('makes the organizer\'s site the main action when the link opens, and "Contact the organizer" when it does not', () => {
    expect(mainAction(listing())).toEqual({ kind: 'site', url: 'https://partner.example.org/entry' })
    expect(mainAction(listing({ link: 'javascript:alert(1)' }))).toEqual({ kind: 'contact', contact: 'partner@example.org' })
    expect(mainAction(listing({ link: null, contact: null }))).toEqual({ kind: 'contact', contact: null })
  })

  it('says where the listing came from and when it was last updated, and tells a stale sync in words', () => {
    expect(sourceLine('2026-12-08 06:00:00')).toBe('Listed from the Gulf South Tournament Clearinghouse · updated Tue, Dec 8')
    expect(sourceLine(null)).toBe('Listed from the Gulf South Tournament Clearinghouse')
    const now = Date.UTC(2026, 11, 9, 12, 0, 0)
    expect(staleNotice('2026-12-08 06:00:00', now)).toBeNull()
    expect(staleNotice('2026-12-01 06:00:00', now)).toContain('8 days')
    expect(staleNotice(null, now)).toBeNull()
  })
})
