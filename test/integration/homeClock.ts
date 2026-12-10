// test/integration/homeClock.ts
//
// A clock for the home page tests: frozen at noon in Louisiana on today's Louisiana day, so a run that starts a
// moment before Central midnight cannot cross it between seeding an event "today" and the page reading it. Noon keeps
// the instant within a day of the real clock, so what SQLite stamps itself with datetime('now') still reads as fresh.
import { vi } from 'vitest'
import { zonedParts } from '../../domain/format/date'

const DAY = 86_400_000

/** Noon on the Central calendar day of `nowMs`, as an instant: 17:00 UTC in winter, 18:00 UTC in summer. */
export function centralNoon(nowMs: number = Date.now()): number {
  const p = zonedParts(nowMs)!
  const guess = Date.UTC(p.year, p.month - 1, p.day, 18)
  const at = zonedParts(guess)!
  return guess - (at.hour! - 12) * 3_600_000
}

/** Freezes Date at Central noon today; call in beforeEach, and thawClock in afterEach. */
export function freezeClock(): number {
  const noon = centralNoon()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(noon)
  return noon
}

export function thawClock(): void {
  vi.useRealTimers()
}

/** A Central calendar day `n` days from the frozen day, as YYYY-MM-DD. */
export function day(n: number): string {
  const p = zonedParts(Date.now() + n * DAY)!
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`
}
