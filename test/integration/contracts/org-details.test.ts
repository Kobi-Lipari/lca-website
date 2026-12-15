// test/integration/contracts/org-details.test.ts
//
// The "Organization details" setting through the real handlers, on the D1 database every integration test builds from
// the migrations: PUT /api/admin/site-settings/org-details, the page's read of it (GET /api/admin/site-settings) and the
// public read (GET /api/site-settings). SITE_SETTINGS_ON is read through a getter on the mocked
// functions/utils/siteSettingsSwitch. Every name and address here is made up.
//
// It holds:
// - with SITE_SETTINGS_ON unset, the route answers 404 and writes nothing;
// - only an LCA admin with the second sign-in step saves or clears it;
// - a value is checked (plain words, a real-looking email and phone, an address within four lines) and nothing is kept
//   when it is refused;
// - a save writes the row of site_settings and one log row that names fields and never values; the same value again
//   writes none; Clear, and a value with every field empty, remove the row and write a log row;
// - the public answer carries the saved details, and null while none are set or once cleared.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts } from '../../../domain/contracts'
import { SITE_SETTING_ACTION, onRequestGet as adminGet } from '../../../functions/api/admin/site-settings'
import { onRequestPut } from '../../../functions/api/admin/site-settings/org-details'
import { onRequestGet as publicGet } from '../../../functions/api/site-settings'
import { clearSiteSettingsCache } from '../../../functions/utils/siteSettings'
import { seedAdmin, seedMember } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

const flags = vi.hoisted(() => ({ settingsOn: true }))
vi.mock('../../../functions/utils/siteSettingsSwitch', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../functions/utils/siteSettingsSwitch')>()
  return {
    ...real,
    get SITE_SETTINGS_ON() {
      return flags.settingsOn
    },
  }
})

const PUT_RESPONSE = contracts['admin/site-settings/org-details'].PUT.response
const GET_RESPONSE = contracts['admin/site-settings'].GET.response
const PUBLIC_RESPONSE = contracts['site-settings'].GET.response

const save = (as: string | undefined, value: unknown, aal: 'aal1' | 'aal2' = 'aal2') =>
  invoke(onRequestPut, { method: 'PUT', as, aal, body: { value } })

const DETAILS = {
  legalName: 'Sample Chess Association, Inc.',
  statusLine: 'A sample status line.',
  mailingAddress: '100 Sample Street\nBaton Rouge, LA 70801',
  contactEmail: 'info@example.org',
  phone: '(225) 555-0100',
}

const rows = async () =>
  (await env.DB.prepare("SELECT COUNT(*) AS n FROM site_settings WHERE key = 'setting.orgDetails'").first<{ n: number }>())!.n
const logRows = async () =>
  (await env.DB.prepare('SELECT COUNT(*) AS n FROM admin_audit_log WHERE action = ?').bind(SITE_SETTING_ACTION).first<{ n: number }>())!.n
const publicDetails = async () => {
  clearSiteSettingsCache()
  return (await expectContract(await invoke(publicGet, {}), PUBLIC_RESPONSE)).orgDetails
}

beforeEach(async () => {
  resetHarness()
  flags.settingsOn = true
  clearSiteSettingsCache()
  await env.DB.prepare("DELETE FROM site_settings WHERE key LIKE 'setting.%'").run()
  await env.DB.prepare('DELETE FROM admin_audit_log WHERE action = ?').bind(SITE_SETTING_ACTION).run()
})

describe('while the settings switch is off', () => {
  it('answers 404 to the route and writes nothing', async () => {
    const admin = await seedAdmin()
    flags.settingsOn = false
    expect((await save(admin, DETAILS)).status).toBe(404)
    expect(await rows()).toBe(0)
    expect(await logRows()).toBe(0)
  })
})

describe('who may save it', () => {
  it('refuses a visitor, a member and an admin without the second sign-in step', async () => {
    const admin = await seedAdmin()
    const member = await seedMember()
    expect((await save(undefined, DETAILS)).status).toBe(401)
    expect((await save(member, DETAILS)).status).toBe(403)
    expect([401, 403]).toContain((await save(admin, DETAILS, 'aal1')).status)
    expect(await rows()).toBe(0)
  })
})

describe('what may be saved', () => {
  it.each([
    [{ ...DETAILS, legalName: '<b>Name</b>' }],
    [{ ...DETAILS, legalName: 'x'.repeat(121) }],
    [{ ...DETAILS, statusLine: 'a\nb' }],
    [{ ...DETAILS, mailingAddress: '1\n2\n3\n4\n5' }],
    [{ ...DETAILS, contactEmail: 'not an email' }],
    [{ ...DETAILS, phone: 'call us' }],
  ])('refuses %j with 400 and keeps nothing', async (value) => {
    const admin = await seedAdmin()
    expect((await save(admin, value)).status).toBe(400)
    expect(await rows()).toBe(0)
    expect(await logRows()).toBe(0)
  })

  it('refuses a body with a field it does not know', async () => {
    const admin = await seedAdmin()
    expect((await save(admin, { ...DETAILS, html: '<b>x</b>' })).status).toBe(400)
    expect(await rows()).toBe(0)
  })

  it('accepts any one field alone', async () => {
    const admin = await seedAdmin()
    const page = await expectContract(await save(admin, { ...Object.fromEntries(Object.keys(DETAILS).map((k) => [k, ''])), contactEmail: 'info@example.org' }), PUT_RESPONSE)
    expect(page.orgDetails?.value?.contactEmail).toBe('info@example.org')
    expect(page.orgDetails?.value?.legalName).toBe('')
  })
})

describe('saving and clearing', () => {
  it('writes the row and one log row, shows it on the page, and does nothing for the same value again', async () => {
    const admin = await seedAdmin()
    const page = await expectContract(await save(admin, DETAILS), PUT_RESPONSE)
    expect(page.orgDetails?.value).toEqual(DETAILS)
    expect(page.orgDetails?.changedAt).toBeTruthy()
    expect(await rows()).toBe(1)
    expect(await logRows()).toBe(1)
    const row = page.log.find((l) => l.name === 'orgDetails')
    expect(row).toMatchObject({ label: 'Organization details', from: 'Not set' })
    expect(row?.to).toContain('legal name')
    expect(row?.to).not.toContain('example.org')
    expect(row?.to).not.toContain('Sample')

    await save(admin, DETAILS)
    expect(await logRows()).toBe(1)
  })

  it('changes the value in place, and Clear removes the row with a log row', async () => {
    const admin = await seedAdmin()
    await save(admin, DETAILS)
    await save(admin, { ...DETAILS, phone: '' })
    expect(await rows()).toBe(1)
    expect(await logRows()).toBe(2)
    const cleared = await expectContract(await save(admin, null), PUT_RESPONSE)
    expect(cleared.orgDetails?.value).toBeNull()
    expect(await rows()).toBe(0)
    expect(await logRows()).toBe(3)
    await save(admin, null)
    expect(await logRows()).toBe(3)
  })

  it('treats a value with every field empty as Clear', async () => {
    const admin = await seedAdmin()
    await save(admin, DETAILS)
    await save(admin, { legalName: '', statusLine: '', mailingAddress: '', contactEmail: '', phone: '' })
    expect(await rows()).toBe(0)
  })

  it('does not touch the eight other settings', async () => {
    const admin = await seedAdmin()
    const page = await expectContract(await save(admin, DETAILS), PUT_RESPONSE)
    expect(page.settings).toHaveLength(8)
    expect(page.settings.every((s) => s.changedAt === null)).toBe(true)
  })

  it('is on the admin read too', async () => {
    const admin = await seedAdmin()
    await save(admin, DETAILS)
    clearSiteSettingsCache()
    const page = await expectContract(await invoke(adminGet, { as: admin }), GET_RESPONSE)
    expect(page.orgDetails?.value).toEqual(DETAILS)
  })
})

describe('the public read', () => {
  it('is null while nothing is set, carries the saved details, and is null again once cleared', async () => {
    const admin = await seedAdmin()
    expect(await publicDetails()).toBeNull()
    await save(admin, DETAILS)
    expect(await publicDetails()).toEqual(DETAILS)
    await save(admin, null)
    expect(await publicDetails()).toBeNull()
  })

  it('ignores a stored row that is not valid details, or is all empty', async () => {
    await env.DB.prepare("INSERT INTO site_settings (key, value) VALUES ('setting.orgDetails', '{\"contactEmail\":\"bad\"}')").run()
    expect(await publicDetails()).toBeNull()
    await env.DB.prepare("UPDATE site_settings SET value = '{}' WHERE key = 'setting.orgDetails'").run()
    expect(await publicDetails()).toBeNull()
  })
})
