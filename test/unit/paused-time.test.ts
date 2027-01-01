// The age limits of a send with the time email was paused left out (domain/mail/pausedTime.ts).
import { describe, expect, it } from 'vitest'
import { ageLimitMs, pausesFrom } from '../../domain/mail/pausedTime'

const HOUR = 3_600_000
const NOW = 1_000 * HOUR
const at = (hoursAgo: number) => NOW - hoursAgo * HOUR

describe('pausesFrom', () => {
  it('pairs each pause with its end, and leaves the last one open', () => {
    expect(pausesFrom([{ ms: 5, paused: true }, { ms: 9, paused: false }, { ms: 12, paused: true }])).toEqual([{ from: 5, to: 9 }, { from: 12, to: Infinity }])
  })
  it('makes nothing of a change to what already holds, an end with no start, or an unreadable time', () => {
    expect(pausesFrom([{ ms: 1, paused: false }, { ms: Number.NaN, paused: true }, { ms: 5, paused: true }, { ms: 6, paused: true }, { ms: 9, paused: false }, { ms: 10, paused: false }]))
      .toEqual([{ from: 5, to: 9 }])
  })
})

describe('ageLimitMs', () => {
  it('is the plain limit with no pause, or with one that ended before the limit reaches', () => {
    expect(ageLimitMs([], NOW, 24 * HOUR)).toBe(24 * HOUR)
    expect(ageLimitMs([{ from: at(40), to: at(30) }], NOW, 24 * HOUR)).toBe(24 * HOUR)
  })
  it('grows by each pause it reaches, one reached only because of a later one among them', () => {
    expect(ageLimitMs([{ from: at(10), to: at(4) }], NOW, 24 * HOUR)).toBe(30 * HOUR)
    expect(ageLimitMs([{ from: at(40), to: at(28) }, { from: at(10), to: at(4) }], NOW, 24 * HOUR)).toBe(42 * HOUR)
  })
  it('counts a pause still on up to now', () => {
    expect(ageLimitMs([{ from: at(100), to: Infinity }], NOW, 6 * HOUR)).toBe(106 * HOUR)
  })
})
