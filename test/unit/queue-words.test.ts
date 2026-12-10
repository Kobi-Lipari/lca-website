// test/unit/queue-words.test.ts
// How long a Needs attention row has waited, in words, and where the words turn amber (WS08: from 7 days).
import { describe, expect, it } from 'vitest'
import { AMBER_DAYS, waitingDays, waitingIsAmber, waitingWords } from '@/areas/admin/queueWords'

const NOW = Date.parse('2026-12-10T18:00:00Z')

describe('waiting words', () => {
  it('reads a stored UTC time as the instant it is, in whole days', () => {
    expect(waitingDays('2026-12-10 06:00:00', NOW)).toBe(0)
    expect(waitingDays('2026-12-09 17:00:00', NOW)).toBe(1)
    expect(waitingDays('2026-11-28 18:00:00', NOW)).toBe(12)
  })

  it('writes Today, 1 day and N days', () => {
    expect(waitingWords('2026-12-10 12:00:00', NOW)).toBe('Today')
    expect(waitingWords('2026-12-09 12:00:00', NOW)).toBe('1 day')
    expect(waitingWords('2026-12-03 12:00:00', NOW)).toBe('7 days')
  })

  it('turns amber from 7 days and not before', () => {
    expect(AMBER_DAYS).toBe(7)
    expect(waitingIsAmber('2026-12-04 18:00:00', NOW)).toBe(false)
    expect(waitingIsAmber('2026-12-03 18:00:00', NOW)).toBe(true)
  })

  it('treats a time in the future, or one that cannot be read, as no waiting', () => {
    expect(waitingDays('2027-01-01 00:00:00', NOW)).toBe(0)
    expect(waitingDays('not a time', NOW)).toBe(0)
  })
})
