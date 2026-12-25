// test/unit/family-view-words.test.ts
//
// The words of a child's page (decision 104), src/areas/households/childPageWords.ts:
// a date in full with its weekday, the membership in words for each state,
// the US Chess details, the split into coming and past by a pinned day, the
// state of an entry in words, when Pay now and Withdraw are offered, the
// question Withdraw asks, the words after a withdrawal and for a refused
// one, and the page's own words for a refused edit. Then
// the contract of the one new read, childPageResponseSchema, and the plain
// language of every file the change adds: no dash characters, no "we", and
// "US Chess", never the old initials, in any word a person sees. Every name
// here is made up.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  canPayNow, canWithdraw, editRefusedWords, entryStatusWords, FAMILY_PAGE_HELP, longDate, longDateRange, membershipWords, NOT_AVAILABLE,
  splitEntries, todayCentral, usChessIdProblem, usChessWords, withdrawnWords, withdrawQuestion, withdrawRefusedWords,
} from '@/areas/households/childPageWords'
import { ApiError } from '@/lib/api'
import { childPageResponseSchema } from '../../domain/contracts/me'
import { contracts } from '../../domain/contracts/registry'

const ROOT = join(__dirname, '../..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')

const entry = (over: Record<string, unknown> = {}) => ({
  id: 'r1', tournament_id: 't1', section: 'Open', payment_status: 'paid' as const, withdrawn_at: null, waitlisted_at: null,
  registered_at: '2026-11-01 15:00:00', tournament_name: 'Sample Winter Open', tournament_date: '2026-12-12', tournament_end_date: null,
  tournament_location: 'Example City, LA', tournament_status: 'upcoming', ...over,
})

describe('the words of a child\'s page', () => {
  it('writes a date in full with its weekday', () => {
    expect(longDate('2027-05-01')).toBe('Saturday, May 1, 2027')
    expect(longDate('2026-12-12 00:00:00')).toBe('Saturday, December 12, 2026')
    expect(longDate('soon')).toBe('soon')
  })

  it('writes both days of an event of more than one day, and the one day of any other', () => {
    expect(longDateRange('2027-01-17', '2027-01-18')).toBe('Sunday, January 17 to Monday, January 18, 2027')
    expect(longDateRange('2026-12-31', '2027-01-01')).toBe('Thursday, December 31, 2026 to Friday, January 1, 2027')
    expect(longDateRange('2027-01-17', null)).toBe('Sunday, January 17, 2027')
    expect(longDateRange('2027-01-17', '2027-01-17')).toBe('Sunday, January 17, 2027')
    expect(longDateRange('2027-01-17', undefined)).toBe('Sunday, January 17, 2027')
  })

  it('reads today in Central time, by the instant given', () => {
    // 11:30 PM Central on Tuesday, December 1, 2026 is already December 2 in UTC.
    expect(todayCentral(Date.parse('2026-12-02T05:30:00Z'))).toBe('2026-12-01')
    expect(todayCentral(Date.parse('2026-12-02T06:30:00Z'))).toBe('2026-12-02')
  })

  it('says the membership in words for each state', () => {
    expect(membershipWords({ membership_status: 'active', membership_type: 'family', membership_expiry: '2027-05-01' })).toBe('Covered by your family membership until Saturday, May 1, 2027')
    expect(membershipWords({ membership_status: 'active', membership_type: 'family', membership_expiry: null })).toBe('Covered by your family membership')
    expect(membershipWords({ membership_status: 'active', membership_type: 'junior', membership_expiry: '2027-05-01' })).toBe('Member until Saturday, May 1, 2027')
    expect(membershipWords({ membership_status: 'active', membership_type: null, membership_expiry: null })).toBe('Member, with no end date')
    expect(membershipWords({ membership_status: 'expired', membership_type: 'family', membership_expiry: '2026-05-01' })).toBe('Membership ended Friday, May 1, 2026')
    expect(membershipWords({ membership_status: 'expired', membership_type: null, membership_expiry: null })).toBe('Membership ended')
    expect(membershipWords({ membership_status: 'none', membership_type: null, membership_expiry: null })).toBe('Not a member')
  })

  it('says the US Chess details, with the membership\'s end in words when it is known', () => {
    const today = '2026-12-02'
    expect(usChessWords({ uscf_id: null, uscf_rating: null, uscf_expiration: null }, today)).toEqual(['No US Chess ID yet'])
    expect(usChessWords({ uscf_id: '12345678', uscf_rating: 1234, uscf_expiration: '2027-08-31' }, today)).toEqual(['US Chess ID 12345678', 'Rating 1234', 'US Chess membership until Tuesday, August 31, 2027'])
    expect(usChessWords({ uscf_id: '12345678', uscf_rating: null, uscf_expiration: '2026-11-30' }, today)).toEqual(['US Chess ID 12345678', 'No rating yet', 'US Chess membership ended Monday, November 30, 2026'])
    expect(usChessWords({ uscf_id: '12345678', uscf_rating: 900, uscf_expiration: null }, today)).toEqual(['US Chess ID 12345678', 'Rating 900'])
  })

  it('splits the entries into coming, soonest first, and past, latest first, by the day given, with an event under way still coming', () => {
    const today = '2026-12-02'
    const entries = [
      entry({ id: 'later', tournament_date: '2027-03-13' }),
      entry({ id: 'today', tournament_date: '2026-12-02' }),
      entry({ id: 'done-today', tournament_date: '2026-12-02', tournament_status: 'completed' }),
      entry({ id: 'under-way', tournament_date: '2026-12-01', tournament_status: 'active' }),
      entry({ id: 'called-off', tournament_date: '2026-12-12', tournament_status: 'cancelled' }),
      entry({ id: 'old', tournament_date: '2026-10-10' }),
      entry({ id: 'older', tournament_date: '2026-03-14' }),
    ]
    const { coming, past } = splitEntries(entries, today)
    expect(coming.map((e) => e.id)).toEqual(['under-way', 'today', 'later'])
    expect(past.map((e) => e.id)).toEqual(['called-off', 'done-today', 'old', 'older'])
  })

  it('goes by the last day of an event that has one, and by its one day when it has none', () => {
    const today = '2026-12-02'
    const entries = [
      entry({ id: 'one-day-yesterday', tournament_date: '2026-12-01', tournament_end_date: null }),
      entry({ id: 'ends-today', tournament_date: '2026-12-01', tournament_end_date: '2026-12-02' }),
      entry({ id: 'ends-tomorrow', tournament_date: '2026-11-30', tournament_end_date: '2026-12-03' }),
      entry({ id: 'ended-yesterday', tournament_date: '2026-11-30', tournament_end_date: '2026-12-01' }),
    ]
    const { coming, past } = splitEntries(entries, today)
    expect(coming.map((e) => e.id)).toEqual(['ends-tomorrow', 'ends-today'])
    expect(past.map((e) => e.id)).toEqual(['one-day-yesterday', 'ended-yesterday'])
    expect(canWithdraw(entries[1], today)).toBe(true)
    expect(canWithdraw(entries[3], today)).toBe(false)
    // An empty end date, as one admin path can store it, counts as none.
    const empty = splitEntries([
      entry({ id: 'empty-today', tournament_date: '2026-12-02', tournament_end_date: '' }),
      entry({ id: 'empty-yesterday', tournament_date: '2026-12-01', tournament_end_date: '' }),
    ], today)
    expect(empty.coming.map((e) => e.id)).toEqual(['empty-today'])
    expect(empty.past.map((e) => e.id)).toEqual(['empty-yesterday'])
  })

  it('says each entry\'s state in words, never by colour alone', () => {
    expect(entryStatusWords(entry())).toBe('Paid')
    expect(entryStatusWords(entry({ payment_status: 'pending' }))).toBe('Payment pending')
    expect(entryStatusWords(entry({ payment_status: 'refunded' }))).toBe('Refunded')
    expect(entryStatusWords(entry({ payment_status: 'pending', waitlisted_at: '2026-11-20 15:00:00' }))).toBe('Waitlisted')
    expect(entryStatusWords(entry({ waitlisted_at: '2026-11-20 15:00:00', withdrawn_at: '2026-11-21T15:00:00.000Z' }))).toBe('Withdrawn')
  })

  it('offers Pay now for a pending payment on a coming entry neither waitlisted nor withdrawn, and Withdraw on a coming entry not withdrawn', () => {
    const today = '2026-12-02'
    expect(canPayNow(entry({ payment_status: 'pending' }), today)).toBe(true)
    expect(canPayNow(entry(), today)).toBe(false)
    expect(canPayNow(entry({ payment_status: 'pending', waitlisted_at: '2026-11-20 15:00:00' }), today)).toBe(false)
    expect(canPayNow(entry({ payment_status: 'pending', withdrawn_at: '2026-11-21T15:00:00.000Z' }), today)).toBe(false)
    // Never on a past event, nor on one cancelled or completed, whatever its date.
    expect(canPayNow(entry({ payment_status: 'pending', tournament_date: '2026-10-10' }), today)).toBe(false)
    expect(canPayNow(entry({ payment_status: 'pending', tournament_status: 'cancelled' }), today)).toBe(false)
    expect(canPayNow(entry({ payment_status: 'pending', tournament_status: 'completed' }), today)).toBe(false)
    expect(canWithdraw(entry(), today)).toBe(true)
    expect(canWithdraw(entry({ waitlisted_at: '2026-11-20 15:00:00' }), today)).toBe(true)
    expect(canWithdraw(entry({ withdrawn_at: '2026-11-21T15:00:00.000Z' }), today)).toBe(false)
    expect(canWithdraw(entry({ tournament_date: '2026-10-10' }), today)).toBe(false)
  })

  it('asks before a withdrawal in words that name the child and the event, never "you"', () => {
    expect(withdrawQuestion('Child One', entry({ payment_status: 'pending' }))).toBe('Withdraw Child One from Sample Winter Open? Only the tournament director can put Child One back in.')
    expect(withdrawQuestion('Child One', entry())).toBe('Withdraw Child One from Sample Winter Open? Only the tournament director can put Child One back in. If an entry fee was paid, refunds are up to the organizers.')
    expect(withdrawQuestion('Child One', entry({ waitlisted_at: '2026-11-20 15:00:00' }))).toBe('Take Child One off the waitlist for Sample Winter Open? Only the tournament director can put Child One back on it.')
    for (const e of [entry(), entry({ payment_status: 'pending' })]) expect(withdrawQuestion('Child One', e)).not.toMatch(/will be told/)
  })

  it('says what a withdrawal did, off a waitlist or out of the event, naming the child', () => {
    expect(withdrawnWords('Child One', entry())).toBe('Child One is withdrawn from Sample Winter Open.')
    expect(withdrawnWords('Child One', entry({ waitlisted_at: '2026-11-20 15:00:00' }))).toBe('Child One is off the waitlist for Sample Winter Open.')
  })

  it('words a withdrawal refused once pairings are out by the child\'s name, and keeps the server\'s words for any other', () => {
    const pairings = new ApiError('Pairings are already out. Please tell the tournament director you are withdrawing.', 403)
    expect(withdrawRefusedWords('Child One', pairings)).toBe('Pairings are out. Ask the tournament director to withdraw Child One.')
    expect(withdrawRefusedWords('Child One', new ApiError('Forbidden', 403))).toBe('Forbidden')
    expect(withdrawRefusedWords('Child One', new ApiError('Server error', 500))).toBe('Server error')
    expect(withdrawRefusedWords('Child One', 'offline')).toBe('The withdrawal did not go through.')
  })

  it('checks a US Chess ID is 8 digits, and words a refused edit by its status', () => {
    expect(usChessIdProblem('')).toBeNull()
    expect(usChessIdProblem('12345678')).toBeNull()
    expect(usChessIdProblem('1234567')).toBe('A US Chess ID is 8 digits.')
    expect(editRefusedWords(409)).toBe('That US Chess ID is already on another account.')
    expect(editRefusedWords(400)).toBe('Check the name and the US Chess ID, then save again.')
    expect(editRefusedWords(500)).toBe('The changes could not be saved. Try again.')
    expect(editRefusedWords(null)).toBe('The changes could not be saved. Try again.')
  })

  it('holds the page\'s Help and its not-available words', () => {
    expect(FAMILY_PAGE_HELP[1]).toBe('To open a child\'s page, choose their name under Switch to on your dashboard. To add a child, choose Add a child on your dashboard. Switching to a child shows their tournaments and details. Entries and payments made here are for that child and are paid from your account. To go back, choose Back to my page.')
    expect(NOT_AVAILABLE).toBe('This page is not available.')
  })
})

describe('the contract of GET /api/me/children/:id', () => {
  const answer = {
    child: {
      id: 'child-1', full_name: 'Child One', uscf_id: null, uscf_rating: null, uscf_expiration: null,
      membership_status: 'none', membership_expiry: null, membership_type: null, first_name: 'Child', last_name: 'One',
    },
    registrations: [entry()],
  }

  it('is the registry\'s contract for the route, and takes a child with entries', () => {
    expect(contracts['me/children/[id]'].GET.response).toBe(childPageResponseSchema)
    expect(childPageResponseSchema.parse(answer)).toEqual(answer)
  })

  it('refuses an email address, a guardian and any field it does not name, on the child and on an entry', () => {
    expect(childPageResponseSchema.safeParse({ ...answer, child: { ...answer.child, email: 'player-one@example.org' } }).success).toBe(false)
    expect(childPageResponseSchema.safeParse({ ...answer, child: { ...answer.child, guardian_id: 'm1' } }).success).toBe(false)
    expect(childPageResponseSchema.safeParse({ ...answer, registrations: [{ ...entry(), member_id: 'child-1' }] }).success).toBe(false)
    expect(childPageResponseSchema.safeParse({ ...answer, registrations: [{ ...entry(), can_withdraw: true }] }).success).toBe(false)
    expect(childPageResponseSchema.safeParse({ ...answer, parent: {} }).success).toBe(false)
  })
})

describe('the plain language of the files the change adds', () => {
  const FILES = [
    'src/areas/households/childPageWords.ts',
    'src/areas/households/familyView.ts',
    'src/areas/households/components/FamilyViewBanner.tsx',
    'src/areas/households/components/SwitchTo.tsx',
    'src/pages/FamilyMemberPage.tsx',
    'functions/utils/familyView.ts',
    'test/unit/family-view.test.tsx',
    'test/unit/family-view-event-page.test.tsx',
    'test/unit/family-view-words.test.ts',
    'test/unit/family-view-switch.test.ts',
    'test/integration/family-view.test.ts',
    'test/integration/contracts/me-child-page.test.ts',
  ]

  it('has no en dash or em dash anywhere', () => {
    for (const file of FILES) expect(/[\u2013\u2014]/.test(read(file)), file).toBe(false)
  })

  it('never says "we", and says US Chess, never the old initials but in the member number\'s name, in the page\'s files', () => {
    // The member number keeps its common name, the initials and "ID" (decision 111); nothing else holds the initials.
    const OLD = new RegExp(`\\b${'US' + 'CF'}\\b(?! ID\\b)`)
    for (const file of FILES.filter((f) => f.startsWith('src/'))) {
      const text = read(file)
      // Words a person reads sit in strings and JSX text; the comments and names say "we" nowhere either.
      expect(/\bwe\b/i.test(text), file).toBe(false)
      expect(OLD.test(text.replace(/uscf_[a-z]+|uscfId|USCF_[A-Z_]+/g, '')), file).toBe(false)
    }
  })
})
