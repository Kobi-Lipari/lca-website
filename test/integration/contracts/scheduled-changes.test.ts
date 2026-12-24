// test/integration/contracts/scheduled-changes.test.ts
//
// Changes to a site setting set to happen later (scheduledChanges) on D1, through the real handlers:
// - while the switch is off, as it ships, none can be set or canceled, and one that is stored never takes effect;
// - with it on, only an LCA admin with the second sign-in step may set or cancel one: no sign-in, a member, the roles
//   that look only and an admin without the second step are each refused, and nothing is stored or logged;
// - one is refused with no reason, with only a day or only a time, for a time that is not one, has passed or is over a
//   year away, for chosen events, and for turning on a setting that is locked;
// - one that is set is stored and logged, listed by the control room with no person named, changes nothing before its
//   time, and counts from its time on every read; the tidying then writes it into the setting with its log line, once;
// - a cancel takes it away and is logged; with none waiting the answer is 404;
// - a change made by hand after one has come due is made on top of it.
// Every person and time here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts } from '../../../domain/contracts'
import { centralInstant, sendAtWords } from '../../../domain/mail/sendLater'
import { scheduleKey, storedTime } from '../../../domain/settings/scheduledChanges'
import {
  NO_SCHEDULE_WORDS, SCHEDULE_NEEDS_BOTH_WORDS, SCHEDULE_NEEDS_REASON_WORDS, SCHEDULE_NOT_THIS_VALUE_WORDS, SCHEDULE_TOO_FAR_WORDS, SITE_SETTING_ACTION,
  onRequestDelete as settingsDelete, onRequestGet as settingsGet, onRequestPatch as settingsPatch,
} from '../../../functions/api/admin/site-settings'
import { loadControls } from '../../../functions/utils/admin/controlRoom'
import { ON_SCHEDULE, applyDueSchedules } from '../../../functions/utils/admin/scheduledChanges'
import { clearSiteSettingsCache, emailPaused, readSiteSettings, settingKey } from '../../../functions/utils/siteSettingsRead'
import { seedAdmin, seedMember } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

const flags = vi.hoisted(() => ({ schedules: true, pauses: false }))
vi.mock('../../../functions/utils/admin/controlRoomSwitch', () => ({
  CONTROL_ROOM_ON: true,
  JOB_RUNS_ON: false,
  WELLNESS_VIEW_ON: false,
  get PAUSES_ON() {
    return flags.pauses
  },
  get SCHEDULED_CHANGES_ON() {
    return flags.schedules
  },
}))

type Level = 'aal1' | 'aal2'
/** A day about a month from now, and 6:00 PM Central on it. */
const DAY = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10)
const NEXT_DAY = new Date(Date.now() + 31 * 86_400_000).toISOString().slice(0, 10)
const TIME = '18:00'
const instant = centralInstant(DAY, TIME, Date.now())
if (!instant.ok) throw new Error('the made-up time could not be read')
const AT = instant.ms
const AT_STORED = storedTime(AT)
const WHEN = sendAtWords(instant.sendAt)!.when

const schedule = (as: string | undefined, body: Record<string, unknown>, aal: Level = 'aal2') =>
  invoke(settingsPatch, { method: 'PATCH', as, aal, body: { name: 'emailPaused', value: 'on', reason: 'A made-up reason', day: DAY, time: TIME, ...body } })
const cancel = (as: string | undefined, name = 'emailPaused', aal: Level = 'aal2') => invoke(settingsDelete, { method: 'DELETE', as, aal, body: { name } })
const row = async (key: string) => (await env.DB.prepare('SELECT value, updated_by, updated_at FROM site_settings WHERE key = ?').bind(key).first<{ value: string; updated_by: string | null; updated_at: string }>()) ?? null
const logRows = async () => (await env.DB.prepare('SELECT actor_id, detail, created_at FROM admin_audit_log WHERE action = ? ORDER BY rowid').bind(SITE_SETTING_ACTION).all<{ actor_id: string | null; detail: string; created_at: string }>()).results
const words = async (answer: Awaited<ReturnType<typeof invoke>>) => (await answer.json<{ error: string }>()).error
const count = async () => (await env.DB.prepare('SELECT COUNT(*) AS n FROM site_settings').first<{ n: number }>())!.n

beforeEach(async () => {
  resetHarness()
  flags.schedules = true
  flags.pauses = false
  await env.DB.prepare('DELETE FROM site_settings').run()
  await env.DB.prepare('DELETE FROM admin_audit_log').run()
  clearSiteSettingsCache()
})

describe('while the switch is off, as it ships', () => {
  it('none can be set or canceled, and one that is stored never takes effect', async () => {
    flags.schedules = false
    const admin = await seedAdmin()
    expect((await schedule(admin, {})).status).toBe(409)
    expect((await cancel(admin)).status).toBe(409)
    expect(await count()).toBe(0)
    expect(await logRows()).toEqual([])
    await env.DB.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?)').bind(scheduleKey('emailPaused'), JSON.stringify({ value: 'on', ms: 1000, reason: 'Made up', byId: null })).run()
    clearSiteSettingsCache()
    expect(await emailPaused(env.DB)).toBe(false)
    expect(await applyDueSchedules(env.DB)).toBe(0)
    expect(await row(settingKey('emailPaused'))).toBeNull()
    expect((await loadControls(env.DB)).scheduled).toEqual([])
    expect((await loadControls(env.DB)).schedulable).toEqual([])
  })
})

describe('who may set or cancel one', () => {
  it('refuses everyone but an LCA admin with the second sign-in step, and nothing is stored or logged', async () => {
    const admin = await seedAdmin()
    expect((await schedule(undefined, {})).status).toBe(401)
    expect((await cancel(undefined)).status).toBe(401)
    for (const role of ['member', 'tournament_director', 'lca_observer', 'lca_officer']) {
      const who = await seedMember({ role })
      expect((await schedule(who, {})).status, role).toBe(403)
      expect((await cancel(who)).status, role).toBe(403)
    }
    expect((await schedule(admin, {}, 'aal1')).status).toBe(403)
    expect((await cancel(admin, 'emailPaused', 'aal1')).status).toBe(403)
    expect(await count()).toBe(0)
    expect(await logRows()).toEqual([])
  })

  it('refuses one with no reason, half a time, a time that is not one or has passed or is too far, chosen events, and a locked setting', async () => {
    const admin = await seedAdmin()
    const refused = async (body: Record<string, unknown>, status: number, error?: string) => {
      const answer = await schedule(admin, body)
      expect(answer.status, JSON.stringify(body)).toBe(status)
      if (error) expect(await words(answer)).toBe(error)
    }
    await refused({ name: 'feedStaleNote', value: 'off', reason: '   ' }, 400, SCHEDULE_NEEDS_REASON_WORDS)
    await refused({ name: 'feedStaleNote', value: 'off', reason: undefined }, 400, SCHEDULE_NEEDS_REASON_WORDS)
    await refused({ reason: undefined }, 400)
    await refused({ time: undefined }, 400, SCHEDULE_NEEDS_BOTH_WORDS)
    await refused({ day: undefined }, 400, SCHEDULE_NEEDS_BOTH_WORDS)
    await refused({ day: `${DAY.slice(0, 4)}-02-30` }, 400)
    await refused({ time: '25:00' }, 400)
    await refused({ day: 'next Friday' }, 400)
    await refused({ day: '2020-01-03' }, 400)
    await refused({ day: '2199-01-03' }, 400, SCHEDULE_TOO_FAR_WORDS)
    await refused({ name: 'live', value: 'chosen', events: ['x'] }, 400)
    await refused({ name: 'eventDayCard', value: 'on' }, 400)
    await refused({ name: 'emailPaused', value: 'all' }, 400)
    // Instagram cannot be turned on here until its keys are set, now or later; turning it off later is fine.
    await refused({ name: 'instagram', value: 'on' }, 409)
    // The control room's pauses are locked while they are not on this site.
    await refused({ name: 'paymentsPaused', value: 'on' }, 409)
    expect(await count()).toBe(0)
    expect(await logRows()).toEqual([])
    expect(SCHEDULE_NOT_THIS_VALUE_WORDS.length).toBeGreaterThan(0)
  })
})

describe('a change set to happen later', () => {
  it('is stored and logged, listed with no person, changes nothing before its time, and counts from its time on', async () => {
    const admin = await seedMember({ role: 'lca_admin', fullName: 'Madeup Adminname' })
    await expectContract(await schedule(admin, { reason: '  Holiday break.  ' }), contracts['admin/site-settings'].PATCH.response)

    expect(JSON.parse((await row(scheduleKey('emailPaused')))!.value)).toEqual({ value: 'on', ms: AT, reason: 'Holiday break.', byId: admin })
    expect(await row(settingKey('emailPaused'))).toBeNull()
    const log = await logRows()
    expect(log).toHaveLength(1)
    expect(log[0].actor_id).toBe(admin)
    expect(JSON.parse(log[0].detail)).toEqual({ setting: 'emailPaused', from: 'Off', to: `On, set for ${WHEN}`, events: [], reason: 'Holiday break.' })

    const controls = await loadControls(env.DB)
    expect(controls.scheduled).toEqual([{ name: 'emailPaused', label: 'Pause all newsletter and group email', to: 'On', at: AT_STORED, when: WHEN }])
    expect(controls.schedulable.map((s) => s.name)).toContain('emailPaused')
    expect(controls.schedulable.map((s) => s.name)).not.toContain('paymentsPaused')
    expect(controls.schedulable.find((s) => s.name === 'live')!.values.map((v) => v.value)).toEqual(['off', 'all'])
    expect(JSON.stringify(controls)).not.toContain('Adminname')

    // Before its time nothing has changed; from its time on, every read counts it, with nothing yet written.
    clearSiteSettingsCache()
    expect(await emailPaused(env.DB)).toBe(false)
    expect((await readSiteSettings(env.DB, AT - 1)).stored.emailPaused).toBeUndefined()
    clearSiteSettingsCache()
    const after = await readSiteSettings(env.DB, AT)
    expect(after.stored.emailPaused).toEqual({ value: 'on', events: [] })
    expect(after.changed.emailPaused).toEqual({ at: AT_STORED, byId: admin })
    expect(after.waiting).toBeUndefined()
    // The same holds from the copy an isolate keeps: the time is checked on each read, not only when the rows are read.
    clearSiteSettingsCache()
    await readSiteSettings(env.DB, AT - 10_000)
    expect((await readSiteSettings(env.DB, AT + 5_000)).stored.emailPaused).toEqual({ value: 'on', events: [] })
  })

  it('the tidying writes it into the setting with its log line, under who set it, once', async () => {
    const admin = await seedAdmin()
    await schedule(admin, { reason: 'Holiday break.' })
    expect(await applyDueSchedules(env.DB, AT - 60_000)).toBe(0)
    expect(await applyDueSchedules(env.DB, AT + 60_000)).toBe(1)
    expect(await row(scheduleKey('emailPaused'))).toBeNull()
    const kept = (await row(settingKey('emailPaused')))!
    expect(JSON.parse(kept.value)).toEqual({ value: 'on', events: [] })
    expect(kept).toMatchObject({ updated_by: admin, updated_at: AT_STORED })
    const log = await logRows()
    expect(log).toHaveLength(2)
    expect(log[1]).toMatchObject({ actor_id: admin, created_at: AT_STORED })
    expect(JSON.parse(log[1].detail)).toEqual({ setting: 'emailPaused', from: 'Off', to: 'On', events: [], reason: `${ON_SCHEDULE}: Holiday break.`, scheduled: true })
    expect(await applyDueSchedules(env.DB, AT + 120_000)).toBe(0)
    expect(await logRows()).toHaveLength(2)
    expect(await emailPaused(env.DB)).toBe(true)
  })

  it('is still written when the person who set it is gone, under no name', async () => {
    await env.DB.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?)').bind(scheduleKey('feedStaleNote'), JSON.stringify({ value: 'off', ms: 1000, reason: 'Made up', byId: 'nobody-by-this-id' })).run()
    expect(await applyDueSchedules(env.DB)).toBe(1)
    expect((await row(settingKey('feedStaleNote')))!.updated_by).toBeNull()
    expect((await logRows()).map((l) => l.actor_id)).toEqual([null])
  })

  it('setting another for the same setting replaces the first', async () => {
    const admin = await seedAdmin()
    await schedule(admin, {})
    expect((await schedule(admin, { value: 'off', day: NEXT_DAY, reason: 'A second made-up reason' })).status).toBe(200)
    expect(JSON.parse((await row(scheduleKey('emailPaused')))!.value)).toMatchObject({ value: 'off', reason: 'A second made-up reason' })
    expect((await loadControls(env.DB)).scheduled).toHaveLength(1)
  })

  it('a cancel takes it away and is logged; with none waiting the answer is 404', async () => {
    const admin = await seedAdmin()
    expect((await cancel(admin)).status).toBe(404)
    await schedule(admin, {})
    await expectContract(await cancel(admin), contracts['admin/site-settings'].DELETE.response)
    expect(await row(scheduleKey('emailPaused'))).toBeNull()
    const log = await logRows()
    expect(JSON.parse(log[log.length - 1].detail)).toEqual({ setting: 'emailPaused', from: 'On, set for later', to: 'canceled', events: [], reason: null })
    const again = await cancel(admin)
    expect(again.status).toBe(404)
    expect(await words(again)).toBe(NO_SCHEDULE_WORDS)
    clearSiteSettingsCache()
    expect((await readSiteSettings(env.DB, AT + 1)).stored.emailPaused).toBeUndefined()
  })

  it('opening Site settings tidies what has come due, and a change by hand is made on top of it', async () => {
    const admin = await seedAdmin()
    await env.DB.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?)').bind(scheduleKey('emailPaused'), JSON.stringify({ value: 'on', ms: Date.now() - 60_000, reason: 'Made up', byId: admin })).run()
    clearSiteSettingsCache()
    const page = await expectContract(await invoke(settingsGet, { as: admin }), contracts['admin/site-settings'].GET.response)
    expect(page.settings.find((s) => s.name === 'emailPaused')).toMatchObject({ value: 'on', on: true })
    expect(await row(scheduleKey('emailPaused'))).toBeNull()

    expect((await invoke(settingsPatch, { method: 'PATCH', as: admin, body: { name: 'emailPaused', value: 'off' } })).status).toBe(200)
    expect(await emailPaused(env.DB)).toBe(false)
    expect((await logRows()).map((l) => JSON.parse(l.detail)).map((d) => [d.from, d.to])).toEqual([['Off', 'On'], ['On', 'Off']])
  })

  it('a pause can be set for later once the pauses are on this site', async () => {
    flags.pauses = true
    const admin = await seedAdmin()
    expect((await schedule(admin, { name: 'paymentsPaused', value: 'on' })).status).toBe(200)
    expect((await loadControls(env.DB)).schedulable.map((s) => s.name)).toContain('paymentsPaused')
  })
})
