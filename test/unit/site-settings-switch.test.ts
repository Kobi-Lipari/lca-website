// test/unit/site-settings-switch.test.ts
//
// siteSettings, Admin's Site settings page, has a server half, SITE_SETTINGS_ON in
// functions/utils/siteSettingsSwitch.ts, beside the server's copies of eventDayCard and tdConsole, which the settings
// read to lock the event-day card and the live pages. Each is held equal to its switch here: as the modules export
// them, and as each file writes its value, once. The constants' file imports nothing. While SITE_SETTINGS_ON is
// unset the server reads no setting, so every setting runs as its build switch says.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Since the switch-on, siteSettings and SITE_SETTINGS_ON are both on. The cases under "with the page off" turn both
// off through getters on the mocked modules, as the server and the site read them at each call; every other case reads
// the values as written.
const held = vi.hoisted(() => ({ off: false }))
vi.mock('../../functions/utils/siteSettingsSwitch', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/siteSettingsSwitch')>()
  return {
    ...real,
    get SITE_SETTINGS_ON() {
      return held.off ? false : real.SITE_SETTINGS_ON
    },
  }
})
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  const on = real.FEATURES.siteSettings
  return {
    ...real,
    FEATURES: Object.defineProperty({ ...real.FEATURES }, 'siteSettings', { get: () => (held.off ? false : on), enumerable: true }),
  }
})

import { FEATURES } from '@/lib/features'
import { EVENT_DAY_CARD_ON, GOVERNANCE_TIDY_ON, SITE_PHOTOS_ON, SITE_SETTINGS_ON, SPONSORS_ON, TD_CONSOLE_ON } from '../../functions/utils/siteSettingsSwitch'
import { buildSwitch, readSiteSettings, settingOn, settingOnFor, settingsApply } from '../../functions/utils/siteSettings'
import { SETTING_NAMES, defaultValue } from '../../domain/settings/siteSettings'
import { isSiteSettingsAnswer, resultsButtonOn, siteEventOn, siteSwitchOn } from '@/lib/siteSettings'

const ROOT = join(__dirname, '../..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')

function switchWritten(name: string): boolean {
  const found = [...read('src/lib/features.ts').matchAll(new RegExp(`^\\s*${name}:\\s*(true|false),`, 'gm'))]
  expect(found, `${name} is set once in src/lib/features.ts`).toHaveLength(1)
  return found[0][1] === 'true'
}

function constantWritten(name: string): boolean {
  const found = [...read('functions/utils/siteSettingsSwitch.ts').matchAll(new RegExp(`^export const ${name} = (true|false)$`, 'gm'))]
  expect(found, `${name} is set once`).toHaveLength(1)
  return found[0][1] === 'true'
}

const PAIRS = [
  { feature: 'siteSettings', constant: 'SITE_SETTINGS_ON', value: SITE_SETTINGS_ON },
  { feature: 'eventDayCard', constant: 'EVENT_DAY_CARD_ON', value: EVENT_DAY_CARD_ON },
  { feature: 'tdConsole', constant: 'TD_CONSOLE_ON', value: TD_CONSOLE_ON },
  { feature: 'governanceTidy', constant: 'GOVERNANCE_TIDY_ON', value: GOVERNANCE_TIDY_ON },
  { feature: 'sponsors', constant: 'SPONSORS_ON', value: SPONSORS_ON },
  { feature: 'sitePhotos', constant: 'SITE_PHOTOS_ON', value: SITE_PHOTOS_ON },
] as const

describe('the server halves follow their switches', () => {
  for (const pair of PAIRS) {
    it(`${pair.constant} follows ${pair.feature}`, () => {
      expect(pair.value).toBe(FEATURES[pair.feature])
      expect(constantWritten(pair.constant)).toBe(switchWritten(pair.feature))
    })
  }

  it('turns the Site settings page on, in the site and on the server together', () => {
    expect(FEATURES.siteSettings).toBe(true)
    expect(SITE_SETTINGS_ON).toBe(true)
  })

  it('imports nothing in the constants file', () => {
    expect(read('functions/utils/siteSettingsSwitch.ts')).not.toMatch(/^import /m)
  })
})

describe('with the page off, the site runs as it does today', () => {
  const db = { prepare: vi.fn(() => { throw new Error('read the database') }) } as unknown as D1Database
  beforeEach(() => {
    held.off = true
  })
  afterEach(() => {
    held.off = false
  })

  it('has both halves off', () => {
    expect(FEATURES.siteSettings).toBe(false)
    expect(SITE_SETTINGS_ON).toBe(false)
  })

  it('reads nothing from the database', async () => {
    const settings = await readSiteSettings(db)
    expect(settings).toEqual({ fromDatabase: false, stored: {}, changed: {} })
    expect(await settingsApply(db)).toBe(false)
    expect((db as unknown as { prepare: ReturnType<typeof vi.fn> }).prepare).not.toHaveBeenCalled()
  })

  it('answers each switch as its build switch, and never pauses email', async () => {
    expect(await settingOn(db, 'emailPaused')).toBe(false)
    expect(await settingOn(db, 'rosterShortNames')).toBe(false) // starts off whatever its build switch says
    for (const name of ['repEvents', 'memberImport', 'feedStaleNote', 'instagram'] as const) {
      expect(await settingOn(db, name), name).toBe(buildSwitch(name))
    }
    for (const name of ['eventDayCard', 'live'] as const) {
      expect(await settingOnFor(db, name, 'any-event'), name).toBe(buildSwitch(name))
    }
  })

  it('starts every setting at the value the site runs with today', () => {
    const today = { emailPaused: 'off', rosterShortNames: 'off', repEvents: 'off', tournamentResults: 'off', eventDayCard: 'all', live: 'off', memberImport: 'on', feedStaleNote: 'on', instagram: 'off', paymentsPaused: 'off', scanPaused: 'off', formsPaused: 'off', signupsPaused: 'off', seatSecondStep: 'off', joinAndEnter: 'off' }
    expect(Object.fromEntries(SETTING_NAMES.map((n) => [n, defaultValue(n, buildSwitch(n))]))).toEqual(today)
  })

  it('draws the pages by their build switches alone', () => {
    expect(siteSwitchOn('memberImport', null)).toBe(FEATURES.memberImport)
    expect(siteSwitchOn('feedStaleNote', null)).toBe(FEATURES.feedStaleNote)
    expect(siteSwitchOn('instagram', null)).toBe(FEATURES.instagram)
    expect(siteSwitchOn('repEvents', null)).toBe(FEATURES.selfServeAdmin)
    expect(siteEventOn('live', 't1', null)).toBe(FEATURES.newLive)
    expect(siteEventOn('eventDayCard', null, null)).toBe(FEATURES.eventDayCard)
    // An answer that says otherwise is not read while the page is off.
    const off = { repEvents: false, memberImport: false, feedStaleNote: false, instagram: false, tournamentResults: false, eventDayCard: { value: 'off', events: [] }, live: { value: 'off', events: [] } }
    expect(siteSwitchOn('memberImport', off)).toBe(FEATURES.memberImport)
    expect(siteSwitchOn('feedStaleNote', off)).toBe(FEATURES.feedStaleNote)
  })
})

describe("the site's read of the settings", () => {
  const answer = {
    repEvents: true,
    memberImport: false,
    feedStaleNote: true,
    instagram: false,
    tournamentResults: false,
    eventDayCard: { value: 'chosen', events: ['t1'] },
    live: { value: 'off', events: [] },
  }

  it('takes an answer with the settings in it', () => {
    expect(isSiteSettingsAnswer(answer)).toBe(true)
  })

  it('counts any other answer as none, so each build switch stands', () => {
    expect(isSiteSettingsAnswer(null)).toBe(false)
    expect(isSiteSettingsAnswer('<!doctype html>')).toBe(false)
    expect(isSiteSettingsAnswer({ posts: [] })).toBe(false)
    expect(isSiteSettingsAnswer({ ...answer, instagram: 'yes' })).toBe(false)
    expect(isSiteSettingsAnswer({ ...answer, live: { value: 'all' } })).toBe(false)
    expect(isSiteSettingsAnswer({ ...answer, eventDayCard: null })).toBe(false)
  })

  it('shows the Results button only on an answer that says so: unread, unsaid or off all hide it', () => {
    expect(resultsButtonOn(null)).toBe(false)
    expect(resultsButtonOn(answer)).toBe(false)
    expect(resultsButtonOn({ ...answer, tournamentResults: true })).toBe(true)
    // An answer saved from before the setting existed has no word for it, and still counts as an answer.
    const { tournamentResults: _unsaid, ...older } = answer
    expect(isSiteSettingsAnswer(older)).toBe(true)
    expect(resultsButtonOn(older as typeof answer)).toBe(false)
  })
})
