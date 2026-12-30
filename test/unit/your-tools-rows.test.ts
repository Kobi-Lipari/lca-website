// The rows of Your tools on My LCA (part A of the one mail page), as
// yourToolsRows in src/components/dashboard/yourTools.ts lists them: for
// every person in test/unit/fixtures/navPersonas.ts, the rows each is given,
// and that each of today's account links in the navigation bar is a row
// exactly when the bar shows it; then the Email row's rule for an LCA
// sender, the region row's two addresses, an event's row and the words of
// the count. Every person, club and event here is made up.
import { describe, expect, it } from 'vitest'
import { holdsPresidentSeat, type MemberRole } from '@/areas/admin/roles'
import { FEATURES, type Features } from '@/lib/features'
import { adminRowFor, navLabel } from '@/lib/nav'
import {
  EMAIL_HREF,
  askerRows,
  mayAsk,
  type AskableEvent,
  eventDateWords,
  REGION_CARD_ID,
  isLcaSender,
  requestsWaiting,
  yourToolsRows,
  type ToolsHolder,
} from '@/components/dashboard/yourTools'
import { TODAYS_ACCOUNT_LINKS, navPersonas, type NavPersona, type PersonaKey } from './fixtures/navPersonas'

/** Friday, October 23, 2026 at noon UTC: the day the persona list is worked out for here. */
const TODAY = new Date(Date.UTC(2026, 9, 23, 12))
const PEOPLE = navPersonas(TODAY)
const SIGNED_IN = PEOPLE.filter((p) => p.answers !== null)

/** The holder the dashboard works out for a persona, from the answers the site gets for them. */
function holderOf(person: NavPersona, mediaManager = false): ToolsHolder {
  const { me, mySeats } = person.answers!
  return {
    role: me.member.role as MemberRole,
    accountRole: me.member.role,
    clubId: me.member.club_id,
    isBoardMember: person.holds!.isBoardMember,
    president: holdsPresidentSeat(mySeats.seats),
    mediaManager,
    directedTournaments: me.directedTournaments,
    managedClubs: mySeats.managedClubs.length,
  }
}

/** A long dash, "we", and US Chess's old initials, which no line may hold. */
/** Friday, December 4, 2026 at noon UTC: "this year" for the event rows. */
const DEC_4_2026 = new Date(Date.UTC(2026, 11, 4, 12))

const PLAIN_WORDS_BREAKERS = new RegExp(`[\u2013\u2014]|\\bwe\\b|\\b${'US' + 'CF'}\\b`, 'i')

const names = (holder: ToolsHolder, features: Features = FEATURES) => yourToolsRows(holder, features).map((r) => r.name)

const base: ToolsHolder = {
  role: 'member',
  accountRole: 'member',
  clubId: null,
  isBoardMember: false,
  president: false,
  mediaManager: false,
  directedTournaments: [],
  managedClubs: 0,
}

/** The rows each signed-in person is given, with the switches as the site ships them. */
const EXPECTED: Record<Exclude<PersonaKey, 'signed-out'>, string[]> = {
  'active-member': [],
  'renews-soon': [],
  'expired-member': [],
  parent: [],
  director: ['Workspace', 'Manage Fixture Fall Open'],
  'club-rep': ['Workspace', 'Your club’s page'],
  'regional-rep': ['Board inbox', 'My region’s clubs'],
  // The view-only roles are named as the new header's My LCA menu names them.
  officer: ['Admin (view only)', 'Board inbox'],
  // The persona's seat is "fixture-president", not the President seat itself, so it sends no mail.
  president: ['Admin (view only)', 'Board inbox'],
  admin: ['Admin panel', 'Email', 'Mail archive', 'Sponsors', 'Site photos', 'Board inbox', 'Money'],
  // An LCA admin manages every event and every club from Admin, as the tools card and the bar have it.
  everything: ['Admin panel', 'Email', 'Mail archive', 'Sponsors', 'Site photos', 'Board inbox', 'Money'],
}

/** The row each of today's account links becomes. */
const ROW_OF_LINK: Record<(typeof TODAYS_ACCOUNT_LINKS)[number], string> = {
  'Admin panel': 'admin',
  Workspace: 'workspace',
  'Board inbox': 'board-inbox',
  'My region’s clubs': 'my-region',
}

describe('Your tools, for every person in the navigation tests\' list', () => {
  it('gives each signed-in person the rows they hold, and a member who holds no tool none', () => {
    expect(SIGNED_IN).toHaveLength(11)
    for (const person of SIGNED_IN) {
      expect(names(holderOf(person)), person.key).toEqual(EXPECTED[person.key as Exclude<PersonaKey, 'signed-out'>])
    }
  })

  it('draws a row for each of today\'s account links exactly when the navigation bar shows the link', () => {
    for (const person of SIGNED_IN) {
      const ids = yourToolsRows(holderOf(person)).map((r) => r.id)
      for (const link of TODAYS_ACCOUNT_LINKS) {
        expect(ids.includes(ROW_OF_LINK[link]), `${person.key}: ${link}`).toBe(person.todaysRoleLinks.includes(link))
      }
    }
  })

  it('gives every row a name, one plain line ending in a full stop and an address, and keys each once', () => {
    for (const person of SIGNED_IN) {
      const rows = yourToolsRows(holderOf(person, true))
      expect(new Set(rows.map((r) => r.id)).size, person.key).toBe(rows.length)
      for (const row of rows) {
        expect(row.name.length, row.id).toBeGreaterThan(0)
        expect(row.line, row.id).toMatch(/^[A-Z].*\.$/)
        expect(row.line, row.id).not.toMatch(PLAIN_WORDS_BREAKERS)
        expect(row.href, row.id).toMatch(/^(\/|#)/)
      }
    }
  })
})

describe('the Email row', () => {
  it('is drawn for an LCA admin, the President seat\'s holder and the Media manager, and links to the mail page', () => {
    const admin = yourToolsRows({ ...base, role: 'lca_admin', isBoardMember: true })
    expect(admin.find((r) => r.id === 'email')).toEqual({
      id: 'email',
      name: 'Email',
      line: 'Write the newsletter, a letter to chosen people, or a tournament advertisement.',
      href: EMAIL_HREF,
    })
    expect(EMAIL_HREF).toBe('/admin/mail')
    expect(names({ ...base, isBoardMember: true, president: true })).toEqual(['Email', 'Annual meeting details', 'Minutes and reports', 'Board inbox'])
    expect(names({ ...base, role: 'lca_observer', isBoardMember: true, president: true })).toEqual(['Admin (view only)', 'Email', 'Minutes and reports', 'Board inbox'])
    expect(names({ ...base, isBoardMember: true, mediaManager: true })).toEqual(['Email', 'News posts and banners', 'Annual meeting details', 'Board inbox'])
    expect(names({ ...base, role: 'lca_officer', isBoardMember: true, mediaManager: true })).toEqual(['Admin (view only)', 'Email', 'Board inbox'])
  })

  it('is drawn for no one else: an officer, an observer, a club rep or a director without the seat', () => {
    for (const role of ['member', 'lca_auditor', 'lca_officer', 'lca_observer', 'club_rep', 'tournament_director'] as MemberRole[]) {
      expect(isLcaSender({ ...base, role, isBoardMember: true }), role).toBe(false)
    }
  })

  it('follows the navigation bar with the newsletter page off: Group email for the president and the Media manager, nothing for an LCA admin', () => {
    const off = { ...FEATURES, mailPage: false }
    expect(isLcaSender({ ...base, role: 'lca_admin' }, off)).toBe(false)
    expect(isLcaSender({ ...base, president: true }, off)).toBe(true)
    expect(isLcaSender({ ...base, role: 'lca_observer', president: true }, off)).toBe(false)
    expect(isLcaSender({ ...base, mediaManager: true }, off)).toBe(true)
  })
})

describe('the other rows', () => {
  it('opens My region from the region row where its guard lets the person in, and points at the club list below otherwise', () => {
    const rep: ToolsHolder = { ...base, isBoardMember: true, managedClubs: 2 }
    const on = { ...FEATURES, clubKeepers: true }
    expect(yourToolsRows(rep, on).find((r) => r.id === 'my-region')?.href).toBe('/workspace/region')
    expect(yourToolsRows({ ...rep, accountRole: 'guest' }, on).find((r) => r.id === 'my-region')?.href).toBe(`#${REGION_CARD_ID}`)
    expect(yourToolsRows(rep, { ...on, clubKeepers: false }).find((r) => r.id === 'my-region')?.href).toBe(`#${REGION_CARD_ID}`)
    expect(yourToolsRows({ ...rep, role: 'lca_admin' }, on).find((r) => r.id === 'my-region')).toBeUndefined()
  })

  it('gives each event a director runs its own row, its date with the weekday, and no year in this year', () => {
    const director: ToolsHolder = {
      ...base,
      role: 'tournament_director',
      directedTournaments: [
        { id: 'ev-winter', name: 'Sample Winter Open', date: '2026-12-12' },
        { id: 'ev-quads', name: 'Sample Saturday Quads', date: null },
      ],
    }
    expect(yourToolsRows(director, FEATURES, DEC_4_2026)).toEqual([
      { id: 'workspace', name: 'Workspace', line: 'Your LCA work, in one place.', href: '/workspace' },
      { id: 'event-ev-winter', name: 'Manage Sample Winter Open', line: 'Sat, Dec 12. Entries, sections and the event’s details.', href: '/admin/tournaments/ev-winter' },
      { id: 'event-ev-quads', name: 'Manage Sample Saturday Quads', line: 'Entries, sections and the event’s details.', href: '/admin/tournaments/ev-quads' },
    ])
  })

  it('adds the year to an event\'s date when it is not this year in Central time, keeping the weekday', () => {
    const director: ToolsHolder = {
      ...base,
      role: 'tournament_director',
      directedTournaments: [
        { id: 'ev-last', name: 'Sample Winter Open', date: '2025-12-13' },
        { id: 'ev-next', name: 'Sample Spring Open', date: '2027-03-06' },
      ],
    }
    expect(yourToolsRows(director, FEATURES, DEC_4_2026).slice(1).map((r) => r.line)).toEqual([
      'Sat, Dec 13, 2025. Entries, sections and the event’s details.',
      'Sat, Mar 6, 2027. Entries, sections and the event’s details.',
    ])
    expect(eventDateWords('2026-12-12', DEC_4_2026)).toBe('Sat, Dec 12')
    expect(eventDateWords('2025-12-13', DEC_4_2026)).toBe('Sat, Dec 13, 2025')
    // Read in Central time: 3:00 AM UTC on Friday, January 1, 2027 is still Thursday, December 31, 2026 in Louisiana.
    expect(eventDateWords('2026-12-12', new Date(Date.UTC(2027, 0, 1, 3)))).toBe('Sat, Dec 12')
    expect(eventDateWords('2026-12-12', new Date(Date.UTC(2027, 0, 1, 12)))).toBe('Sat, Dec 12, 2026')
  })

  it('names the view-only roles\' Admin row as the new header does, with a line that says what they see', () => {
    for (const role of ['lca_officer', 'lca_observer'] as MemberRole[]) {
      expect(adminRowFor(role), role).toBe('adminViewOnly')
      expect(yourToolsRows({ ...base, role })[0], role).toEqual({ id: 'admin', name: 'Admin (view only)', line: 'See members, events and clubs.', href: '/admin' })
    }
    expect(navLabel('adminViewOnly')).toBe('Admin (view only)')
    expect(yourToolsRows({ ...base, role: 'lca_admin' })[0]).toEqual({ id: 'admin', name: 'Admin panel', line: 'Members, events, clubs and the site’s settings.', href: '/admin' })
  })

  it('gives the Workspace and Board inbox rows their lines', () => {
    expect(yourToolsRows({ ...base, role: 'club_rep' })[0]?.line).toBe('Your LCA work, in one place.')
    expect(yourToolsRows({ ...base, isBoardMember: true }).find((r) => r.id === 'board-inbox')?.line).toBe('Messages sent to the board, and the answers.')
  })

  it('gives a club rep their club\'s page only when the account names a club', () => {
    expect(names({ ...base, role: 'club_rep', clubId: 'sample-club' })).toEqual(['Workspace', 'Your club’s page'])
    expect(yourToolsRows({ ...base, role: 'club_rep', clubId: 'sample-club' }).at(-1)?.href).toBe('/my/club/sample-club')
    expect(names({ ...base, role: 'club_rep' })).toEqual(['Workspace'])
  })

  it('gives a member who directs an event the Workspace row, as the bar does', () => {
    expect(names({ ...base, directedTournaments: [{ id: 'ev-one', name: 'Sample Open', date: '2026-12-12' }] })).toEqual(['Workspace', 'Manage Sample Open'])
  })
})

describe('the count\'s words', () => {
  it('says nothing for none, and the number in words beside it otherwise', () => {
    expect(requestsWaiting(0)).toBeNull()
    expect(requestsWaiting(-1)).toBeNull()
    expect(requestsWaiting(Number.NaN)).toBeNull()
    expect(requestsWaiting(1)).toBe('1 request from a club waiting')
    expect(requestsWaiting(2)).toBe('2 requests from clubs waiting')
    expect(requestsWaiting(1200)).toBe('1,200 requests from clubs waiting')
  })
})

describe('the asker\'s rows (part D of the one mail page)', () => {
  const ON = { ...FEATURES, mailOnePage: true, mailAsk: true }
  const event = (over: Partial<AskableEvent> = {}): AskableEvent => ({
    eventId: 'ev-1', eventName: 'Sample Winter Open', startDate: '2027-02-06', state: 'none', askedAt: null, sentCount: null, sentAt: null, canAsk: true, ...over,
  })

  it('asks the server only for a club rep of a club or a director, never an LCA admin, and only with both switches on', () => {
    const rep = { ...base, role: 'club_rep' as MemberRole, clubId: 'club-1' }
    const director = { ...base, directedTournaments: [{ id: 'ev-1', name: 'Sample Winter Open' }] }
    expect(mayAsk(rep, ON)).toBe(true)
    expect(mayAsk(director, ON)).toBe(true)
    expect(mayAsk(base, ON)).toBe(false)
    expect(mayAsk({ ...rep, clubId: null }, ON)).toBe(false)
    expect(mayAsk({ ...director, role: 'lca_admin' }, ON)).toBe(false)
    expect(mayAsk(rep, { ...ON, mailOnePage: false })).toBe(false)
    expect(mayAsk(rep, { ...ON, mailAsk: false })).toBe(false)
  })

  it('one row per event, opening the asker\'s view, with the event\'s date before a request and its state after', () => {
    const rows = askerRows([
      event(),
      event({ eventId: 'ev-2', eventName: 'Sample Spring Open', state: 'asked', askedAt: '2026-12-07 18:00:00', canAsk: false }),
      event({ eventId: 'ev-3', eventName: 'Sample Fall Open', state: 'being_written', canAsk: false }),
    ], ON, DEC_4_2026)
    expect(rows.map((r) => [r.name, r.href])).toEqual([
      ['Ask LCA to announce Sample Winter Open', '/admin/tournaments/ev-1/announce'],
      ['Ask LCA to announce Sample Spring Open', '/admin/tournaments/ev-2/announce'],
      ['Ask LCA to announce Sample Fall Open', '/admin/tournaments/ev-3/announce'],
    ])
    expect(rows[0].line).toBe('Sat, Feb 6, 2027. Write the email you would like LCA to send about it.')
    expect(rows[1].line).toMatch(/^Asked on Mon, Dec 7, 2026\.$/)
    expect(rows[2].line).toMatch(/^Being written/)
    for (const row of rows) expect(row.line).not.toMatch(PLAIN_WORDS_BREAKERS)
    for (const row of rows) expect(row.line).not.toMatch(/\.\.$/)
  })

  it('leaves out an event that may not be asked for and has no request, and draws none with either switch off', () => {
    expect(askerRows([event({ canAsk: false })], ON)).toEqual([])
    expect(askerRows([event()], { ...ON, mailOnePage: false })).toEqual([])
    expect(askerRows([event()], { ...ON, mailAsk: false })).toEqual([])
  })
})
