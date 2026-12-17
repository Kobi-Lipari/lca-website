// test/integration/contracts/page-notes.test.ts
//
// The page notes (Contact page notes and Membership page notes) through the real handlers, on the D1 database every
// integration test builds from the migrations: PUT /api/admin/site-settings, the page's read of them
// (GET /api/admin/site-settings) and the public read (GET /api/site-settings). SITE_SETTINGS_ON is read through a
// getter on the mocked functions/utils/siteSettingsSwitch. Every name and address here is made up.
//
// It holds:
// - with the switch unset, the route answers 404 and writes nothing;
// - only an LCA admin with the second sign-in step saves or clears a note;
// - a note is checked (plain text, within its limit) and nothing is kept when it is refused;
// - a save writes the row and one log row, the same text again writes none, an empty text removes the row and logs it;
// - the page lists every note; the public answer carries notes only once one is filled.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts } from '../../../domain/contracts'
import { SITE_SETTING_ACTION, onRequestGet as adminGet, onRequestPut } from '../../../functions/api/admin/site-settings'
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

const PUT_RESPONSE = contracts['admin/site-settings'].PUT.response
const GET_RESPONSE = contracts['admin/site-settings'].GET.response
const PUBLIC_RESPONSE = contracts['site-settings'].GET.response

const save = (as: string | undefined, name: string, value: unknown, aal: 'aal1' | 'aal2' = 'aal2') =>
  invoke(onRequestPut, { method: 'PUT', as, aal, body: { name, value } })

const rows = async () =>
  (await env.DB.prepare("SELECT COUNT(*) AS n FROM site_settings WHERE key LIKE 'setting.pageNote.%'").first<{ n: number }>())!.n
const logRows = async () =>
  (await env.DB.prepare('SELECT COUNT(*) AS n FROM admin_audit_log WHERE action = ?').bind(SITE_SETTING_ACTION).first<{ n: number }>())!.n

beforeEach(async () => {
  resetHarness()
  flags.settingsOn = true
  clearSiteSettingsCache()
  await env.DB.prepare("DELETE FROM site_settings WHERE key LIKE 'setting.%'").run()
  await env.DB.prepare('DELETE FROM admin_audit_log WHERE action = ?').bind(SITE_SETTING_ACTION).run()
})

describe('while the switch is off', () => {
  it('answers 404 to the route and writes nothing', async () => {
    const admin = await seedAdmin()
    flags.settingsOn = false
    expect((await save(admin, 'contactResponseTime', 'A sample line.')).status).toBe(404)
    expect(await rows()).toBe(0)
    expect(await logRows()).toBe(0)
  })
})

describe('who may save a note', () => {
  it('is an LCA admin with the second sign-in step only', async () => {
    const admin = await seedAdmin()
    const member = await seedMember()
    expect((await save(undefined, 'contactAddress', '1 Sample St')).status).toBe(401)
    expect((await save(member, 'contactAddress', '1 Sample St')).status).toBe(403)
    expect([401, 403]).toContain((await save(admin, 'contactAddress', '1 Sample St', 'aal1')).status)
    expect(await rows()).toBe(0)
  })
})

describe('PUT /api/admin/site-settings', () => {
  it('refuses a note that does not exist, markup and a text over its limit, and keeps nothing', async () => {
    const admin = await seedAdmin()
    expect((await save(admin, 'noSuchNote', 'x')).status).toBe(400)
    expect((await save(admin, 'membershipRefundNote', '<b>x</b>')).status).toBe(400)
    expect((await save(admin, 'contactResponseTime', 'x'.repeat(201))).status).toBe(400)
    expect(await rows()).toBe(0)
    expect(await logRows()).toBe(0)
  })

  it('saves a note with one log row, lists it on the page, and writes nothing for the same text again', async () => {
    const admin = await seedAdmin()
    const body = await expectContract(await save(admin, 'membershipRefundNote', '  A sample refund note. '), PUT_RESPONSE)
    expect(body.pageNotes?.map((n) => n.name)).toEqual(['contactResponseTime', 'contactAddress', 'membershipRefundNote'])
    expect(body.pageNotes?.find((n) => n.name === 'membershipRefundNote')).toMatchObject({
      value: 'A sample refund note.', group: 'Membership page notes', label: 'Refund and cancellation note',
    })
    expect(await rows()).toBe(1)
    expect(await logRows()).toBe(1)
    expect(body.log[0]).toMatchObject({ name: 'membershipRefundNote', label: 'Refund and cancellation note', from: 'not shown', to: 'A sample refund note.' })

    await save(admin, 'membershipRefundNote', 'A sample refund note.')
    expect(await rows()).toBe(1)
    expect(await logRows()).toBe(1)

    const page = await expectContract(await invoke(adminGet, { as: admin }), GET_RESPONSE)
    expect(page.pageNotes?.find((n) => n.name === 'membershipRefundNote')?.value).toBe('A sample refund note.')
    expect(page.pageNotes?.find((n) => n.name === 'contactAddress')?.value).toBe('')
  })

  it('removes the row and logs it when the text is empty', async () => {
    const admin = await seedAdmin()
    await save(admin, 'contactAddress', '1 Sample St\nSample City')
    const body = await expectContract(await save(admin, 'contactAddress', ''), PUT_RESPONSE)
    expect(body.pageNotes?.find((n) => n.name === 'contactAddress')?.value).toBe('')
    expect(await rows()).toBe(0)
    expect(await logRows()).toBe(2)
    expect(body.log[0]).toMatchObject({ name: 'contactAddress', to: 'not shown' })
  })
})

describe('GET /api/site-settings', () => {
  it('leaves the notes out while none is filled, and carries every note once one is', async () => {
    const admin = await seedAdmin()
    const none = await expectContract(await invoke(publicGet, {}), PUBLIC_RESPONSE)
    expect('pageNotes' in none).toBe(false)
    await save(admin, 'contactResponseTime', 'A sample response line.')
    clearSiteSettingsCache()
    const some = await expectContract(await invoke(publicGet, {}), PUBLIC_RESPONSE)
    expect(some.pageNotes).toEqual({ contactResponseTime: 'A sample response line.', contactAddress: '', membershipRefundNote: '' })
  })
})
