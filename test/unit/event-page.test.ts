// test/unit/event-page.test.ts
// The unified event page's stage, fee ladder, day text and directions link
// (domain/events/eventPage.ts): pure, with a fixed clock.
import { describe, expect, it } from 'vitest'
import { directionsUrl, daysToStart, eventDatesText, eventStage, feeLadder, type EventStageInput } from '@domain/events/eventPage'
import { lcaTimeToMs } from '@domain/format/centralTime'

const base: EventStageInput = {
  date: '2026-10-24', endDate: '2026-10-25', status: 'upcoming', registrationStatus: 'open',
  registrationOpensAt: null, registrationClosesAt: '2026-10-22 17:00',
}
const at = (text: string) => lcaTimeToMs(text)

describe('eventStage', () => {
  it('is before while registration is a draft or not yet opened', () => {
    expect(eventStage({ ...base, registrationStatus: 'draft' }, at('2026-10-01 09:00'))).toBe('before')
    expect(eventStage({ ...base, registrationOpensAt: '2026-10-05 09:00' }, at('2026-10-01 09:00'))).toBe('before')
  })
  it('is open once registration is on, until it closes', () => {
    expect(eventStage({ ...base, registrationOpensAt: '2026-10-05 09:00' }, at('2026-10-06 09:00'))).toBe('open')
    expect(eventStage(base, at('2026-10-22 16:59'))).toBe('open')
  })
  it('is closed after the closing time or when the switch is closed', () => {
    expect(eventStage(base, at('2026-10-22 17:01'))).toBe('closed')
    expect(eventStage({ ...base, registrationStatus: 'closed' }, at('2026-10-10 09:00'))).toBe('closed')
  })
  it('is live from midnight of day 1 to the end of the last day', () => {
    expect(eventStage(base, at('2026-10-24 00:30'))).toBe('live')
    expect(eventStage({ ...base, status: 'active' }, at('2026-10-23 12:00'))).toBe('live')
    expect(eventStage(base, at('2026-10-25 23:00'))).toBe('live')
  })
  it('is finished after the last day or once completed', () => {
    expect(eventStage(base, at('2026-10-26 00:30'))).toBe('finished')
    expect(eventStage({ ...base, status: 'completed' }, at('2026-10-20 09:00'))).toBe('finished')
  })
})

describe('day text', () => {
  it('puts a weekday on every date', () => {
    expect(eventDatesText('2026-10-24', null)).toBe('Sat, Oct 24, 2026')
    expect(eventDatesText('2026-10-24', '2026-10-25')).toBe('Sat, Oct 24 to Sun, Oct 25, 2026')
  })
  it('counts Central calendar days to day 1', () => {
    expect(daysToStart('2026-10-24', at('2026-10-14 23:30'))).toBe(10)
    expect(daysToStart('2026-10-24', at('2026-10-24 08:00'))).toBe(0)
    expect(daysToStart('2026-10-24', at('2026-10-30 08:00'))).toBe(0)
  })
})

describe('feeLadder', () => {
  it('says Free, never $0', () => {
    const free = { fees: { regular: 0, early: null, late: null } }
    expect(feeLadder([free], {}, 0)[0].amount).toBe('Free')
    expect(feeLadder([free, { fees: { regular: 30, early: null, late: null } }], {}, 0)[0].amount).toBe('Free to $30')
  })

  const sec = (regular: number, early: number | null = null, late: number | null = null) => ({ fees: { regular, early, late } })
  it('is one line when only the regular price exists', () => {
    const lines = feeLadder([sec(50), sec(50)], {}, at('2026-10-01 09:00'))
    expect(lines).toEqual([{ key: 'regular', label: 'Entry fee', amount: '$50', when: null, current: true }])
  })
  it('shows early and late only when set, and marks the one in force', () => {
    const t = { early_deadline: '2026-10-10 23:59', late_after: '2026-10-21 23:59' }
    const s = [sec(50, 40, 60), sec(30, 25, 40)]
    const early = feeLadder(s, t, at('2026-10-05 09:00'))
    expect(early.map((l) => [l.key, l.amount, l.current])).toEqual([
      ['early', '$25 to $40', true], ['regular', '$30 to $50', false], ['late', '$40 to $60', false],
    ])
    expect(early[0].when).toBe('through Sat, Oct 10')
    expect(feeLadder(s, t, at('2026-10-15 09:00')).find((l) => l.current)?.key).toBe('regular')
    expect(feeLadder(s, t, at('2026-10-22 09:00')).find((l) => l.current)?.key).toBe('late')
  })
})

describe('directionsUrl', () => {
  it('names the place and makes no request', () => {
    expect(directionsUrl('Hall A', 'Baton Rouge, LA')).toBe('https://www.google.com/maps/dir/?api=1&destination=Hall%20A%2C%20Baton%20Rouge%2C%20LA')
  })
})
