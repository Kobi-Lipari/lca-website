// test/integration/contracts/site-settings.test.ts
//
// Admin's Site settings page (siteSettings) through the real handlers, on the D1 database every integration test
// builds from the migrations: GET and PATCH /api/admin/site-settings and GET /api/site-settings, each to its contract,
// and the server paths the settings guard. SITE_SETTINGS_ON and EVENT_DAY_CARD_ON are read through getters on the
// mocked functions/utils/siteSettingsSwitch, set before every case; TD_CONSOLE_ON keeps its shipped value. Every name,
// address and event here is made up.
//
// It holds:
// - with the switch unset, all three answer 404 and the guarded paths answer as before;
// - only an LCA admin with the second sign-in step reads or changes a setting;
// - every setting starts at the value the site runs with today, and nothing is stored until someone changes one;
// - a change is checked (its value, its events, a reason to pause email, a setting that is locked) and written with
//   its log row; the same value again writes nothing;
// - the guarded paths follow a change: a pause holds group email and refuses a new send, the past member import and
//   the feed's out-of-date note answer 404 once turned off.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts } from '../../../domain/contracts'
import { SETTING_NAMES, isPause } from '../../../domain/settings/siteSettings'
import {
  CHOOSE_EVENTS_WORDS,
  PAUSE_REASON_WORDS,
  SITE_SETTING_ACTION,
  UNKNOWN_EVENT_WORDS,
  onRequestGet as adminGet,
  onRequestPatch as adminPatch,
} from '../../../functions/api/admin/site-settings'
import { onRequestPost as campaignsPost } from '../../../functions/api/admin/campaigns'
import { onRequestPost as importPost } from '../../../functions/api/admin/members/import'
import { onRequestPost as feedStalePost } from '../../../functions/api/feed-stale-report'
import { onRequestGet as publicGet } from '../../../functions/api/site-settings'
import { processCampaign, sweepPendingCampaigns, type CampaignEnv } from '../../../functions/utils/admin/campaigns'
import { EMAIL_PAUSED_WORDS, clearSiteSettingsCache, lockedReason, readSiteSettings, settingOn } from '../../../functions/utils/siteSettings'
import { seedAdmin, seedMember, seedTournament } from '../factories'
import { emailOutbox, expectContract, invoke, resetHarness } from '../harness'

const flags = vi.hoisted(() => ({ settingsOn: true, cardOn: false }))
vi.mock('../../../functions/utils/siteSettingsSwitch', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../functions/utils/siteSettingsSwitch')>()
  return {
    ...real,
    get SITE_SETTINGS_ON() {
      return flags.settingsOn
    },
    get EVENT_DAY_CARD_ON() {
      return flags.cardOn
    },
  }
})

const GET_RESPONSE = contracts['admin/site-settings'].GET.response
const PATCH_RESPONSE = contracts['admin/site-settings'].PATCH.response
const PUBLIC_RESPONSE = contracts['site-settings'].GET.response

const change = (as: string, body: Record<string, unknown>, aal: 'aal1' | 'aal2' = 'aal2') =>
  invoke(adminPatch, { method: 'PATCH', as, aal, body })

const logRows = async () =>
  (await env.DB.prepare('SELECT COUNT(*) AS n FROM admin_audit_log WHERE action = ?').bind(SITE_SETTING_ACTION).first<{ n: number }>())!.n
const storedRows = async () =>
  (await env.DB.prepare("SELECT COUNT(*) AS n FROM site_settings WHERE key LIKE 'setting.%'").first<{ n: number }>())!.n

let seq = 0
const address = () => `sample-${++seq}-${crypto.randomUUID().slice(0, 6)}@example.org`

beforeEach(async () => {
  resetHarness()
  flags.settingsOn = true
  flags.cardOn = false
  clearSiteSettingsCache()
  await env.DB.prepare("DELETE FROM site_settings WHERE key LIKE 'setting.%'").run()
  await env.DB.prepare('DELETE FROM admin_audit_log WHERE action = ?').bind(SITE_SETTING_ACTION).run()
})

describe('while the page is off', () => {
  it('answers 404 to all three, before anything else', async () => {
    flags.settingsOn = false
    const admin = await seedAdmin()
    expect((await invoke(adminGet, { as: admin })).status).toBe(404)
    expect((await invoke(adminGet, {})).status).toBe(404)
    expect((await change(admin, { name: 'emailPaused', value: 'on', reason: 'A sample reason' })).status).toBe(404)
    expect((await invoke(publicGet, {})).status).toBe(404)
    expect(await storedRows()).toBe(0)
  })

  it('reads no stored setting, so a row left behind changes nothing', async () => {
    await env.DB.prepare("INSERT INTO site_settings (key, value) VALUES ('setting.memberImport', '{\"value\":\"off\",\"events\":[]}')").run()
    flags.settingsOn = false
    clearSiteSettingsCache()
    expect(await settingOn(env.DB, 'memberImport')).toBe(true)
    expect((await readSiteSettings(env.DB)).fromDatabase).toBe(false)
  })
})

describe('who may read and change the settings', () => {
  it('refuses anyone signed out, a member, and an admin without the second sign-in step', async () => {
    const admin = await seedAdmin()
    const member = await seedMember()
    expect((await invoke(adminGet, {})).status).toBe(401)
    expect((await invoke(adminGet, { as: member })).status).toBe(403)
    expect((await invoke(adminGet, { as: admin, aal: 'aal1' })).status).toBe(403)
    expect((await change(member, { name: 'memberImport', value: 'off' })).status).toBe(403)
    expect((await change(admin, { name: 'memberImport', value: 'off' }, 'aal1')).status).toBe(403)
    expect(await storedRows()).toBe(0)
    expect(await logRows()).toBe(0)
  })
})

describe('GET /api/admin/site-settings', () => {
  it('shows all eleven settings at the values the site runs with today, nobody having changed one', async () => {
    flags.cardOn = true
    const admin = await seedAdmin()
    const body = await expectContract(await invoke(adminGet, { as: admin }), GET_RESPONSE)
    // The control room's pauses are listed only once they are on this site (sitePauses, off).
    expect(body.settings.map((s) => s.name)).toEqual(SETTING_NAMES.filter((n) => !isPause(n)))
    expect(body.settings).toHaveLength(11)
    const values = Object.fromEntries(body.settings.map((s) => [s.name, s.value]))
    expect(values).toEqual({
      emailPaused: 'off', rosterShortNames: 'off', repEvents: 'off', tournamentResults: 'off', eventDayCard: 'all',
      live: 'off', memberImport: 'on', feedStaleNote: 'on', instagram: 'off', seatSecondStep: 'off', joinAndEnter: 'off',
    })
    for (const s of body.settings) {
      expect(s.changedAt, s.name).toBeNull()
      expect(s.changedBy, s.name).toBeNull()
    }
    expect(body.log).toEqual([])
    expect(await storedRows()).toBe(0)
  })

  it('shows the live pages locked, and the event-day card while its build switch is off, with the reason', async () => {
    const admin = await seedAdmin()
    const body = await expectContract(await invoke(adminGet, { as: admin }), GET_RESPONSE)
    const live = body.settings.find((s) => s.name === 'live')!
    const card = body.settings.find((s) => s.name === 'eventDayCard')!
    expect(live.locked).toBe(lockedReason('live'))
    expect(live.locked).toMatch(/round publishing turned on first/)
    expect(card.locked).toMatch(/event-day card/)
    expect(body.settings.find((s) => s.name === 'memberImport')!.locked).toBeNull()
    expect(body.settings.find((s) => s.name === 'emailPaused')!.locked).toBeNull()
  })

  it('lists today\'s events and those to come to choose from', async () => {
    const admin = await seedAdmin()
    const soon = await seedTournament({ name: 'Sample Open', date: '2099-03-01' })
    const past = await seedTournament({ name: 'Sample Past', date: '2020-03-01' })
    const body = await expectContract(await invoke(adminGet, { as: admin }), GET_RESPONSE)
    const ids = body.events.map((e) => e.id)
    expect(ids).toContain(soon)
    expect(ids).not.toContain(past)
  })
})

describe('PATCH /api/admin/site-settings', () => {
  it('turns a setting off and writes the change with its log row', async () => {
    const admin = await seedMember({ role: 'lca_admin', fullName: 'Sample Admin' })
    const body = await expectContract(await change(admin, { name: 'memberImport', value: 'off', reason: 'Sample reason' }), PATCH_RESPONSE)
    const row = body.settings.find((s) => s.name === 'memberImport')!
    expect(row.value).toBe('off')
    expect(row.on).toBe(false)
    expect(row.changedBy).toBe('Sample Admin')
    expect(body.log).toHaveLength(1)
    expect(body.log[0]).toMatchObject({ by: 'Sample Admin', name: 'memberImport', from: 'On', to: 'Off', reason: 'Sample reason' })
    expect(await logRows()).toBe(1)
    const logged = await env.DB.prepare('SELECT actor_id, target_label FROM admin_audit_log WHERE action = ?').bind(SITE_SETTING_ACTION).first<{ actor_id: string; target_label: string }>()
    expect(logged).toEqual({ actor_id: admin, target_label: row.label })
  })

  it('writes nothing when the value is the one the setting already has', async () => {
    const admin = await seedAdmin()
    await expectContract(await change(admin, { name: 'memberImport', value: 'on' }), PATCH_RESPONSE)
    expect(await storedRows()).toBe(0)
    expect(await logRows()).toBe(0)
    await change(admin, { name: 'memberImport', value: 'off' })
    await change(admin, { name: 'memberImport', value: 'off' })
    expect(await logRows()).toBe(1)
  })

  it('refuses a value the setting cannot hold, and a setting it does not know', async () => {
    const admin = await seedAdmin()
    expect((await change(admin, { name: 'memberImport', value: 'chosen', events: ['x'] })).status).toBe(400)
    expect((await change(admin, { name: 'live', value: 'on' })).status).toBe(400)
    expect((await change(admin, { name: 'somethingElse', value: 'on' })).status).toBe(400)
    expect(await logRows()).toBe(0)
  })

  it('asks for a reason to pause email, and none to turn sends back on', async () => {
    const admin = await seedAdmin()
    const refused = await change(admin, { name: 'emailPaused', value: 'on', reason: '   ' })
    expect(refused.status).toBe(400)
    expect((await refused.json<{ error: string }>()).error).toBe(PAUSE_REASON_WORDS)
    expect((await change(admin, { name: 'emailPaused', value: 'on', reason: 'Sample reason' })).status).toBe(200)
    expect((await change(admin, { name: 'emailPaused', value: 'off' })).status).toBe(200)
    expect(await logRows()).toBe(2)
  })

  it('lets short names on rosters be turned on and off, now that its build switch is on', async () => {
    const admin = await seedAdmin()
    expect((await change(admin, { name: 'rosterShortNames', value: 'on' })).status).toBe(200)
    expect((await change(admin, { name: 'rosterShortNames', value: 'off' })).status).toBe(200)
  })

  it('refuses to turn on a setting that is locked, and lets it be turned off', async () => {
    const admin = await seedAdmin()
    const live = await change(admin, { name: 'live', value: 'all' })
    expect(live.status).toBe(409)
    expect((await live.json<{ error: string }>()).error).toBe(lockedReason('live'))
    expect((await change(admin, { name: 'repEvents', value: 'on' })).status).toBe(409)
    expect((await change(admin, { name: 'instagram', value: 'on' })).status).toBe(409)
    expect((await change(admin, { name: 'eventDayCard', value: 'all' })).status).toBe(409)
    expect(await logRows()).toBe(0)
    expect((await change(admin, { name: 'live', value: 'off' })).status).toBe(200)
  })

  it('takes chosen events only when each one exists', async () => {
    flags.cardOn = true
    const admin = await seedAdmin()
    const event = await seedTournament({ name: 'Sample Open', date: '2099-03-01' })
    const none = await change(admin, { name: 'eventDayCard', value: 'chosen', events: [] })
    expect((await none.json<{ error: string }>()).error).toBe(CHOOSE_EVENTS_WORDS)
    const unknown = await change(admin, { name: 'eventDayCard', value: 'chosen', events: [event, 'no-such-event'] })
    expect((await unknown.json<{ error: string }>()).error).toBe(UNKNOWN_EVENT_WORDS)
    const body = await expectContract(await change(admin, { name: 'eventDayCard', value: 'chosen', events: [event] }), PATCH_RESPONSE)
    expect(body.settings.find((s) => s.name === 'eventDayCard')).toMatchObject({ value: 'chosen', events: [event], on: true })
    expect(body.log[0]).toMatchObject({ from: 'All events', to: '1 chosen event' })
    const pub = await expectContract(await invoke(publicGet, {}), PUBLIC_RESPONSE)
    expect(pub.eventDayCard).toEqual({ value: 'chosen', events: [event] })
  })
})

describe('GET /api/site-settings', () => {
  it('answers what the pages need, as the site runs today', async () => {
    flags.cardOn = true
    const body = await expectContract(await invoke(publicGet, {}), PUBLIC_RESPONSE)
    expect(body).toEqual({
      repEvents: false, memberImport: true, feedStaleNote: true, instagram: false, tournamentResults: false,
      eventDayCard: { value: 'all', events: [] }, live: { value: 'off', events: [] },
      // With governanceTidy on, no next annual meeting set: null (test/integration/contracts/next-meeting.test.ts holds the rest).
      nextMeeting: null,
    })
  })

  it('follows a change', async () => {
    const admin = await seedAdmin()
    await change(admin, { name: 'feedStaleNote', value: 'off' })
    const body = await expectContract(await invoke(publicGet, {}), PUBLIC_RESPONSE)
    expect(body.feedStaleNote).toBe(false)
  })

  it('keeps the Results button off until an admin turns it on, then follows the change', async () => {
    const admin = await seedAdmin()
    expect((await expectContract(await invoke(publicGet, {}), PUBLIC_RESPONSE)).tournamentResults).toBe(false)
    const turned = await expectContract(await change(admin, { name: 'tournamentResults', value: 'on' }), PATCH_RESPONSE)
    expect(turned.settings.find((s) => s.name === 'tournamentResults')).toMatchObject({ value: 'on', on: true, locked: null })
    expect((await expectContract(await invoke(publicGet, {}), PUBLIC_RESPONSE)).tournamentResults).toBe(true)
  })
})

describe('the server follows the settings', () => {
  async function stageCampaign(id: string): Promise<string[]> {
    const members = [await seedMember({ email: address() }), await seedMember({ email: address() })]
    await env.DB.prepare(
      `INSERT INTO email_campaigns (id, subject, body_html, filter_json, total_recipients) VALUES (?, 'Sample subject', '<p>Sample</p>', '{}', ?)`,
    ).bind(id, members.length).run()
    for (const m of members) {
      const row = await env.DB.prepare('SELECT email FROM members WHERE id = ?').bind(m).first<{ email: string }>()
      await env.DB.prepare('INSERT INTO email_campaign_recipients (id, campaign_id, member_id, email) VALUES (?, ?, ?, ?)')
        .bind(`rcpt-${id}-${m}`, id, m, row!.email).run()
    }
    return members
  }

  it('holds group email while paused, refuses a new send, and sends once turned back on', async () => {
    const admin = await seedAdmin()
    await stageCampaign('campaign-paused')
    await change(admin, { name: 'emailPaused', value: 'on', reason: 'Sample reason' })

    const refused = await invoke(campaignsPost, { as: admin, method: 'POST', body: { subject: 'Hello', bodyHtml: '<p>Hi</p>', filter: { all: true } } })
    expect(refused.status).toBe(409)
    expect((await refused.json<{ error: string }>()).error).toBe(EMAIL_PAUSED_WORDS)

    const held = await processCampaign(env as unknown as CampaignEnv, 'campaign-paused')
    expect(held).toEqual({ sent: 0, failed: 0, remaining: 2, done: false })
    expect(await sweepPendingCampaigns(env as unknown as CampaignEnv)).toEqual({ campaignsTouched: 0, sent: 0, failed: 0 })
    expect(emailOutbox).toHaveLength(0)
    const pending = await env.DB.prepare("SELECT COUNT(*) AS n FROM email_campaign_recipients WHERE campaign_id = 'campaign-paused' AND status = 'pending'").first<{ n: number }>()
    expect(pending!.n).toBe(2)

    await change(admin, { name: 'emailPaused', value: 'off' })
    const sent = await processCampaign(env as unknown as CampaignEnv, 'campaign-paused')
    expect(sent.sent).toBe(2)
  })

  it('answers 404 to the past member import once it is turned off', async () => {
    const admin = await seedAdmin()
    await change(admin, { name: 'memberImport', value: 'off' })
    const res = await invoke(importPost, { method: 'POST', as: admin, body: { runId: crypto.randomUUID(), addresses: [address()] } })
    expect(res.status).toBe(404)
  })

  it('answers 404 to the feed\'s out-of-date note once it is turned off', async () => {
    const admin = await seedAdmin()
    // On, a body it cannot take is refused for the body; off, the address is not there.
    expect((await invoke(feedStalePost, { method: 'POST', body: {} })).status).toBe(400)
    await change(admin, { name: 'feedStaleNote', value: 'off' })
    expect((await invoke(feedStalePost, { method: 'POST', body: { feed: 'facebook' } })).status).toBe(404)
  })

  it('runs every setting as its build switch says when the settings cannot be read', async () => {
    const admin = await seedAdmin()
    await change(admin, { name: 'memberImport', value: 'off' })
    clearSiteSettingsCache()
    const broken = { prepare: () => { throw new Error('sample fault') } } as unknown as D1Database
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await settingOn(broken, 'memberImport')).toBe(true)
    expect(await settingOn(broken, 'emailPaused')).toBe(false)
    quiet.mockRestore()
    clearSiteSettingsCache()
  })
})
