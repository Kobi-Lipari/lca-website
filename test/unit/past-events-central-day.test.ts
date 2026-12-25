// test/unit/past-events-central-day.test.ts
//
// An event is past once its last day is over in Louisiana, whatever zone the visitor's own clock is in
// (src/areas/events/clearinghouse.ts isPastTournament, src/areas/events/reigning.ts nextChampionship). Read by the
// visitor's day, an event was called past during its last evening for anyone east of Louisiana, and after midnight in
// Louisiana a visitor to the west saw yesterday's event in neither the upcoming list nor the past one.
// Every name is made up.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { isPastTournament, type UnifiedTournament } from '@/areas/events/clearinghouse'
import { nextChampionship } from '@/areas/events/reigning'
import type { ApiChampionshipEvent } from '@/areas/events/api'

const ZONE = process.env.TZ

function at(zone: string, instant: string) {
  process.env.TZ = zone
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(instant))
}

afterEach(() => {
  vi.useRealTimers()
  if (ZONE === undefined) delete process.env.TZ
  else process.env.TZ = ZONE
})

const event = (start: string, end: string | null = null, more: Partial<UnifiedTournament> = {}) =>
  ({ id: 'fixture-open', name: 'Fixture Open', start_date: start, end_date: end, is_lca: 1, source: 'lca', status: 'upcoming', ...more }) as UnifiedTournament

const championship = (date: string, end: string | null = null) => ({ id: 'fixture-state', name: 'Fixture State Championship', date, end_date: end }) as ApiChampionshipEvent

// Saturday, December 12, 2026 in Louisiana: 7:00 PM is 1:00 AM UTC on the 13th, and 1:30 AM on the 13th is 7:30 AM UTC.
const SATURDAY_EVENING = '2026-12-13T01:00:00Z'
const AFTER_MIDNIGHT = '2026-12-13T07:30:00Z'
const ZONES = ['UTC', 'Pacific/Auckland', 'Europe/Paris', 'America/Chicago', 'America/Los_Angeles', 'Pacific/Honolulu']

describe('an event is past by Louisiana\'s day, not the visitor\'s', () => {
  it.each(ZONES)('a Saturday event is not past at 7:00 PM that Saturday in Louisiana, for a visitor in %s', (zone) => {
    at(zone, SATURDAY_EVENING)
    expect(isPastTournament(event('2026-12-12'))).toBe(false)
    expect(isPastTournament(event('2026-12-11', '2026-12-12'))).toBe(false)
    expect(isPastTournament(event('2026-12-11'))).toBe(true)
    expect(nextChampionship([championship('2026-12-12')])?.id).toBe('fixture-state')
  })

  it.each(ZONES)('and is past from midnight in Louisiana, for a visitor in %s', (zone) => {
    at(zone, AFTER_MIDNIGHT)
    expect(isPastTournament(event('2026-12-12'))).toBe(true)
    expect(isPastTournament(event('2026-12-12', '2026-12-13'))).toBe(false)
    expect(nextChampionship([championship('2026-12-12')])).toBeNull()
    expect(nextChampionship([championship('2026-12-12', '2026-12-13')])?.id).toBe('fixture-state')
  })

  it('an event over New Year\'s Eve is not past at 8:00 PM on December 31 in Louisiana', () => {
    at('UTC', '2027-01-01T02:00:00Z')
    expect(isPastTournament(event('2026-12-31'))).toBe(false)
    at('UTC', '2027-01-01T06:00:30Z')
    expect(isPastTournament(event('2026-12-31'))).toBe(true)
    expect(isPastTournament(event('2026-12-31', '2027-01-01'))).toBe(false)
  })

  it('a completed LCA event is past whatever its day, and an event with no readable day is not', () => {
    at('UTC', SATURDAY_EVENING)
    expect(isPastTournament(event('2026-12-20', null, { status: 'completed' }))).toBe(true)
    expect(isPastTournament(event('soon'))).toBe(false)
  })
})
