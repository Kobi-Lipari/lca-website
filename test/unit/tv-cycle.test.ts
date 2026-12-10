// What the hall TV shows and when it changes (WS07): no layout change by itself, pause, stepping.
import { describe, expect, it } from 'vitest'
import { countdownWords, stepIndex, tvCycleReducer, tvFrames } from '@/areas/live/components/tvCycle'

describe('tvFrames', () => {
  it('cycles one section at a time by default', () => {
    expect(tvFrames({ layout: 'cycle', sections: ['Open', 'U1200'], showStandings: true, anyResult: true })).toEqual([
      { kind: 'section', section: 'Open' }, { kind: 'section', section: 'U1200' },
    ])
  })

  it('shows every section on one screen, alternating with standings once results are in', () => {
    expect(tvFrames({ layout: 'all', sections: ['Open', 'U1200'], showStandings: true, anyResult: false })).toEqual([{ kind: 'all' }])
    expect(tvFrames({ layout: 'all', sections: ['Open', 'U1200'], showStandings: true, anyResult: true })).toEqual([{ kind: 'all' }, { kind: 'standings-all' }])
    expect(tvFrames({ layout: 'all', sections: ['Open'], showStandings: false, anyResult: true })).toEqual([{ kind: 'all' }])
  })
})

describe('tvCycleReducer', () => {
  const start = { index: 0, paused: false }

  it('steps on each tick and wraps', () => {
    const one = tvCycleReducer(start, { type: 'tick' }, 2)
    expect(one.index).toBe(1)
    expect(tvCycleReducer(one, { type: 'tick' }, 2).index).toBe(0)
  })

  it('does not tick while paused, but still steps by hand', () => {
    const paused = tvCycleReducer(start, { type: 'toggle' }, 3)
    expect(paused.paused).toBe(true)
    expect(tvCycleReducer(paused, { type: 'tick' }, 3).index).toBe(0)
    expect(tvCycleReducer(paused, { type: 'next' }, 3).index).toBe(1)
    expect(tvCycleReducer(paused, { type: 'prev' }, 3).index).toBe(2)
  })

  it('returns to the first frame when the frames shrink under it', () => {
    expect(tvCycleReducer({ index: 2, paused: false }, { type: 'clamp', count: 2 }, 2).index).toBe(0)
    expect(tvCycleReducer({ index: 1, paused: false }, { type: 'clamp', count: 2 }, 2).index).toBe(1)
  })

  it('stepIndex handles no frames', () => {
    expect(stepIndex(0, 0, 1)).toBe(0)
  })
})

describe('countdownWords', () => {
  it('counts down and stops at the start', () => {
    expect(countdownWords(90_000, 0)).toBe('1 min 30 sec')
    expect(countdownWords(3_700_000, 0)).toBe('1 hr 1 min')
    expect(countdownWords(1000, 1000)).toBeNull()
  })
})
