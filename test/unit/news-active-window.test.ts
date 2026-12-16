// test/unit/news-active-window.test.ts
//
// The last day an on-site news post shows on the public lists
// (domain/news/activeWindow.ts, migration 0110): the default 30 days after the
// post's own date, a post with no saved day counting from its date, a saved
// day kept as it is and inclusive, the request reader, and the SQL pieces the
// public readers add to their WHERE.
import { describe, expect, it } from 'vitest'
import {
  ACTIVE_UNTIL_REFUSAL,
  NEWS_ACTIVE_DAYS,
  addNewsDays,
  clubNewsActiveWhere,
  defaultActiveUntil,
  isNewsActive,
  isNewsDay,
  lastActiveDay,
  postActiveWhere,
  readActiveUntil,
} from '../../domain/news/activeWindow'

describe('the default window', () => {
  it('is 30 days after the post\'s own date', () => {
    expect(NEWS_ACTIVE_DAYS).toBe(30)
    expect(defaultActiveUntil('2026-12-01')).toBe('2026-12-31')
    expect(defaultActiveUntil('2026-12-11')).toBe('2027-01-10')
    expect(defaultActiveUntil('2028-02-10')).toBe('2028-03-11')
  })

  it('reads a stored time by its day', () => {
    expect(defaultActiveUntil('2026-10-09 12:00:00')).toBe('2026-11-08')
    expect(defaultActiveUntil('2026-10-09T23:30:00Z')).toBe('2026-11-08')
  })

  it('has no default for a date that is not a day', () => {
    expect(defaultActiveUntil(null)).toBeNull()
    expect(defaultActiveUntil(undefined)).toBeNull()
    expect(defaultActiveUntil('')).toBeNull()
    expect(defaultActiveUntil('soon')).toBeNull()
    expect(defaultActiveUntil('2026-02-30')).toBeNull()
  })

  it('adds days across a month and a year', () => {
    expect(addNewsDays('2026-01-31', 1)).toBe('2026-02-01')
    expect(addNewsDays('2026-12-31', 1)).toBe('2027-01-01')
  })
})

describe('whether a post still shows', () => {
  it('counts an old post with no saved day from its own date, so it has expired', () => {
    expect(lastActiveDay(null, '2025-08-01')).toBe('2025-08-31')
    expect(isNewsActive(null, '2025-08-01', '2026-12-11')).toBe(false)
  })

  it('shows a recent post with no saved day', () => {
    expect(isNewsActive(null, '2026-12-01', '2026-12-11')).toBe(true)
  })

  it('goes by a saved day over the default, either way', () => {
    expect(isNewsActive('2027-06-30', '2025-08-01', '2026-12-11')).toBe(true)
    expect(isNewsActive('2026-12-05', '2026-12-01', '2026-12-11')).toBe(false)
  })

  it('shows the post on its last day and not the day after', () => {
    expect(isNewsActive('2026-12-11', '2026-12-01', '2026-12-11')).toBe(true)
    expect(isNewsActive('2026-12-11', '2026-12-01', '2026-12-12')).toBe(false)
    // The default's last day is inclusive as well.
    expect(isNewsActive(null, '2026-11-11', '2026-12-11')).toBe(true)
    expect(isNewsActive(null, '2026-11-11', '2026-12-12')).toBe(false)
  })

  it('does not show a post with neither a saved day nor a readable date', () => {
    expect(isNewsActive(null, null, '2026-12-11')).toBe(false)
    expect(isNewsActive(undefined, 'not a date', '2026-12-11')).toBe(false)
  })
})

describe('reading the day a request sends', () => {
  it('leaves a field left out alone', () => {
    expect(readActiveUntil(undefined)).toEqual({ ok: true, value: undefined })
  })

  it('reads null and empty text as the default', () => {
    expect(readActiveUntil(null)).toEqual({ ok: true, value: null })
    expect(readActiveUntil('')).toEqual({ ok: true, value: null })
    expect(readActiveUntil('   ')).toEqual({ ok: true, value: null })
  })

  it('keeps a real day, trimmed', () => {
    expect(readActiveUntil('2027-01-15')).toEqual({ ok: true, value: '2027-01-15' })
    expect(readActiveUntil(' 2027-01-15 ')).toEqual({ ok: true, value: '2027-01-15' })
  })

  it('refuses anything else with the one message', () => {
    for (const bad of ['2027-1-15', '01/15/2027', '2027-02-30', '2027-13-01', '2027-01-15T00:00:00', 'tomorrow', 20270115, true, [], {}]) {
      expect(readActiveUntil(bad), JSON.stringify(bad)).toEqual({ ok: false, message: ACTIVE_UNTIL_REFUSAL })
    }
  })

  it('knows a real day from a look-alike', () => {
    expect(isNewsDay('2028-02-29')).toBe(true)
    expect(isNewsDay('2027-02-29')).toBe(false)
    expect(isNewsDay('2027-04-31')).toBe(false)
  })
})

describe('the SQL the public readers add', () => {
  it('compares the saved day, or the post\'s date plus 30 days, with one bound day', () => {
    expect(postActiveWhere()).toBe(
      "COALESCE(active_until, date(substr(COALESCE(published_at, created_at), 1, 10), '+30 days')) >= ?",
    )
    expect(clubNewsActiveWhere('cn')).toBe("COALESCE(cn.active_until, date(substr(cn.news_date, 1, 10), '+30 days')) >= ?")
  })

  it('takes a plain table alias only', () => {
    expect(postActiveWhere('p')).toContain('p.active_until')
    expect(() => postActiveWhere('p; DROP')).toThrow()
    expect(() => clubNewsActiveWhere('1x')).toThrow()
  })
})
