// The three ages the admin frame marks in the Needs attention queue, at their edges.
import { describe, expect, it } from 'vitest'
import { waitingStep } from '@/areas/admin/queueWords'
import { FEATURES } from '@/lib/features'

const NOW = Date.parse('2026-12-22T18:00:00Z')
const ago = (days: number) => new Date(NOW - days * 86_400_000).toISOString().slice(0, 19).replace('T', ' ')

describe('the admin frame', () => {
  it('ships on', () => {
    expect(FEATURES.adminFrame).toBe(true)
  })

  it('marks under 2 days as new, 2 to 6 as waiting and 7 or more as late', () => {
    expect([0, 1, 2, 6, 7, 30].map((d) => waitingStep(ago(d), NOW))).toEqual(['new', 'new', 'waiting', 'waiting', 'late', 'late'])
  })
})
