// domain/scanner/scanDay.ts
//
// The scanner's day is Louisiana's calendar day (WS15): the 20 scans a member
// may make reset at midnight Louisiana time, not at midnight UTC, which is
// 6:00 or 7:00 PM in Louisiana. scan_usage.day holds this date for every row
// the scanner's jobs write; the rows today's POST /api/scan writes keep the
// UTC date until that endpoint goes.
//
// The same date is the "today" a membership is read against
// (requireActiveMember in functions/utils/auth.ts).

import { LCA_TIME_ZONE } from '../format/centralTime'
import { zonedParts } from '../format/date'

const pad = (n: number, width = 2) => String(n).padStart(width, '0')

const DAY_MS = 24 * 60 * 60 * 1000

/** Louisiana's calendar day at an instant, as the database writes days: "2026-12-10". */
export function scanDay(at: number | Date = Date.now()): string {
  const parts = zonedParts(at instanceof Date ? at.getTime() : at, { timeZone: LCA_TIME_ZONE })
  if (!parts) throw new Error('scanDay cannot read the instant it was given')
  return `${pad(parts.year, 4)}-${pad(parts.month)}-${pad(parts.day)}`
}

/**
 * Louisiana's calendar day of a time SQLite wrote with datetime('now') ("2026-12-10 03:15:00", in UTC), such as a
 * job's created_at: the day its scans were counted on. A value that cannot be read gives null.
 */
export function scanDayOfStored(storedUtc: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(storedUtc.trim())
  if (!m) return null
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] ?? 0))
  return Number.isFinite(ms) ? scanDay(ms) : null
}

/** The calendar day a number of days after (or, negative, before) a day: "2026-12-10" and 30 give "2027-01-09". */
export function addDays(day: string, days: number): string {
  const [y, m, d] = day.split('-').map(Number)
  const at = new Date(Date.UTC(y, m - 1, d) + days * DAY_MS)
  return `${pad(at.getUTCFullYear(), 4)}-${pad(at.getUTCMonth() + 1)}-${pad(at.getUTCDate())}`
}
