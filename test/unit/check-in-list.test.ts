// The rules of the check-in list on an event's Registration tab (src/areas/workspace/checkInList.ts): who is on it, what
// the search and the filters keep, the order of its rows, its counts and its words. Every name is made up.
import { describe, expect, it } from 'vitest'
import type { ApiManageRosterPlayer } from '@/lib/api'
import {
  CHECK_IN_START, EVERY_SECTION, checkInDetail, checkInEmptyWords, checkInPlayers, checkInRows, checkInTally, owesFee,
} from '@/areas/workspace/checkInList'
import { DECLARED_SWITCHES, FEATURES } from '@/lib/features'

function player(n: number, name: string, extra: Partial<ApiManageRosterPlayer> = {}): ApiManageRosterPlayer {
  return {
    registration_id: `r${n}`, member_id: `m${n}`, full_name: name, uscf_id: `9000000${n}`, uscf_rating: 1500, uscf_expiration: null,
    section: 'Open', payment_status: 'paid', bye_rounds: [], withdrawn_at: null, checked_in_at: null, waitlisted_at: null, grade: null,
    ...extra,
  } as ApiManageRosterPlayer
}

const HERE = '2026-10-24T14:00:00Z'
const roster = [
  player(1, 'Cleo Example', { checked_in_at: HERE }),
  player(2, 'ada example', { section: 'Reserve', payment_status: 'pending' }),
  player(3, 'Ben Sample', { uscf_id: '12345678', bye_rounds: [1, 3] }),
  player(4, 'Dee Withdrawn', { withdrawn_at: '2026-10-20T10:00:00Z', checked_in_at: HERE }),
  player(5, 'Eve Waiting', { waitlisted_at: '2026-10-21T10:00:00Z' }),
  player(6, 'Zoë Example', { section: 'Reserve', uscf_id: null, uscf_rating: null, checked_in_at: HERE }),
]
const names = (rows: ApiManageRosterPlayer[]) => rows.map((p) => p.full_name)

describe('the check-in list\'s switch', () => {
  it('is declared and starts off', () => {
    expect(DECLARED_SWITCHES.checkInList).toBe(false)
    expect(FEATURES.checkInList).toBe(false)
  })
})

describe('who is on the check-in list', () => {
  it('leaves out a withdrawn entry and an entry on the waitlist', () => {
    expect(names(checkInPlayers(roster))).toEqual(['Cleo Example', 'ada example', 'Ben Sample', 'Zoë Example'])
    expect(names(checkInRows(roster, { ...CHECK_IN_START, search: 'withdrawn' }))).toEqual([])
    expect(names(checkInRows(roster, { ...CHECK_IN_START, search: 'waiting' }))).toEqual([])
    // Not under "Here" either, though the withdrawn entry was checked in before it withdrew.
    expect(names(checkInRows(roster, { ...CHECK_IN_START, show: 'here' }))).not.toContain('Dee Withdrawn')
  })

  it('lists by name from A to Z whatever the case, and keeps two of one name in a steady order', () => {
    expect(names(checkInRows(roster, CHECK_IN_START))).toEqual(['ada example', 'Ben Sample', 'Cleo Example', 'Zoë Example'])
    const twins = [player(9, 'Sam Twin'), player(8, 'Sam Twin')]
    expect(checkInRows(twins, CHECK_IN_START).map((p) => p.registration_id)).toEqual(['r8', 'r9'])
    expect(checkInRows([...twins].reverse(), CHECK_IN_START).map((p) => p.registration_id)).toEqual(['r8', 'r9'])
  })

  it('does not change the roster it was given', () => {
    const before = names(roster)
    checkInRows(roster, CHECK_IN_START)
    expect(names(roster)).toEqual(before)
  })
})

describe('the search', () => {
  it('finds by part of a name, in any case and in any order of words', () => {
    expect(names(checkInRows(roster, { ...CHECK_IN_START, search: 'EXAM' }))).toEqual(['ada example', 'Cleo Example', 'Zoë Example'])
    expect(names(checkInRows(roster, { ...CHECK_IN_START, search: 'sample ben' }))).toEqual(['Ben Sample'])
    expect(names(checkInRows(roster, { ...CHECK_IN_START, search: '  cleo  ' }))).toEqual(['Cleo Example'])
  })

  it('finds by US Chess ID, whole or part', () => {
    expect(names(checkInRows(roster, { ...CHECK_IN_START, search: '12345678' }))).toEqual(['Ben Sample'])
    expect(names(checkInRows(roster, { ...CHECK_IN_START, search: '3456' }))).toEqual(['Ben Sample'])
  })

  it('finds nobody for words no player has, and everyone for an empty box', () => {
    expect(checkInRows(roster, { ...CHECK_IN_START, search: 'nobody here' })).toEqual([])
    expect(checkInRows(roster, { ...CHECK_IN_START, search: '   ' })).toHaveLength(4)
  })
})

describe('the filters', () => {
  it('shows everyone, those not here, or those here', () => {
    expect(names(checkInRows(roster, { ...CHECK_IN_START, show: 'notHere' }))).toEqual(['ada example', 'Ben Sample'])
    expect(names(checkInRows(roster, { ...CHECK_IN_START, show: 'here' }))).toEqual(['Cleo Example', 'Zoë Example'])
  })

  it('keeps to one section, and works with the search and the other filter at once', () => {
    expect(names(checkInRows(roster, { ...CHECK_IN_START, section: 'Reserve' }))).toEqual(['ada example', 'Zoë Example'])
    expect(names(checkInRows(roster, { search: 'example', show: 'notHere', section: 'Reserve' }))).toEqual(['ada example'])
    expect(checkInRows(roster, { search: 'example', show: 'notHere', section: 'Open' })).toEqual([])
    expect(checkInRows(roster, { ...CHECK_IN_START, section: 'No such section' })).toEqual([])
  })
})

describe('the counts', () => {
  it('counts the players on the list, here and not here', () => {
    expect(checkInTally(roster)).toEqual({ all: 4, here: 2, notHere: 2 })
    expect(checkInTally(roster, 'Reserve')).toEqual({ all: 2, here: 1, notHere: 1 })
    expect(checkInTally(roster, EVERY_SECTION)).toEqual(checkInTally(roster))
    expect(checkInTally([])).toEqual({ all: 0, here: 0, notHere: 0 })
  })
})

describe('a row\'s words', () => {
  it('gives section, rating and any byes', () => {
    expect(checkInDetail(roster[0], roster)).toBe('Open · 1500')
    expect(checkInDetail(roster[2], roster)).toBe('Open · 1500 · Bye round 1, 3')
    expect(checkInDetail(roster[5], roster)).toBe('Reserve · Unrated')
  })

  it('adds the end of the US Chess ID only to tell two players of one name apart', () => {
    const twins = [player(1, 'Sam Twin', { uscf_id: '11112222' }), player(2, 'sam twin ', { uscf_id: null }), player(3, 'Sam Other')]
    expect(checkInDetail(twins[0], twins)).toBe('Open · 1500 · ID ending 2222')
    expect(checkInDetail(twins[1], twins)).toBe('Open · 1500 · No US Chess ID')
    expect(checkInDetail(twins[2], twins)).toBe('Open · 1500')
    // A withdrawn entry of the same name is not on the list, so it marks nobody.
    const gone = [player(1, 'Sam Twin'), player(2, 'Sam Twin', { withdrawn_at: '2026-10-20T10:00:00Z' })]
    expect(checkInDetail(gone[0], gone)).toBe('Open · 1500')
  })

  it('marks only an entry whose fee is still owed', () => {
    expect(owesFee(roster[1])).toBe(true)
    expect(owesFee(roster[0])).toBe(false)
    expect(owesFee(player(7, 'Ray Refund', { payment_status: 'refunded' }))).toBe(false)
  })
})

describe('what an empty list says', () => {
  it('says why there is nothing to show', () => {
    expect(checkInEmptyWords([], CHECK_IN_START)).toBe('No players registered yet.')
    expect(checkInEmptyWords([roster[3], roster[4]], CHECK_IN_START)).toBe('No players registered yet.')
    expect(checkInEmptyWords(roster, { ...CHECK_IN_START, section: 'Under 1200' })).toBe('No players in Under 1200 yet.')
    expect(checkInEmptyWords(roster, { ...CHECK_IN_START, search: 'zzz' })).toBe('No player matches that search.')
    const allHere = roster.map((p) => ({ ...p, checked_in_at: HERE }))
    expect(checkInEmptyWords(allHere, { ...CHECK_IN_START, show: 'notHere' })).toBe('Everyone is checked in.')
    const noneHere = roster.map((p) => ({ ...p, checked_in_at: null }))
    expect(checkInEmptyWords(noneHere, { ...CHECK_IN_START, show: 'here' })).toBe('Nobody is checked in yet.')
  })
})
