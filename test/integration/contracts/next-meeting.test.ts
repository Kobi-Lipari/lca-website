// test/integration/contracts/next-meeting.test.ts
//
// The "Next annual meeting" setting (governanceTidy) through the real handlers, on the D1 database every integration
// test builds from the migrations: PUT /api/admin/site-settings/next-meeting, the page's read of it
// (GET /api/admin/site-settings) and the public read (GET /api/site-settings). SITE_SETTINGS_ON and GOVERNANCE_TIDY_ON
// are read through getters on the mocked functions/utils/siteSettingsSwitch. Every name and address here is made up.
//
// It holds:
// - with either switch unset, the route answers 404 and the public answer leaves the setting out;
// - only an LCA admin with the second sign-in step saves or clears it;
// - a value is checked (a real date, a real time, plain place, an https link within its limits) and nothing is kept
//   when it is refused;
// - a save writes the row of site_settings and one log row, the same value again writes none, Clear removes the row
//   and writes a log row, and the log the page shows names the setting;
// - the public answer carries the saved meeting, and null once cleared.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts } from '../../../domain/contracts'
import { SITE_SETTING_ACTION } from '../../../functions/api/admin/site-settings'
import { onRequestGet as adminGet } from '../../../functions/api/admin/site-settings'
import { onRequestPut } from '../../../functions/api/admin/site-settings/next-meeting'
import { onRequestGet as publicGet } from '../../../functions/api/site-settings'
import { clearSiteSettingsCache } from '../../../functions/utils/siteSettings'
import { seedAdmin, seedMember } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

const flags = vi.hoisted(() => ({ settingsOn: true, tidyOn: true }))
vi.mock('../../../functions/utils/siteSettingsSwitch', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../functions/utils/siteSettingsSwitch')>()
  return {
    ...real,
    get SITE_SETTINGS_ON() {
      return flags.settingsOn
    },
    get GOVERNANCE_TIDY_ON() {
      return flags.tidyOn
    },
  }
})

const PUT_RESPONSE = contracts['admin/site-settings/next-meeting'].PUT.response
const GET_RESPONSE = contracts['admin/site-settings'].GET.response
const PUBLIC_RESPONSE = contracts['site-settings'].GET.response

const save = (as: string | undefined, value: unknown, aal: 'aal1' | 'aal2' = 'aal2') =>
  invoke(onRequestPut, { method: 'PUT', as, aal, body: { value } })

const MEETING = { date: '2027-09-04', time: '10:00', place: 'A sample hall, Baton Rouge', link: 'https://example.org/join' }

const rows = async () =>
  (await env.DB.prepare("SELECT COUNT(*) AS n FROM site_settings WHERE key = 'setting.nextMeeting'").first<{ n: number }>())!.n
const logRows = async () =>
  (await env.DB.prepare('SELECT COUNT(*) AS n FROM admin_audit_log WHERE action = ?').bind(SITE_SETTING_ACTION).first<{ n: number }>())!.n

beforeEach(async () => {
  resetHarness()
  flags.settingsOn = true
  flags.tidyOn = true
  clearSiteSettingsCache()
  await env.DB.prepare("DELETE FROM site_settings WHERE key LIKE 'setting.%'").run()
  await env.DB.prepare('DELETE FROM admin_audit_log WHERE action = ?').bind(SITE_SETTING_ACTION).run()
})

describe('while a switch is off', () => {
  it('answers 404 to the route, whichever switch is unset, and writes nothing', async () => {
    const admin = await seedAdmin()
    flags.tidyOn = false
    expect((await save(admin, MEETING)).status).toBe(404)
    flags.tidyOn = true
    flags.settingsOn = false
    expect((await save(admin, MEETING)).status).toBe(404)
    expect(await rows()).toBe(0)
    expect(await logRows()).toBe(0)
  })

  it('leaves the setting out of both reads', async () => {
    const admin = await seedAdmin()
    await save(admin, MEETING)
    flags.tidyOn = false
    clearSiteSettingsCache()
    const page = await expectContract(await invoke(adminGet, { as: admin }), GET_RESPONSE)
    expect(page).not.toHaveProperty('nextMeeting')
    const pub = await expectContract(await invoke(publicGet, {}), PUBLIC_RESPONSE)
    expect(pub).not.toHaveProperty('nextMeeting')
  })
})

describe('who may save it', () => {
  it('refuses a visitor, a member and an admin without the second sign-in step', async () => {
    const admin = await seedAdmin()
    const member = await seedMember()
    expect((await save(undefined, MEETING)).status).toBe(401)
    expect((await save(member, MEETING)).status).toBe(403)
    expect([401, 403]).toContain((await save(admin, MEETING, 'aal1')).status)
    expect(await rows()).toBe(0)
  })
})

describe('what may be saved', () => {
  it.each([
    [{ ...MEETING, date: '2027-02-30' }],
    [{ ...MEETING, date: '' }],
    [{ ...MEETING, time: '25:61' }],
    [{ ...MEETING, place: '<script>alert(1)</script>' }],
    [{ ...MEETING, place: 'x'.repeat(121) }],
    [{ ...MEETING, link: 'http://example.org/join' }],
    [{ ...MEETING, link: 'https://example.org/a b' }],
    [{ ...MEETING, link: `https://example.org/${'a'.repeat(300)}` }],
  ])('refuses %j with 400 and keeps nothing', async (value) => {
    const admin = await seedAdmin()
    const answer = await save(admin, value)
    expect(answer.status).toBe(400)
    expect(await rows()).toBe(0)
    expect(await logRows()).toBe(0)
  })

  it('refuses a body with a field it does not know', async () => {
    const admin = await seedAdmin()
    expect((await save(admin, { ...MEETING, html: '<b>x</b>' })).status).toBe(400)
    expect(await rows()).toBe(0)
  })
})

describe('saving and clearing', () => {
  it('writes the row and one log row, shows it on the page, and does nothing for the same value again', async () => {
    const admin = await seedAdmin()
    const page = await expectContract(await save(admin, MEETING), PUT_RESPONSE)
    expect(page.nextMeeting?.value).toEqual(MEETING)
    expect(page.nextMeeting?.changedAt).toBeTruthy()
    expect(await rows()).toBe(1)
    expect(await logRows()).toBe(1)
    const row = page.log.find((l) => l.name === 'nextMeeting')
    expect(row).toMatchObject({ label: 'Next annual meeting', from: 'Not set' })
    expect(row?.to).toContain('Saturday, September 4, 2027, 10:00 AM Central')
    expect(row?.to).not.toContain('example.org')

    await save(admin, MEETING)
    expect(await logRows()).toBe(1)
  })

  it('changes the value in place, and Clear removes the row with a log row', async () => {
    const admin = await seedAdmin()
    await save(admin, MEETING)
    await save(admin, { ...MEETING, time: '' })
    expect(await rows()).toBe(1)
    expect(await logRows()).toBe(2)
    const cleared = await expectContract(await save(admin, null), PUT_RESPONSE)
    expect(cleared.nextMeeting?.value).toBeNull()
    expect(await rows()).toBe(0)
    expect(await logRows()).toBe(3)
    await save(admin, null)
    expect(await logRows()).toBe(3)
  })

  it('does not touch the eleven other settings', async () => {
    const admin = await seedAdmin()
    const page = await expectContract(await save(admin, MEETING), PUT_RESPONSE)
    expect(page.settings).toHaveLength(11)
    expect(page.settings.every((s) => s.changedAt === null)).toBe(true)
  })
})

describe('the public read', () => {
  it('carries the saved meeting and null once cleared, and nothing else of the setting', async () => {
    const admin = await seedAdmin()
    expect((await expectContract(await invoke(publicGet, {}), PUBLIC_RESPONSE)).nextMeeting).toBeNull()
    await save(admin, MEETING)
    clearSiteSettingsCache()
    expect((await expectContract(await invoke(publicGet, {}), PUBLIC_RESPONSE)).nextMeeting).toEqual(MEETING)
    await save(admin, null)
    expect((await expectContract(await invoke(publicGet, {}), PUBLIC_RESPONSE)).nextMeeting).toBeNull()
  })

  it('ignores a stored row that is not a meeting', async () => {
    await env.DB.prepare("INSERT INTO site_settings (key, value) VALUES ('setting.nextMeeting', '{\"date\":\"soon\"}')").run()
    expect((await expectContract(await invoke(publicGet, {}), PUBLIC_RESPONSE)).nextMeeting).toBeNull()
  })
})
