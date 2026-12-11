// The hall TV polish's pure parts: the fit to any screen, the round clock's hands, the section on screen in words.
import { describe, expect, it } from 'vitest'
import { clockParts, tvPosition, tvScale, TV_STAGE } from '@/areas/live/components/tvPolish'
import type { TvFrame } from '@/areas/live/components/tvCycle'

describe('tvScale', () => {
  it('draws 1080p at full size, 720p at two thirds and 4K at double', () => {
    expect(tvScale(1920, 1080)).toBe(1)
    expect(tvScale(1280, 720)).toBeCloseTo(0.667, 3)
    expect(tvScale(3840, 2160)).toBe(2)
  })
  it('fits the narrower side so nothing is cropped', () => {
    expect(tvScale(1920, 540)).toBe(0.5)
    expect(tvScale(960, 1080)).toBe(0.5)
  })
  it('holds a range and answers 1 for no size', () => {
    expect(tvScale(100, 100)).toBe(0.5)
    expect(tvScale(0, 0)).toBe(1)
    expect(tvScale(Number.NaN, 1080)).toBe(1)
    expect(TV_STAGE).toEqual({ width: 1920, height: 1080 })
  })
})

describe('clockParts', () => {
  // 2026-12-10 15:30:15 UTC is 9:30:15 AM in Central time (UTC-6).
  const ms = Date.UTC(2026, 11, 10, 15, 30, 15)
  it('reads the time in LCA time, not the device zone', () => {
    const t = clockParts(ms)
    expect([t.hour, t.minute, t.second]).toEqual([9, 30, 15])
    expect(t.label).toBe('9:30 AM')
  })
  it('puts the hands where a wall clock would', () => {
    const t = clockParts(ms)
    expect(t.hourDeg).toBeCloseTo(285, 5)
    expect(t.minuteDeg).toBeCloseTo(181.5, 5)
    expect(t.secondDeg).toBe(90)
  })
  it('says noon and midnight as 12', () => {
    expect(clockParts(Date.UTC(2026, 11, 10, 18, 0, 0)).label).toBe('12:00 PM')
    expect(clockParts(Date.UTC(2026, 11, 10, 6, 5, 0)).label).toBe('12:05 AM')
  })
})

describe('tvPosition', () => {
  const cycle: TvFrame[] = [{ kind: 'section', section: 'Open' }, { kind: 'section', section: 'U1200' }, { kind: 'section', section: 'U800' }]
  it('names the section and its place in the cycle, with one dot marked', () => {
    const p = tvPosition(cycle, 1, false)
    expect(p.caption).toBe('U1200 · 2 of 3')
    expect(p.dots.map((d) => d.current)).toEqual([false, true, false])
  })
  it('leaves off the count for a lone section', () => {
    expect(tvPosition([{ kind: 'section', section: 'Open' }], 0, false).caption).toBe('Open')
  })
  it('says All sections and Standings', () => {
    const all: TvFrame[] = [{ kind: 'all' }, { kind: 'standings-all' }]
    expect(tvPosition(all, 0, false).caption).toBe('All sections')
    expect(tvPosition(all, 1, false).caption).toBe('Standings')
    expect(tvPosition(all, 0, true).caption).toBe('Standings')
  })
  it('clamps a stale index and says nothing with no frames', () => {
    expect(tvPosition(cycle, 9, false).caption).toBe('U800 · 3 of 3')
    expect(tvPosition([], 0, false)).toEqual({ caption: '', dots: [] })
  })
})
