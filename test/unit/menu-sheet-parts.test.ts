// test/unit/menu-sheet-parts.test.ts
//
// What the Menu sheet says about the person signed in (decision 118), as
// the plain functions of src/components/layout/sheetParts.ts give it: the
// letters of the account card's round mark, the membership words, the town
// of an event's place, and the next event, read on Louisiana's calendar.
import { describe, expect, it } from 'vitest'
import type { ApiMember, ApiRegistration } from '@/lib/api'
import { initialsOf, membershipLine, nextEvent, townOf } from '@/components/layout/sheetParts'

type Named = Pick<ApiMember, 'full_name' | 'first_name' | 'last_name'>
const named = (full_name: string, first_name: string | null = null, last_name: string | null = null): Named => ({ full_name, first_name, last_name })

describe('initialsOf', () => {
  it('takes the first letters of the first and last names, else of the first and last words of the full name', () => {
    expect(initialsOf(named('Riley Fixture', 'Riley', 'Fixture'))).toBe('RF')
    expect(initialsOf(named('Mary Ann de la Cruz'))).toBe('MC')
    expect(initialsOf(named('  dana   fixture  '))).toBe('DF')
    expect(initialsOf(named('Cher'))).toBe('C')
    // The two parts win over the full name when either is there.
    expect(initialsOf(named('Someone Else', 'Jordan', null))).toBe('J')
    expect(initialsOf(named('Someone Else', null, 'Fixture'))).toBe('F')
    expect(initialsOf(named('Élodie Ørsted'))).toBe('ÉØ')
  })

  it('gives null where there is no name to take letters from, so the card draws a person icon', () => {
    expect(initialsOf(null)).toBeNull()
    expect(initialsOf(undefined)).toBeNull()
    expect(initialsOf(named(''))).toBeNull()
    expect(initialsOf(named('   ', '  ', ''))).toBeNull()
    expect(initialsOf(named('42 7'))).toBeNull()
  })
})

describe('membershipLine', () => {
  const member = (membership_status: ApiMember['membership_status'], membership_expiry: string | null) => ({ membership_status, membership_expiry })

  it('says an active membership runs through its end date, with the weekday and the year', () => {
    expect(membershipLine(member('active', '2027-08-14'), false)).toEqual({ state: 'active', words: 'Membership active through Sat, Aug 14, 2027' })
    expect(membershipLine(member('active', null), false)).toEqual({ state: 'active', words: 'Membership active' })
  })

  it('says an ended membership has ended, and that someone without one has none yet', () => {
    expect(membershipLine(member('expired', '2025-01-03'), false)).toEqual({ state: 'ended', words: 'Membership ended' })
    expect(membershipLine(member('none', null), false)).toEqual({ state: 'none', words: 'No membership yet' })
  })

  it('says nothing while the member is read, or when there is no member', () => {
    expect(membershipLine(member('active', '2027-08-14'), true)).toBeNull()
    expect(membershipLine(null, false)).toBeNull()
    expect(membershipLine(undefined, false)).toBeNull()
  })

  it('holds no dash in any words it gives', () => {
    for (const line of [membershipLine(member('active', '2027-08-14'), false), membershipLine(member('expired', null), false), membershipLine(member('none', null), false)]) {
      expect(line!.words).not.toMatch(new RegExp(`[-${String.fromCharCode(0x2013, 0x2014)}]`))
    }
  })
})

describe('townOf', () => {
  it.each([
    ['Kenner, LA', 'Kenner'],
    ['Baton Rouge, LA', 'Baton Rouge'],
    ['Lafayette, Louisiana', 'Lafayette'],
    ['1 Example Street, Houma, LA 70360', 'Houma'],
    ['Example Library, 1 Example Street, Monroe, La.', 'Monroe'],
    ['Metairie, LA 70001-1234', 'Metairie'],
    ['Kenner', 'Kenner'],
    ['Example Library, 1 Example Street', 'Example Library, 1 Example Street'],
    ['  Houma, LA  ', 'Houma'],
  ])('reads %j as %j', (place, town) => {
    expect(townOf(place)).toBe(town)
  })

  it('gives null with no place on record', () => {
    expect(townOf(null)).toBeNull()
    expect(townOf(undefined)).toBeNull()
    expect(townOf('   ')).toBeNull()
  })
})

describe('nextEvent', () => {
  /** An entry still on, paid, for an event on a day. */
  function entry(id: string, date: string | undefined, more: Partial<ApiRegistration> = {}): ApiRegistration {
    return {
      id: `r-${id}`,
      tournament_id: id,
      member_id: 'm-1',
      section: 'Open',
      payment_status: 'paid',
      registered_at: '2026-11-01 12:00:00',
      tournament_name: `Event ${id}`,
      tournament_date: date,
      tournament_location: 'Kenner, LA',
      withdrawn_at: null,
      waitlisted_at: null,
      ...more,
    }
  }
  // Tuesday, December 8, 2026 at 3:00 PM in Louisiana.
  const NOW = new Date('2026-12-08T21:00:00Z')

  it('takes the soonest entry still on for a day that has not passed, with its date and town', () => {
    const regs = [entry('later', '2026-12-19'), entry('soon', '2026-12-12', { payment_status: 'pending' }), entry('past', '2026-12-05')]
    expect(nextEvent(regs, NOW)).toEqual({ tournamentId: 'soon', name: 'Event soon', when: 'Sat, Dec 12', town: 'Kenner' })
  })

  it('counts an event today as next, all day long in Louisiana, and one yesterday as past', () => {
    // 11:30 PM on Tuesday in Louisiana is already Wednesday in UTC.
    const late = new Date('2026-12-09T05:30:00Z')
    expect(nextEvent([entry('today', '2026-12-08')], late)?.tournamentId).toBe('today')
    expect(nextEvent([entry('today', '2026-12-08')], NOW)?.when).toBe('Tue, Dec 8')
    // 12:30 AM on Wednesday in Louisiana: Tuesday's event has passed.
    expect(nextEvent([entry('today', '2026-12-08')], new Date('2026-12-09T06:30:00Z'))).toBeNull()
  })

  it('passes over an entry withdrawn, one waiting on the waitlist, one refunded, and one with no date', () => {
    const regs = [
      entry('gone', '2026-12-10', { withdrawn_at: '2026-12-01 10:00:00' }),
      entry('wait', '2026-12-10', { waitlisted_at: '2026-12-01 10:00:00' }),
      entry('back', '2026-12-10', { payment_status: 'refunded' }),
      entry('nodate', undefined),
      entry('kept', '2026-12-30'),
    ]
    expect(nextEvent(regs, NOW)?.tournamentId).toBe('kept')
  })

  it('gives null with no entry still on, and with none at all', () => {
    expect(nextEvent([entry('past', '2026-11-01')], NOW)).toBeNull()
    expect(nextEvent([], NOW)).toBeNull()
    expect(nextEvent(null, NOW)).toBeNull()
    expect(nextEvent(undefined, NOW)).toBeNull()
  })

  it('names an event with no name on record plainly, and gives no town with no place', () => {
    expect(nextEvent([entry('x', '2026-12-12', { tournament_name: '  ', tournament_location: undefined })], NOW)).toEqual({ tournamentId: 'x', name: 'Your tournament', when: 'Sat, Dec 12', town: null })
  })
})
