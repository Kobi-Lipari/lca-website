// test/unit/mail-tournament-look.test.ts
//
// WS16 part 3, change C: the site and the worker learn the tournament
// announcement's look. Pinned here: the strict check of an event's facts
// (isEventFacts in domain/mail/eventFacts.ts) that lookOf and the layout
// share; lookOf's tagged answer, the navy look as before and the tournament
// look with its preview line, club and facts, and anything else with a look
// as unknown, a broken event among it; listMessage drawing the tournament
// look as renderTournament does, from LCA Tournaments, with replies where
// the newsletter's go; and the plain words the send path and the test send
// refuse in. No request leaves this file. Every word here is made up.
import { describe, expect, it } from 'vitest'
import { DEFAULT_REPLY_TO, LIST_SENDERS } from '../../domain/mail/addresses'
import {
  EVENT_UNUSABLE_WORDS,
  FACTS_VERSION,
  TEST_CLUB_GONE_WORDS,
  TEST_NO_EVENT_WORDS,
  isEventFacts,
  listingFacts,
  tournamentFacts,
  type EventFacts,
} from '../../domain/mail/eventFacts'
import { TOURNAMENT_FROM_PAGE_WORDS } from '../../domain/mail/letterKinds'
import { NEWSLETTER_LIST_ID, TOURNAMENTS_LIST_ID } from '../../domain/mail/lists'
import { renderTournament } from '../../domain/mail/tournamentLayout'
import {
  EVENT_OVER_WORDS,
  TOURNAMENTS_OFF_WORDS,
  TOURNAMENT_LIST_LOOK_WORDS,
  TOURNAMENT_LOOK_ELSEWHERE_WORDS,
  listMessage,
  lookOf,
  type CampaignEnv,
} from '../../functions/utils/admin/campaigns'
import { listMailParts } from '../../functions/utils/mail/footer'

const SITE = 'https://www.example.org'
const ENV = { SITE_URL: SITE, MAIL_LINK_SECRET: 'sample-link-key-for-a-unit-test-only' } as CampaignEnv
const CONTACT = 'c3d4e5f6'.repeat(4)

const FACTS: EventFacts = tournamentFacts({
  id: 'tour-sample',
  name: 'Sample Winter Open',
  location: 'Sample City',
  venue: 'Sample Community Hall',
  date: '2027-01-09',
  end_date: '2027-01-10',
  organizer: 'Example Chess Club',
  registration_url: null,
  club_id: 'club-example',
  club_name: 'Example Chess Club',
})
const LISTING: EventFacts = listingFacts(
  { id: 'listing-sample', name: 'Sample Spring Open', start_date: '2027-03-06', end_date: null, organizer: 'Sample Organizer', city: 'Anytown', state: 'LA', venue: null, link: 'https://organizer.example/sample' },
  { id: 'club-example', name: 'Example Chess Club' },
)

const filter = (extra: Record<string, unknown>) => JSON.stringify({ list: TOURNAMENTS_LIST_ID, linkCheck: 'abcd', ...extra })
const tournamentFilter = (changes: Record<string, unknown> = {}) =>
  filter({ look: 'tournament', month: 'January 2027', preheader: 'Sample preview line', club: 'Example Chess Club', event: FACTS, ...changes })

describe('the sender of LCA tournament email', () => {
  it('is LCA Tournaments <tournaments@news.louisianachess.org>, keyed by the list\'s id', () => {
    expect(LIST_SENDERS[TOURNAMENTS_LIST_ID]).toEqual({ from: 'tournaments@news.louisianachess.org', name: 'LCA Tournaments' })
  })
})

describe('isEventFacts', () => {
  it('passes the facts change B builds, of both kinds, and with no club', () => {
    expect(isEventFacts(FACTS)).toBe(true)
    expect(isEventFacts(LISTING)).toBe(true)
    expect(isEventFacts({ ...FACTS, clubId: null, clubName: null })).toBe(true)
    expect(isEventFacts({ ...FACTS, registersHere: false, link: 'https://registration.example/a' })).toBe(true)
    expect(isEventFacts(JSON.parse(JSON.stringify(FACTS)))).toBe(true)
  })

  it('refuses anything that is not an object of facts', () => {
    for (const value of [null, undefined, 'facts', 7, [], [FACTS], true]) expect(isEventFacts(value), String(value)).toBe(false)
  })

  it('refuses another version, an unknown kind, a missing key or a key of the wrong type', () => {
    const broken: Array<[string, unknown]> = [
      ['version 2', { ...FACTS, v: FACTS_VERSION + 1 }],
      ['no version', { ...FACTS, v: undefined }],
      ['kind club', { ...FACTS, kind: 'club' }],
      ['no id', { ...FACTS, id: '' }],
      ['id a number', { ...FACTS, id: 7 }],
      ['no name', { ...FACTS, name: '' }],
      ['venue a number', { ...FACTS, venue: 3 }],
      ['city missing', Object.fromEntries(Object.entries(FACTS).filter(([key]) => key !== 'city'))],
      ['organizer an object', { ...FACTS, organizer: {} }],
      ['clubName a number', { ...FACTS, clubName: 1 }],
      ['registersHere a word', { ...FACTS, registersHere: 'yes' }],
    ]
    for (const [name, value] of broken) expect(isEventFacts(value), name).toBe(false)
  })

  it('refuses days that are not real YYYY-MM-DD days, or an end before the start', () => {
    for (const [startDate, endDate] of [['2027-02-30', '2027-02-30'], ['2027-1-9', '2027-1-9'], ['2027-01-09T10:00', '2027-01-09'], ['', ''], ['2027-01-10', '2027-01-09']]) {
      expect(isEventFacts({ ...FACTS, startDate, endDate }), `${startDate} ${endDate}`).toBe(false)
    }
  })

  it('refuses a listing that registers here, registering here with a link, and a link that is not https', () => {
    expect(isEventFacts({ ...LISTING, registersHere: true, link: null })).toBe(false)
    expect(isEventFacts({ ...FACTS, registersHere: true, link: 'https://registration.example/a' })).toBe(false)
    for (const link of ['http://registration.example/a', 'javascript:alert(1)', 'not a link', 'https://']) {
      expect(isEventFacts({ ...FACTS, registersHere: false, link }), link).toBe(false)
    }
  })
})

describe('lookOf', () => {
  it('reads no look, the navy look tagged, and anything else with a look as unknown', () => {
    expect(lookOf(null)).toBeNull()
    expect(lookOf(filter({}))).toBeNull()
    expect(lookOf('not json {')).toBeNull()
    expect(lookOf(JSON.stringify({ list: NEWSLETTER_LIST_ID, look: 'navy', month: 'December 2026', preheader: '' }))).toEqual({ look: 'navy', month: 'December 2026', preheader: '' })
    expect(lookOf(JSON.stringify({ look: 'x' }))).toBe('unknown')
    expect(lookOf(JSON.stringify({ look: 'navy', preheader: 'Sample preview line' }))).toBe('unknown')
  })

  it('reads the tournament look with its preview line, its club and its facts', () => {
    expect(lookOf(tournamentFilter())).toEqual({ look: 'tournament', preheader: 'Sample preview line', clubName: 'Example Chess Club', facts: FACTS })
    const lcaOwn = { ...FACTS, clubId: null, clubName: null }
    expect(lookOf(tournamentFilter({ club: null, event: lcaOwn }))).toEqual({ look: 'tournament', preheader: 'Sample preview line', clubName: null, facts: lcaOwn })
  })

  it('reads a tournament look it cannot draw as unknown: a broken event, no event, a club that does not match the facts, no preview line', () => {
    const unknown: Array<[string, Record<string, unknown>]> = [
      ['a broken event', { event: { ...FACTS, startDate: 'soon' } }],
      ['an event of another version', { event: { ...FACTS, v: 2 } }],
      ['no event', { event: undefined }],
      ['the event as text', { event: JSON.stringify(FACTS) }],
      ['no club while the facts name one', { club: null }],
      ['a club while the facts name none', { event: { ...FACTS, clubId: null, clubName: null } }],
      ['the club key missing', { club: undefined }],
      ['the club a number', { club: 7 }],
      ['no preview line', { preheader: undefined }],
    ]
    for (const [name, changes] of unknown) expect(lookOf(tournamentFilter(changes)), name).toBe('unknown')
  })
})

describe('listMessage in the tournament look', () => {
  it('draws renderTournament with the person\'s footer, from LCA Tournaments, replies where the newsletter\'s go', async () => {
    const parts = await listMailParts(ENV, { contactId: CONTACT, listId: TOURNAMENTS_LIST_ID })
    const look = { look: 'tournament' as const, preheader: 'Sample preview line', clubName: 'Example Chess Club', facts: FACTS }
    const message = await listMessage(ENV, { listId: TOURNAMENTS_LIST_ID, contactId: CONTACT, subject: 'Sample subject', bodyHtml: '<p>Sample words.</p>', look })
    expect(message.html).toBe(
      renderTournament({ siteUrl: SITE, subject: 'Sample subject', preheader: 'Sample preview line', bodyHtml: '<p>Sample words.</p>', footerHtml: parts.footerHtml, clubName: 'Example Chess Club', facts: FACTS }),
    )
    expect([message.from, message.fromName]).toEqual(['tournaments@news.louisianachess.org', 'LCA Tournaments'])
    expect(message.replyTo).toBe(DEFAULT_REPLY_TO)
    expect(message.headers).toEqual(parts.headers)
    const replies = await listMessage({ ...ENV, REPLY_TO_EMAIL: 'replies@sample.test.lca' }, { listId: TOURNAMENTS_LIST_ID, contactId: CONTACT, subject: 'S', bodyHtml: '<p>W</p>', look })
    expect(replies.replyTo).toBe('replies@sample.test.lca')
  })
})

describe('the words a refusal gives', () => {
  it('are plain, say nothing was sent, and use no dash but a hyphen and no "we"', () => {
    const words = { TOURNAMENTS_OFF_WORDS, TOURNAMENT_LIST_LOOK_WORDS, TOURNAMENT_LOOK_ELSEWHERE_WORDS, TOURNAMENT_FROM_PAGE_WORDS, TEST_NO_EVENT_WORDS, TEST_CLUB_GONE_WORDS, EVENT_OVER_WORDS }
    expect(TOURNAMENTS_OFF_WORDS).toBe('Not sent yet: LCA tournament email is not switched on.')
    expect(TOURNAMENT_FROM_PAGE_WORDS).toBe('Not sent: tournament announcements are sent from the Newsletter page, started from an event.')
    expect(TEST_NO_EVENT_WORDS).toBe('Not sent: this announcement has no event yet. Start it from an event.')
    for (const [name, text] of Object.entries(words)) {
      expect(text, name).toMatch(/^Not sent( yet)?: /)
      expect(text, name).not.toMatch(new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`))
      expect(text, name).not.toMatch(/\b(?:we|our|us)\b/i)
      expect(text.length, name).toBeLessThan(120)
      expect(text.endsWith('.'), name).toBe(true)
    }
    // A Start's refusal says nothing was saved, as change B's do.
    expect(EVENT_UNUSABLE_WORDS).toBe("This event's details cannot be used: check its name and its dates. Nothing was saved.")
  })
})
