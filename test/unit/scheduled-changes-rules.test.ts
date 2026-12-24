// test/unit/scheduled-changes-rules.test.ts
//
// The rules of a change set to happen later (domain/settings/scheduledChanges.ts): what a stored row may hold, which
// values can be set for later, and how the settings stand at a moment, a change counting from its time and never before.
import { describe, expect, it } from 'vitest'
import { parseSchedule, schedulableValues, scheduleKey, settleSchedules, storedTime } from '@domain/settings/scheduledChanges'

const change = (ms: number, value = 'on') => ({ value, ms, reason: 'Made up', byId: 'm1' }) as const

describe('a stored change', () => {
  it('is kept under the setting\'s own key', () => {
    expect(scheduleKey('emailPaused')).toBe('setting.schedule.emailPaused')
  })

  it('reads back as written, and anything else is no change at all', () => {
    expect(parseSchedule('emailPaused', JSON.stringify(change(5000)))).toEqual(change(5000))
    expect(parseSchedule('emailPaused', JSON.stringify({ value: 'on', ms: 5000 }))).toEqual({ value: 'on', ms: 5000, reason: '', byId: null })
    for (const raw of ['not json', '{}', JSON.stringify({ value: 'all', ms: 5000 }), JSON.stringify({ value: 'on', ms: 'soon' }), JSON.stringify({ value: 'on', ms: -1 }), JSON.stringify({ value: 'on' })]) {
      expect(parseSchedule('emailPaused', raw), raw).toBeUndefined()
    }
    expect(parseSchedule('live', JSON.stringify({ value: 'chosen', ms: 5000 }))).toBeUndefined()
    expect(parseSchedule('live', JSON.stringify({ value: 'on', ms: 5000 }))).toBeUndefined()
    expect(parseSchedule('live', JSON.stringify({ value: 'all', ms: 5000 }))).toMatchObject({ value: 'all' })
  })

  it('can be on or off, or for a setting chosen per event off or all, never chosen events', () => {
    expect(schedulableValues('emailPaused')).toEqual(['on', 'off'])
    expect(schedulableValues('live')).toEqual(['off', 'all'])
  })
})

describe('the settings at a moment', () => {
  const base = { stored: { feedStaleNote: { value: 'off' as const, events: [] } }, changed: {} }

  it('with no change, are the settings themselves', () => {
    const out = settleSchedules(base, {}, 1000)
    expect(out.settings).toBe(base)
    expect(out.waiting).toEqual({})
    expect(out.due).toEqual({})
  })

  it('a change waits until its time, then counts, at that very moment', () => {
    const schedules = { emailPaused: change(5000) }
    const before = settleSchedules(base, schedules, 4999)
    expect(before.settings).toBe(base)
    expect(before.waiting).toEqual(schedules)
    const at = settleSchedules(base, schedules, 5000)
    expect(at.settings.stored).toEqual({ ...base.stored, emailPaused: { value: 'on', events: [] } })
    expect(at.settings.changed).toEqual({ emailPaused: { at: storedTime(5000), byId: 'm1' } })
    expect(at.due).toEqual(schedules)
    expect(at.waiting).toEqual({})
    // The settings handed in are never altered.
    expect(base.stored).toEqual({ feedStaleNote: { value: 'off', events: [] } })
  })

  it('a change replaces what the setting held, and others are left as they were', () => {
    const out = settleSchedules(base, { feedStaleNote: change(10, 'on'), emailPaused: change(99_999) }, 100)
    expect(out.settings.stored.feedStaleNote).toEqual({ value: 'on', events: [] })
    expect(out.settings.stored.emailPaused).toBeUndefined()
    expect(Object.keys(out.waiting)).toEqual(['emailPaused'])
  })
})
