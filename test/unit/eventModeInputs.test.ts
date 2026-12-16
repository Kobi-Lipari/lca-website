// What GET /api/me/event-mode works out around the phase machine (WS02 step
// 13; domain/events/eventModeItems.ts): whether every section's last round
// has its results, the round each phase names for the hide key of a Fri to
// Sun event, how often the strip asks again, and the order the events come in.
import { describe, expect, it } from 'vitest'
import {
  EVENT_PHASES,
  eventPhase,
  firstRoundTimesFromSchedule,
  phaseKey,
  type EventPhase,
} from '../../domain/events/eventMode'
import {
  centralInstant,
  eventDayAt,
  lastRoundResultsComplete,
  planRounds,
  pollSecondsFor,
  pollSecondsForAll,
  roundTimesMissing,
  soonerFirst,
  type PlanRound,
} from '../../domain/events/eventModeItems'
import { lcaTimeToMs } from '../../domain/format/centralTime'

const ct = (wall: string) => lcaTimeToMs(wall)

describe('lastRoundResultsComplete', () => {
  const open = { name: 'Open', entries: 12 }
  const u1200 = { name: 'U1200', entries: 6 }
  const game = (section: string, round: number, result: string) => ({ section, round, result })

  it('is true when every section with entries has a result in the last round', () => {
    expect(lastRoundResultsComplete([open, u1200], [game('Open', 5, '1-0'), game('Open', 5, '1/2-1/2'), game('U1200', 5, '0-1')], 5)).toBe(true)
  })
  it('is false while any game of the last round is still pending', () => {
    expect(lastRoundResultsComplete([open, u1200], [game('Open', 5, '1-0'), game('Open', 5, 'pending'), game('U1200', 5, '0-1')], 5)).toBe(false)
  })
  it('is false for a section with entries and no game in the last round', () => {
    expect(lastRoundResultsComplete([open, u1200], [game('Open', 5, '1-0')], 5)).toBe(false)
    expect(lastRoundResultsComplete([open], [game('Open', 4, '1-0')], 5)).toBe(false)
  })
  it('leaves out a section with no entries left', () => {
    expect(lastRoundResultsComplete([open, { name: 'Empty', entries: 0 }], [game('Open', 5, '1-0')], 5)).toBe(true)
  })
  it('is false when no section is left, or the event has no scheduled round', () => {
    expect(lastRoundResultsComplete([{ name: 'Open', entries: 0 }], [], 5)).toBe(false)
    expect(lastRoundResultsComplete([], [], 5)).toBe(false)
    expect(lastRoundResultsComplete([open], [game('Open', 5, '1-0')], null)).toBe(false)
  })
  it('counts a forfeit and a bye as results', () => {
    for (const result of ['1-0 F', '0-1 F', '0-0 F', 'bye', 'bye-half']) {
      expect(lastRoundResultsComplete([open], [game('Open', 5, result)], 5)).toBe(true)
    }
  })
  it('reads only the last round: an earlier pending game does not hold it back', () => {
    expect(lastRoundResultsComplete([open], [game('Open', 2, 'pending'), game('Open', 5, '1-0')], 5)).toBe(true)
  })
  it('does not mix up two sections that share a start of a name', () => {
    expect(lastRoundResultsComplete([{ name: 'U1200', entries: 3 }], [game('U12000', 5, '1-0')], 5)).toBe(false)
  })
})

describe('pollSeconds', () => {
  const fast: EventPhase[] = ['checkin', 'eventDay', 'roundPosted', 'roundInProgress', 'between']
  it.each(EVENT_PHASES.map((p) => [p]))('%s', (phase) => {
    expect(pollSecondsFor(phase)).toBe(fast.includes(phase) ? 20 : 300)
  })
  it('is 20 for a list when any event needs it, and 300 for the quiet ones', () => {
    expect(pollSecondsForAll(['week', 'after'])).toBe(300)
    expect(pollSecondsForAll(['week', 'checkin'])).toBe(20)
    expect(pollSecondsForAll([])).toBe(300)
  })
  it('stays 20 until 6:00 AM on an event night, while eventDay lasts', () => {
    const input = {
      date: '2027-06-11', endDate: '2027-06-13', status: 'upcoming',
      firstRoundTimes: { '2027-06-11': '19:00', '2027-06-12': '10:00', '2027-06-13': '09:30' },
      lastRoundResultsComplete: false,
    }
    const at = (wall: string) => pollSecondsFor(eventPhase(input, ct(wall)) as EventPhase)
    expect(at('2027-06-12 23:30')).toBe(20)
    expect(at('2027-06-13 00:30')).toBe(20)
    expect(at('2027-06-13 05:59')).toBe(20)
    expect(at('2027-06-13 06:00')).toBe(20) // check-in of the last day
    expect(at('2027-06-10 12:00')).toBe(300) // the day before day 1 is dayBefore
  })
})

describe('the round a phase names, for a Fri to Sun event', () => {
  // Friday, June 11 to Sunday, June 13, 2027: round 1 Fri 7:00 PM, rounds 2 and 3 Sat 10:00 AM and 4:00 PM, round 4 Sun 9:30 AM.
  const rounds: PlanRound[] = [
    { round: 1, date: '2027-06-11', time: '19:00' },
    { round: 2, date: '2027-06-12', time: '10:00' },
    { round: 3, date: '2027-06-12', time: '16:00' },
    { round: 4, date: '2027-06-13', time: '09:30' },
  ]
  const input = {
    date: '2027-06-11', endDate: '2027-06-13', status: 'upcoming',
    firstRoundTimes: firstRoundTimesFromSchedule(rounds, '2027-06-11', '2027-06-13'),
    lastRoundResultsComplete: false,
  }
  const at = (wall: string) => {
    const now = ct(wall)
    const phase = eventPhase(input, now) as EventPhase
    return { phase, plan: planRounds(rounds, phase, now) }
  }

  it('week and the day before day 1 name round 1, and the key is the same for both only by round', () => {
    expect(at('2027-06-06 09:00')).toMatchObject({ phase: 'week', plan: { round: 1, nextRound: 1, nextRoundStart: '2027-06-11T19:00:00-05:00' } })
    expect(at('2027-06-10 09:00')).toMatchObject({ phase: 'dayBefore', plan: { round: 1 } })
  })
  it('check-in names the first round of that day, and the next start is that round', () => {
    expect(at('2027-06-11 08:00')).toMatchObject({ phase: 'checkin', plan: { round: 1, nextRound: 1, nextRoundStart: '2027-06-11T19:00:00-05:00' } })
    expect(at('2027-06-12 08:00')).toMatchObject({ phase: 'checkin', plan: { round: 2, nextRound: 2, nextRoundStart: '2027-06-12T10:00:00-05:00' } })
    expect(at('2027-06-13 07:00')).toMatchObject({ phase: 'checkin', plan: { round: 4, nextRoundStart: '2027-06-13T09:30:00-05:00' } })
  })
  it('the event day names the first round of the day for the key and the next start for the words', () => {
    expect(at('2027-06-12 11:00')).toMatchObject({ phase: 'eventDay', plan: { round: 2, nextRound: 3, nextRoundStart: '2027-06-12T16:00:00-05:00' } })
  })
  it('once the day\'s last round has started, the event day names none to come', () => {
    const late = at('2027-06-12 17:00')
    expect(late.phase).toBe('eventDay')
    expect(late.plan).toEqual({ round: 2 })
    expect(at('2027-06-13 02:00').plan).toEqual({ round: 2 }) // after midnight, still Saturday's night
  })
  it('a hidden strip comes back on the next day: each day\'s key is its own', () => {
    const keys = ['2027-06-11 08:00', '2027-06-12 08:00', '2027-06-12 11:00', '2027-06-13 08:00'].map((w) => {
      const { phase, plan } = at(w)
      return phaseKey('t1', phase, plan.round)
    })
    expect(keys).toEqual(['t1:checkin:1', 't1:checkin:2', 't1:eventDay:2', 't1:checkin:4'])
    expect(new Set(keys).size).toBe(keys.length)
  })
  it('names no round for final and after', () => {
    expect(planRounds(rounds, 'final', ct('2027-06-12 20:00'))).toEqual({})
    expect(planRounds(rounds, 'after', ct('2027-06-14 20:00'))).toEqual({})
  })
  it('a strip hidden on the day before day 1 comes back before round 2 of a weekly event', () => {
    // Tuesday rounds: round 1 on Jun 8, round 2 on Jun 15, round 3 on Jun 22.
    const weekly: PlanRound[] = [
      { round: 1, date: '2027-06-08', time: '18:30' },
      { round: 2, date: '2027-06-15', time: '18:30' },
      { round: 3, date: '2027-06-22', time: '18:30' },
    ]
    const winput = {
      date: '2027-06-08', endDate: '2027-06-22', status: 'upcoming',
      firstRoundTimes: firstRoundTimesFromSchedule(weekly, '2027-06-08', '2027-06-22'),
      lastRoundResultsComplete: false,
    }
    const key = (wall: string) => {
      const now = ct(wall)
      const phase = eventPhase(winput, now) as EventPhase
      return phaseKey('w1', phase, planRounds(weekly, phase, now).round)
    }
    expect(key('2027-06-07 12:00')).toBe('w1:dayBefore:1')
    expect(key('2027-06-14 12:00')).toBe('w1:dayBefore:2') // the day before round 2
    expect(key('2027-06-10 12:00')).toBe('w1:week:2') // an off day further off
    expect(key('2027-06-14 12:00')).not.toBe(key('2027-06-07 12:00'))
    expect(key('2027-06-10 12:00')).not.toBe(key('2027-06-07 12:00'))
  })
  it('an event with no round written has no round, and a round with no time is named without a start', () => {
    expect(planRounds([], 'checkin', ct('2027-06-11 08:00'))).toEqual({})
    const untimed: PlanRound[] = [{ round: 1, date: '2027-06-11', time: '' }, { round: 2, date: '2027-06-12', time: '' }]
    expect(planRounds(untimed, 'checkin', ct('2027-06-12 08:00'))).toEqual({ round: 2, nextRound: 2 })
    expect(planRounds(untimed, 'week', ct('2027-06-06 09:00'))).toEqual({ round: 1, nextRound: 1 })
  })
  it('rounds with no dates fall back to the first round written', () => {
    const undated: PlanRound[] = [{ round: 1, date: '', time: '' }, { round: 2, date: '', time: '' }]
    expect(planRounds(undated, 'checkin', ct('2027-06-11 08:00'))).toEqual({ round: 1, nextRound: 1 })
    expect(planRounds(undated, 'eventDay', ct('2027-06-11 12:00'))).toEqual({ round: 1 })
  })
  it('does not name a start that has passed', () => {
    expect(planRounds(rounds, 'checkin', ct('2027-06-12 11:00'))).toEqual({ round: 2, nextRound: 2 })
  })
})

describe('roundTimesMissing', () => {
  it('is true with no round, or a round whose date or time is not set', () => {
    expect(roundTimesMissing([])).toBe(true)
    expect(roundTimesMissing([{ round: 1, date: '2027-06-11', time: '' }])).toBe(true)
    expect(roundTimesMissing([{ round: 1, date: '', time: '19:00' }])).toBe(true)
    expect(roundTimesMissing([{ round: 1, date: '2027-06-11', time: '25:00' }])).toBe(true)
  })
  it('is false when every round has both', () => {
    expect(roundTimesMissing([{ round: 1, date: '2027-06-11', time: '19:00' }, { round: 2, date: '2027-06-12', time: '9:30' }])).toBe(false)
  })
})

describe('centralInstant and eventDayAt', () => {
  it('writes Louisiana\'s wall clock with its offset, in daylight and standard time', () => {
    expect(centralInstant(ct('2027-06-12 10:00'))).toBe('2027-06-12T10:00:00-05:00')
    expect(centralInstant(ct('2026-12-05 08:15'))).toBe('2026-12-05T08:15:00-06:00')
  })
  it('keeps the seconds, and reads both sides of the November clock change', () => {
    expect(centralInstant(ct('2026-10-31 23:30') + 41_000)).toBe('2026-10-31T23:30:41-05:00')
    expect(centralInstant(Date.parse('2026-11-01T06:30:00Z'))).toBe('2026-11-01T01:30:00-05:00')
    expect(centralInstant(Date.parse('2026-11-01T07:30:00Z'))).toBe('2026-11-01T01:30:00-06:00')
  })
  it('round-trips through lcaTimeToMs', () => {
    const t = ct('2027-03-14 12:00')
    expect(lcaTimeToMs(centralInstant(t))).toBe(t)
  })
  it('the event day is the calendar day from 6:00 AM, and the day before until then', () => {
    expect(eventDayAt(ct('2027-06-12 05:59'))).toBe('2027-06-11')
    expect(eventDayAt(ct('2027-06-12 06:00'))).toBe('2027-06-12')
    expect(eventDayAt(ct('2027-01-01 02:00'))).toBe('2026-12-31')
    expect(eventDayAt(Number.NaN)).toBeNull()
  })
})

describe('soonerFirst', () => {
  const now = ct('2027-06-12 09:00')
  const item = (tournamentId: string, phase: EventPhase, nextRoundStart?: string) => ({ tournamentId, phase, nextRoundStart })

  it('puts the event whose next round starts sooner first', () => {
    const later = item('b', 'week', '2027-06-19T10:00:00-05:00')
    const sooner = item('a', 'checkin', '2027-06-12T10:00:00-05:00')
    expect(soonerFirst([later, sooner], now).map((i) => i.tournamentId)).toEqual(['a', 'b'])
    expect(soonerFirst([sooner, later], now).map((i) => i.tournamentId)).toEqual(['a', 'b'])
  })
  it('counts an event with no start yet as now, and an event that is over as last', () => {
    const over = item('a', 'after')
    const untimed = item('b', 'checkin')
    const next = item('c', 'week', '2027-06-19T10:00:00-05:00')
    expect(soonerFirst([over, next, untimed], now).map((i) => i.tournamentId)).toEqual(['b', 'c', 'a'])
    expect(soonerFirst([item('a', 'final'), item('b', 'after')], now).map((i) => i.tournamentId)).toEqual(['a', 'b'])
  })
  it('breaks a tie by id, so the answer does not change between asks', () => {
    const a = item('a', 'week', '2027-06-19T10:00:00-05:00')
    const b = item('b', 'week', '2027-06-19T10:00:00-05:00')
    expect(soonerFirst([b, a], now).map((i) => i.tournamentId)).toEqual(['a', 'b'])
  })
  it('does not change the list it is given', () => {
    const list = [item('b', 'week', '2027-06-19T10:00:00-05:00'), item('a', 'checkin', '2027-06-12T10:00:00-05:00')]
    const copy = [...list]
    soonerFirst(list, now)
    expect(list).toEqual(copy)
  })
  it('puts a round of today ahead of a round of next week whichever offset they are written with', () => {
    const winter = item('w', 'week', '2026-12-05T10:00:00-06:00')
    const summer = item('s', 'week', '2027-06-12T10:00:00-05:00')
    expect(soonerFirst([summer, winter], ct('2026-11-30 09:00')).map((i) => i.tournamentId)).toEqual(['w', 's'])
  })
})
