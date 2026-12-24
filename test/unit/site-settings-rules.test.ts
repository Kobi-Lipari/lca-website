// test/unit/site-settings-rules.test.ts
//
// The one rule the server and the page share (domain/settings/siteSettings.ts): a build switch has the last word, a
// setting nobody changed runs as its build switch says, and a setting chosen per event is on only for its events.
import { describe, expect, it } from 'vitest'
import {
  SETTING_NAMES, SETTING_WORDS, defaultValue, eventOn, isPerEvent, switchOn, validValue, valueOf, valueWords,
} from '../../domain/settings/siteSettings'
import { parseStored } from '../../functions/utils/siteSettings'

describe('a plain switch', () => {
  it('runs as its build switch until someone changes it', () => {
    expect(switchOn('memberImport', true, undefined)).toBe(true)
    expect(switchOn('rosterShortNames', false, undefined)).toBe(false)
  })

  it('keeps short names on rosters off until an admin turns them on, even where the build switch is on', () => {
    expect(defaultValue('rosterShortNames', true)).toBe('off')
    expect(switchOn('rosterShortNames', true, undefined)).toBe(false)
    expect(switchOn('rosterShortNames', true, { value: 'on', events: [] })).toBe(true)
  })

  it('can be turned off where its build switch is on, and never on where it is off', () => {
    expect(switchOn('memberImport', true, { value: 'off', events: [] })).toBe(false)
    expect(switchOn('instagram', false, { value: 'on', events: [] })).toBe(false)
    expect(switchOn('instagram', true, { value: 'on', events: [] })).toBe(true)
  })

  it('pauses email only when someone paused it', () => {
    expect(switchOn('emailPaused', true, undefined)).toBe(false)
    expect(switchOn('emailPaused', true, { value: 'on', events: [] })).toBe(true)
  })
})

describe('a setting chosen per event', () => {
  it('is on for every event by default only where its build switch is on', () => {
    expect(defaultValue('live', true)).toBe('all')
    expect(defaultValue('live', false)).toBe('off')
    expect(eventOn('live', true, undefined, 't1')).toBe(true)
    expect(eventOn('live', false, undefined, 't1')).toBe(false)
  })

  it('is on only for the chosen events', () => {
    const chosen = { value: 'chosen' as const, events: ['t1', 't2'] }
    expect(eventOn('eventDayCard', true, chosen, 't1')).toBe(true)
    expect(eventOn('eventDayCard', true, chosen, 't3')).toBe(false)
    expect(eventOn('eventDayCard', false, chosen, 't1')).toBe(false)
    expect(eventOn('eventDayCard', true, { value: 'off', events: ['t1'] }, 't1')).toBe(false)
  })
})

describe('values', () => {
  it('takes only the values each kind can hold', () => {
    expect(validValue('live', 'chosen')).toBe(true)
    expect(validValue('live', 'on')).toBe(false)
    expect(validValue('memberImport', 'chosen')).toBe(false)
    expect(validValue('memberImport', 'on')).toBe(true)
  })

  it('reads a stored row safely, dropping what does not fit', () => {
    expect(parseStored('live', '{"value":"chosen","events":["a","a","b",3]}')).toEqual({ value: 'chosen', events: ['a', 'b'] })
    expect(parseStored('memberImport', '{"value":"off","events":["a"]}')).toEqual({ value: 'off', events: [] })
    expect(parseStored('memberImport', '{"value":"all"}')).toBeUndefined()
    expect(parseStored('memberImport', 'not json')).toBeUndefined()
    expect(valueOf('memberImport', true, undefined)).toEqual({ value: 'on', events: [] })
  })

  it('says each value in words', () => {
    expect(valueWords('on')).toBe('On')
    expect(valueWords('off')).toBe('Off')
    expect(valueWords('all')).toBe('All events')
    expect(valueWords('chosen', ['a'])).toBe('1 chosen event')
    expect(valueWords('chosen', ['a', 'b'])).toBe('2 chosen events')
  })

  it('has words and a group for each of the thirteen settings, two of them chosen per event and four of them the control room\'s pauses', () => {
    expect(SETTING_NAMES).toHaveLength(13)
    expect(SETTING_NAMES.filter((n) => SETTING_WORDS[n].group === 'Pauses')).toEqual(['paymentsPaused', 'scanPaused', 'formsPaused', 'signupsPaused'])
    for (const name of SETTING_NAMES) expect(SETTING_WORDS[name].label.length).toBeGreaterThan(0)
    expect(SETTING_NAMES.filter(isPerEvent)).toEqual(['eventDayCard', 'live'])
  })
})
