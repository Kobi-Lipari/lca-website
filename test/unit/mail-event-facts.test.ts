// test/unit/mail-event-facts.test.ts
//
// WS16 part 3, change B (decision 96): a tournament letter carries its club
// and its event. The pure half: the event's facts as one object built from a
// tournament row or a partner listing row (domain/mail/eventFacts.ts), in a
// fixed key order, normalised so the same event always gives the same text;
// "differ" compares only the keys the stored copy holds; the Central day an
// instant falls on; the five statuses of a representative's request; and the
// words a held or refused announcement is given, which leave the
// newsletter's own words as they were. Every name here is made up.
import { describe, expect, it } from 'vitest'
import { ANNOUNCE_REQUEST_STATUSES } from '../../domain/mail/announceRequests'
import {
  EVENT_KINDS,
  FACTS_CHANGED_WORDS,
  LETTER_CLUB_GONE_WORDS,
  NO_EVENT_ON_LETTER_WORDS,
  centralDate,
  eventFault,
  factsDiffer,
  factsJson,
  isPast,
  listingFacts,
  tournamentFacts,
  type ListingFactsRow,
  type TournamentFactsRow,
} from '../../domain/mail/eventFacts'
import {
  ANNOUNCEMENT_HELD_WORDS,
  ANNOUNCEMENT_SCHEDULE_WORDS,
  ANNOUNCEMENT_SEND_WORDS,
  HELD_WORDS,
  announcementRefusalWords,
  heldWordsOf,
} from '../../domain/mail/sendLater'

const TOURNAMENT: TournamentFactsRow = {
  id: 'tour-sample',
  name: '  Sample Winter Open ',
  location: 'Kenner, LA',
  venue: 'Example Chess Club Hall',
  date: '2027-01-09',
  end_date: '2027-01-10',
  organizer: 'Example Chess Club',
  registration_url: null,
  club_id: 'club-sample',
  club_name: 'Example Chess Club',
}

const LISTING: ListingFactsRow = {
  id: 'sample-spring-open-2027-03-06',
  name: 'Sample Spring Open',
  start_date: '2027-03-06',
  end_date: '',
  organizer: 'Example Organizer',
  city: 'Lafayette',
  state: 'LA',
  venue: '',
  link: 'https://example.org/sample-spring-open',
}

describe('the facts of a tournament', () => {
  it('holds v 1 and the keys in a fixed order, its text trimmed', () => {
    const facts = tournamentFacts(TOURNAMENT)
    expect(Object.keys(facts)).toEqual(['v', 'kind', 'id', 'name', 'startDate', 'endDate', 'venue', 'city', 'organizer', 'registersHere', 'link', 'clubId', 'clubName'])
    expect(facts).toEqual({
      v: 1,
      kind: 'tournament',
      id: 'tour-sample',
      name: 'Sample Winter Open',
      startDate: '2027-01-09',
      endDate: '2027-01-10',
      venue: 'Example Chess Club Hall',
      city: 'Kenner, LA',
      organizer: 'Example Chess Club',
      registersHere: true,
      link: null,
      clubId: 'club-sample',
      clubName: 'Example Chess Club',
    })
  })

  it('registers here only with no registration_url of its own, and keeps its own link when it is https', () => {
    const own = tournamentFacts({ ...TOURNAMENT, registration_url: ' https://example.org/enter ' })
    expect(own.registersHere).toBe(false)
    expect(own.link).toBe('https://example.org/enter')
    const plain = tournamentFacts({ ...TOURNAMENT, registration_url: 'http://example.org/enter' })
    expect(plain.registersHere).toBe(false)
    expect(plain.link).toBeNull()
    const blank = tournamentFacts({ ...TOURNAMENT, registration_url: '   ' })
    expect(blank.registersHere).toBe(true)
    expect(blank.link).toBeNull()
    for (const bad of ['javascript:alert(1)', 'https://', 'not a link', 'ftp://example.org']) {
      expect(tournamentFacts({ ...TOURNAMENT, registration_url: bad }).link, bad).toBeNull()
    }
  })

  it('reads an empty end date as the start date, and cuts every date to its day', () => {
    expect(tournamentFacts({ ...TOURNAMENT, end_date: '' }).endDate).toBe('2027-01-09')
    expect(tournamentFacts({ ...TOURNAMENT, end_date: null }).endDate).toBe('2027-01-09')
    const timed = tournamentFacts({ ...TOURNAMENT, date: '2027-01-09T09:00', end_date: '2027-01-10 17:00:00' })
    expect([timed.startDate, timed.endDate]).toEqual(['2027-01-09', '2027-01-10'])
  })

  it("treats '' as none, and an LCA event with no club as having none", () => {
    const facts = tournamentFacts({ ...TOURNAMENT, venue: '  ', organizer: '', club_id: null, club_name: null })
    expect([facts.venue, facts.organizer, facts.clubId, facts.clubName]).toEqual([null, null, null, null])
  })

  it('gives the same text for the same event, however its text was spaced', () => {
    const a = factsJson(tournamentFacts(TOURNAMENT))
    const b = factsJson(tournamentFacts({ ...TOURNAMENT, name: 'Sample Winter Open', venue: ' Example Chess Club Hall', end_date: '2027-01-10 00:00:00' }))
    expect(a).toBe(b)
    expect(JSON.parse(a)).toEqual(tournamentFacts(TOURNAMENT))
  })
})

describe('the facts of a partner listing', () => {
  it('holds the same keys, with the club chosen at Start, its city and state as one place, and never registers here', () => {
    const facts = listingFacts(LISTING, { id: 'club-other', name: 'Example Chess Club' })
    expect(Object.keys(facts)).toEqual(['v', 'kind', 'id', 'name', 'startDate', 'endDate', 'venue', 'city', 'organizer', 'registersHere', 'link', 'clubId', 'clubName'])
    expect(facts).toEqual({
      v: 1,
      kind: 'listing',
      id: 'sample-spring-open-2027-03-06',
      name: 'Sample Spring Open',
      startDate: '2027-03-06',
      endDate: '2027-03-06',
      venue: null,
      city: 'Lafayette, LA',
      organizer: 'Example Organizer',
      registersHere: false,
      link: 'https://example.org/sample-spring-open',
      clubId: 'club-other',
      clubName: 'Example Chess Club',
    })
  })

  it('keeps its link only when it is https, and its place from what it has', () => {
    expect(listingFacts({ ...LISTING, link: 'http://example.org' }, null).link).toBeNull()
    expect(listingFacts({ ...LISTING, city: '', state: 'LA' }, null).city).toBe('LA')
    expect(listingFacts({ ...LISTING, city: null, state: null }, null).city).toBeNull()
    expect(listingFacts(LISTING, null).clubId).toBeNull()
  })
})

describe('differ', () => {
  const stored = factsJson(tournamentFacts(TOURNAMENT))

  it('is false for the same facts and true when a kept key changes', () => {
    expect(factsDiffer(stored, tournamentFacts(TOURNAMENT))).toBe(false)
    expect(factsDiffer(stored, tournamentFacts({ ...TOURNAMENT, date: '2027-01-16' }))).toBe(true)
    expect(factsDiffer(stored, tournamentFacts({ ...TOURNAMENT, venue: 'Another Sample Hall' }))).toBe(true)
    expect(factsDiffer(stored, tournamentFacts({ ...TOURNAMENT, registration_url: 'https://example.org/enter' }))).toBe(true)
    expect(factsDiffer(stored, tournamentFacts({ ...TOURNAMENT, club_name: 'Sample Renamed Club' }))).toBe(true)
  })

  it('compares only the keys the stored copy holds, so a later version that adds a key holds no older letter', () => {
    const older = JSON.stringify({ v: 1, kind: 'tournament', id: 'tour-sample', name: 'Sample Winter Open' })
    expect(factsDiffer(older, tournamentFacts({ ...TOURNAMENT, venue: 'Another Sample Hall' }))).toBe(false)
    expect(factsDiffer(older, tournamentFacts({ ...TOURNAMENT, name: 'Sample Summer Open' }))).toBe(true)
  })

  it('never compares the version key, so a later shape holds no letter started under v 1', () => {
    const live = { ...tournamentFacts(TOURNAMENT), v: 2 } as unknown as ReturnType<typeof tournamentFacts>
    expect(factsDiffer(stored, live)).toBe(false)
    expect(factsDiffer(JSON.stringify({ v: 1, name: 'Sample Winter Open' }), live)).toBe(false)
  })

  it('reads a stored copy that does not parse as differing', () => {
    expect(factsDiffer('not json', tournamentFacts(TOURNAMENT))).toBe(true)
    expect(factsDiffer('null', tournamentFacts(TOURNAMENT))).toBe(true)
  })
})

describe('the judgement of an event\'s row (change D)', () => {
  const shown = { is_visible: 1, needs_lca_approval: 0, approved_at: null }

  it('reads which rules apply from the facts\' kind, never from the shape of the row', () => {
    const tournament = tournamentFacts(TOURNAMENT)
    const listing = listingFacts(LISTING, null)
    expect(eventFault(tournament, shown, '2027-01-04')).toBeNull()
    expect(eventFault(tournament, { ...shown, is_visible: 0 }, '2027-01-04')).toBe('hidden')
    expect(eventFault(tournament, { ...shown, needs_lca_approval: 1 }, '2027-01-04')).toBe('awaitingApproval')
    // A tournament's row that also carries is_lca is still judged as a tournament.
    expect(eventFault(tournament, { ...shown, is_lca: 1 } as never, '2027-01-04')).toBeNull()
    expect(eventFault(listing, { is_lca: 1 }, '2027-01-04')).toBe('lcaOwn')
    expect(eventFault(listing, { is_lca: 0 }, '2027-01-04')).toBeNull()
    // A listing's row shaped like a tournament's is still judged as a listing: hidden and approval do not apply.
    expect(eventFault(listing, { ...shown, is_visible: 0, needs_lca_approval: 1 } as never, '2027-01-04')).toBeNull()
    expect(eventFault(listing, { is_lca: 0 }, '2027-03-07')).toBe('past')
    expect(eventFault(tournament, shown, '2027-01-11')).toBe('past')
  })
})

describe('the Central day', () => {
  it('reads an instant in Central time, never in UTC', () => {
    // 3:30 AM UTC on Saturday, January 9, 2027 is 9:30 PM on Friday, January 8, in Central time.
    expect(centralDate(Date.UTC(2027, 0, 9, 3, 30))).toBe('2027-01-08')
    expect(centralDate(Date.UTC(2027, 0, 9, 18, 0))).toBe('2027-01-09')
  })

  it('calls an event past only once its last day is before the day given', () => {
    expect(isPast('2027-01-10', '2027-01-10')).toBe(false)
    expect(isPast('2027-01-10', '2027-01-11')).toBe(true)
    expect(isPast('2027-01-10', '2027-01-09')).toBe(false)
  })
})

describe('the words', () => {
  it('names the kinds of event, and the five statuses of a request in one constant', () => {
    expect(EVENT_KINDS).toEqual(['tournament', 'listing'])
    expect(ANNOUNCE_REQUEST_STATUSES).toEqual(['asked', 'being_written', 'sent', 'withdrawn', 'declined'])
  })

  it("keeps the newsletter's held words and keys as they were", () => {
    expect(Object.keys(HELD_WORDS)).toEqual(['tooLate', 'unchanged', 'noSubject', 'noWords', 'noSubjectOrWords', 'schedulerMayNotSend', 'schedulerGone', 'extrasNotAllowed', 'nobody', 'tooLarge', 'recent'])
    expect(Object.keys(heldWordsOf('tournament'))).toEqual(Object.keys(HELD_WORDS))
  })

  it("gives an announcement's own causes plain words, each a sentence that says it was not sent", () => {
    // eventUnusable since WS16 part 3, change C: stored facts the look cannot draw; listingIsLca since change D.
    expect(Object.keys(ANNOUNCEMENT_HELD_WORDS)).toEqual(['noEvent', 'eventUnusable', 'noClub', 'eventGone', 'listingGone', 'listingIsLca', 'eventHidden', 'eventAwaitingApproval', 'eventPast', 'eventChanged', 'eventFull'])
    for (const words of Object.values(ANNOUNCEMENT_HELD_WORDS)) {
      expect(words.startsWith('Not sent: ')).toBe(true)
      expect(words).not.toMatch(/\bwe\b|[\u2013\u2014]/i)
    }
    expect(ANNOUNCEMENT_HELD_WORDS.eventChanged).toBe(
      "Not sent: the event's details have changed since this letter was started. Check the letter, take the new details, and schedule it again.",
    )
    expect(ANNOUNCEMENT_HELD_WORDS.listingGone).toMatch(/start a new announcement/)
    // What to do next, where nothing can be done.
    for (const cause of ['eventGone', 'eventPast', 'eventFull'] as const) expect(ANNOUNCEMENT_HELD_WORDS[cause], cause).toMatch(/ Nothing more can be sent for it\.$/)
    expect(ANNOUNCEMENT_HELD_WORDS.noEvent).toBe('Not sent: it is not tied to an event. Start a new announcement and choose its event.')
  })

  it('gives send now and a time their own words, the same causes, each ending in what to do', () => {
    const causes = Object.keys(ANNOUNCEMENT_HELD_WORDS)
    expect(Object.keys(ANNOUNCEMENT_SEND_WORDS)).toEqual(causes)
    expect(Object.keys(ANNOUNCEMENT_SCHEDULE_WORDS)).toEqual(causes)
    for (const cause of causes as Array<keyof typeof ANNOUNCEMENT_HELD_WORDS>) {
      expect(announcementRefusalWords(cause, 'send')).toBe(ANNOUNCEMENT_SEND_WORDS[cause])
      expect(announcementRefusalWords(cause, 'schedule')).toBe(ANNOUNCEMENT_SCHEDULE_WORDS[cause])
      expect(ANNOUNCEMENT_SEND_WORDS[cause].startsWith('Not sent: '), cause).toBe(true)
      expect(ANNOUNCEMENT_SCHEDULE_WORDS[cause].startsWith('Not scheduled: '), cause).toBe(true)
      for (const words of [ANNOUNCEMENT_SEND_WORDS[cause], ANNOUNCEMENT_SCHEDULE_WORDS[cause]]) expect(words).not.toMatch(/\bwe\b|[\u2013\u2014]/i)
      // A send now never tells the sender to schedule it.
      expect(ANNOUNCEMENT_SEND_WORDS[cause], cause).not.toMatch(/schedule/i)
    }
    expect(ANNOUNCEMENT_SEND_WORDS.eventHidden).toBe('Not sent: its event is hidden on the site. Send it once the event shows.')
    expect(ANNOUNCEMENT_SEND_WORDS.eventPast).toBe('Not sent: its event is already over. Nothing more can be sent for it.')
    expect(ANNOUNCEMENT_SEND_WORDS.noEvent).toBe('Not sent: it is not tied to an event. Start a new announcement and choose its event.')
  })

  it("words a letter with no event, and a listing's club gone at the PUT, as asked", () => {
    expect(NO_EVENT_ON_LETTER_WORDS).toBe('This letter is not tied to an event. Start a new announcement and choose its event. Nothing was saved.')
    expect(LETTER_CLUB_GONE_WORDS).toBe("This letter's club no longer exists. Start a new announcement from the listing. Nothing was saved.")
  })

  it("has the facts-changed flag's words for the page", () => {
    expect(FACTS_CHANGED_WORDS).toBe("The event's details have changed since this letter was started.")
  })
})
