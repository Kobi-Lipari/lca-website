// test/integration/contracts/sponsors.test.ts
//
// The Sponsors group (sponsors) through the real handlers, on the D1 database every integration test builds from the
// migrations: GET and PUT /api/admin/site-settings/sponsors and the public read (GET /api/site-settings).
// SITE_SETTINGS_ON and SPONSORS_ON are read through getters on the mocked functions/utils/siteSettingsSwitch. Every name
// and address here is made up.
//
// It holds:
// - with either switch unset, both admin routes answer 404 and the public answer leaves sponsors out;
// - only an LCA admin with the second sign-in step reads or saves;
// - a value is checked (https only for the link and the logo, no markup, the limits, real days, seconds in range, at most
//   six sponsors) and nothing is kept when it is refused;
// - a save writes the row of site_settings and one log row, the same value again writes none, and Clear removes the row;
// - the public answer carries the sponsors only while at least one is active today, in order, with its label.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts } from '../../../domain/contracts'
import { SITE_SETTING_ACTION } from '../../../functions/api/admin/site-settings'
import { onRequestGet as adminGet, onRequestPut } from '../../../functions/api/admin/site-settings/sponsors'
import { onRequestGet as publicGet } from '../../../functions/api/site-settings'
import { clearSiteSettingsCache } from '../../../functions/utils/siteSettings'
import { lcaToday } from '../../../domain/settings/sponsors'
import { seedAdmin, seedMember } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

const flags = vi.hoisted(() => ({ settingsOn: true, sponsorsOn: true }))
vi.mock('../../../functions/utils/siteSettingsSwitch', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../functions/utils/siteSettingsSwitch')>()
  return {
    ...real,
    get SITE_SETTINGS_ON() {
      return flags.settingsOn
    },
    get SPONSORS_ON() {
      return flags.sponsorsOn
    },
  }
})

const ADMIN_RESPONSE = contracts['admin/site-settings/sponsors'].PUT.response
const ADMIN_GET_RESPONSE = contracts['admin/site-settings/sponsors'].GET.response
const PUBLIC_RESPONSE = contracts['site-settings'].GET.response

const save = (as: string | undefined, value: unknown, aal: 'aal1' | 'aal2' = 'aal2') => invoke(onRequestPut, { method: 'PUT', as, aal, body: { value } })

const ONE = {
  name: 'Sample Sponsor One',
  link: 'https://example.org/one',
  logo: 'https://example.org/one.png',
  message: 'A line about the sample sponsor.',
  label: 'Official sponsor',
  activeFrom: '',
  activeUntil: '',
  order: 1,
  level: '',
  showUntil: '',
}
const TWO = { ...ONE, name: 'Sample Sponsor Two', link: 'https://example.org/two', logo: 'https://example.org/two.png', message: '', label: '', order: 2 }
const SETTING = { eventSeconds: 10, sponsorSeconds: 6, randomOrder: false, packageUrl: '', sponsors: [ONE, TWO] }

const rows = async () => (await env.DB.prepare("SELECT COUNT(*) AS n FROM site_settings WHERE key = 'setting.sponsors'").first<{ n: number }>())!.n
const logRows = async () => (await env.DB.prepare('SELECT COUNT(*) AS n FROM admin_audit_log WHERE action = ?').bind(SITE_SETTING_ACTION).first<{ n: number }>())!.n

const shift = (days: number) => {
  const d = new Date(`${lcaToday()}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

beforeEach(async () => {
  resetHarness()
  flags.settingsOn = true
  flags.sponsorsOn = true
  clearSiteSettingsCache()
  await env.DB.prepare("DELETE FROM site_settings WHERE key LIKE 'setting.%'").run()
  await env.DB.prepare('DELETE FROM admin_audit_log WHERE action = ?').bind(SITE_SETTING_ACTION).run()
})

describe('while a switch is off', () => {
  it('answers 404 to both routes, whichever switch is unset, and writes nothing', async () => {
    const admin = await seedAdmin()
    flags.sponsorsOn = false
    expect((await save(admin, SETTING)).status).toBe(404)
    expect((await invoke(adminGet, { as: admin })).status).toBe(404)
    flags.sponsorsOn = true
    flags.settingsOn = false
    expect((await save(admin, SETTING)).status).toBe(404)
    expect((await invoke(adminGet, { as: admin })).status).toBe(404)
    expect(await rows()).toBe(0)
    expect(await logRows()).toBe(0)
  })

  it('leaves sponsors out of the public read', async () => {
    const admin = await seedAdmin()
    await save(admin, SETTING)
    flags.sponsorsOn = false
    clearSiteSettingsCache()
    expect(await expectContract(await invoke(publicGet, {}), PUBLIC_RESPONSE)).not.toHaveProperty('sponsors')
  })
})

describe('who may read and save', () => {
  it('refuses a visitor, a member and an admin without the second sign-in step', async () => {
    const admin = await seedAdmin()
    const member = await seedMember()
    expect((await save(undefined, SETTING)).status).toBe(401)
    expect((await save(member, SETTING)).status).toBe(403)
    expect([401, 403]).toContain((await save(admin, SETTING, 'aal1')).status)
    expect((await invoke(adminGet, {})).status).toBe(401)
    expect((await invoke(adminGet, { as: member })).status).toBe(403)
    expect(await rows()).toBe(0)
  })
})

describe('what may be saved', () => {
  const bad = (over: Record<string, unknown>) => ({ ...SETTING, sponsors: [{ ...ONE, ...over }] })
  it.each([
    ['an http link', bad({ link: 'http://example.org/one' })],
    ['a javascript link', bad({ link: 'javascript:alert(1)' })],
    ['a link with a space', bad({ link: 'https://example.org/a b' })],
    ['a link with a password', bad({ link: 'https://user:pw@example.org/' })],
    ['a link that is too long', bad({ link: `https://example.org/${'a'.repeat(300)}` })],
    ['an http logo', bad({ logo: 'http://example.org/one.png' })],
    ['a data logo', bad({ logo: 'data:image/png;base64,AAAA' })],
    ['no logo', bad({ logo: '' })],
    ['no name', bad({ name: '' })],
    ['markup in the name', bad({ name: '<b>Sample</b>' })],
    ['markup in the message', bad({ message: 'Hello <script>' })],
    ['a message of 91 characters', bad({ message: 'x'.repeat(91) })],
    ['markup in the label', bad({ label: '<i>x</i>' })],
    ['a label of 31 characters', bad({ label: 'x'.repeat(31) })],
    ['a day that is not real', bad({ activeFrom: '2027-02-30' })],
    ['a last day before the first', bad({ activeFrom: '2027-03-02', activeUntil: '2027-03-01' })],
    ['an order of 100', bad({ order: 100 })],
    ['seconds for the event of 7', { ...SETTING, eventSeconds: 7 }],
    ['seconds for the event of 21', { ...SETTING, eventSeconds: 21 }],
    ['seconds for a sponsor of 3', { ...SETTING, sponsorSeconds: 3 }],
    ['seconds for a sponsor of 13', { ...SETTING, sponsorSeconds: 13 }],
    ['seconds that are not whole', { ...SETTING, sponsorSeconds: 6.5 }],
    ['random order that is not on or off', { ...SETTING, randomOrder: 'yes' }],
    ['random order as a number', { ...SETTING, randomOrder: 1 }],
    ['seven sponsors', { ...SETTING, sponsors: Array.from({ length: 7 }, (_, i) => ({ ...ONE, name: `Sample ${i}` })) }],
  ])('refuses %s with 400 and keeps nothing', async (_what, value) => {
    const admin = await seedAdmin()
    expect((await save(admin, value)).status).toBe(400)
    expect(await rows()).toBe(0)
    expect(await logRows()).toBe(0)
  })

  it('refuses a body with a field it does not know', async () => {
    const admin = await seedAdmin()
    expect((await save(admin, { ...SETTING, sponsors: [{ ...ONE, html: '<b>x</b>' }] })).status).toBe(400)
    expect((await save(admin, { ...SETTING, extra: 1 })).status).toBe(400)
    expect(await rows()).toBe(0)
  })

  it('accepts the limits themselves: six sponsors, 8 and 12 seconds, a message of 90 characters', async () => {
    const admin = await seedAdmin()
    const six = Array.from({ length: 6 }, (_, i) => ({ ...ONE, name: `Sample ${i + 1}`, message: 'x'.repeat(90), order: i }))
    const page = await expectContract(await save(admin, { eventSeconds: 8, sponsorSeconds: 12, sponsors: six }), ADMIN_RESPONSE)
    expect(page.value?.sponsors).toHaveLength(6)
    expect((await expectContract(await save(admin, { eventSeconds: 20, sponsorSeconds: 4, sponsors: [] }), ADMIN_RESPONSE)).value?.eventSeconds).toBe(20)
  })
})

describe('saving and clearing', () => {
  it('writes the row and one log row, shows it on the page, and does nothing for the same value again', async () => {
    const admin = await seedAdmin()
    const page = await expectContract(await save(admin, SETTING), ADMIN_RESPONSE)
    expect(page.value).toEqual(SETTING)
    expect(page.activeNow).toBe(2)
    expect(page.changedAt).toBeTruthy()
    expect(await rows()).toBe(1)
    expect(await logRows()).toBe(1)
    const log = await env.DB.prepare('SELECT target_label, detail FROM admin_audit_log WHERE action = ?').bind(SITE_SETTING_ACTION).first<{ target_label: string; detail: string }>()
    expect(log?.target_label).toBe('Sponsors')
    expect(JSON.parse(log!.detail)).toMatchObject({ setting: 'sponsors', from: 'No sponsors' })
    expect(log!.detail).not.toContain('example.org')

    await save(admin, SETTING)
    expect(await logRows()).toBe(1)
    expect((await expectContract(await invoke(adminGet, { as: admin }), ADMIN_GET_RESPONSE)).value).toEqual(SETTING)
  })

  it('puts the sponsors in order by their order number, keeping the typed order for a tie', async () => {
    const admin = await seedAdmin()
    const page = await expectContract(await save(admin, { ...SETTING, sponsors: [{ ...ONE, order: 5 }, { ...TWO, order: 1 }] }), ADMIN_RESPONSE)
    expect(page.value?.sponsors.map((s) => s.name)).toEqual(['Sample Sponsor Two', 'Sample Sponsor One'])
  })

  it('Clear removes the row with a log row, and again writes nothing', async () => {
    const admin = await seedAdmin()
    await save(admin, SETTING)
    const cleared = await expectContract(await save(admin, null), ADMIN_RESPONSE)
    expect(cleared.value).toBeNull()
    expect(await rows()).toBe(0)
    expect(await logRows()).toBe(2)
    await save(admin, null)
    expect(await logRows()).toBe(2)
  })

  it('does not touch the eight other settings', async () => {
    const admin = await seedAdmin()
    await save(admin, SETTING)
    const others = await env.DB.prepare("SELECT COUNT(*) AS n FROM site_settings WHERE key LIKE 'setting.%' AND key <> 'setting.sponsors'").first<{ n: number }>()
    expect(others!.n).toBe(0)
  })
})

describe('random order', () => {
  it('is off when a save leaves it out, and the page and the public answer say so', async () => {
    const admin = await seedAdmin()
    const { randomOrder: _off, ...without } = SETTING
    void _off
    const page = await expectContract(await save(admin, without), ADMIN_RESPONSE)
    expect(page.value?.randomOrder).toBe(false)
    clearSiteSettingsCache()
    expect((await expectContract(await invoke(publicGet, {}), PUBLIC_RESPONSE)).sponsors?.randomOrder).toBe(false)
  })

  it('is saved with the rest, kept with the order numbers, logged, and carried by the public answer', async () => {
    const admin = await seedAdmin()
    const page = await expectContract(await save(admin, { ...SETTING, randomOrder: true }), ADMIN_RESPONSE)
    expect(page.value?.randomOrder).toBe(true)
    expect(page.value?.sponsors.map((s) => s.order)).toEqual([1, 2]) // the numbers stay, they only stop ranking
    expect((await expectContract(await invoke(adminGet, { as: admin }), ADMIN_GET_RESPONSE)).value?.randomOrder).toBe(true)
    const log = await env.DB.prepare('SELECT detail FROM admin_audit_log WHERE action = ?').bind(SITE_SETTING_ACTION).first<{ detail: string }>()
    expect(JSON.parse(log!.detail).to).toContain('random order')
    clearSiteSettingsCache()
    const answer = await expectContract(await invoke(publicGet, {}), PUBLIC_RESPONSE)
    expect(answer.sponsors?.randomOrder).toBe(true)
    // The answer still lists the sponsors in order number order; the visitor's browser does the shuffling.
    expect(answer.sponsors?.items.map((i) => i.name)).toEqual(['Sample Sponsor One', 'Sample Sponsor Two'])
  })

  it('turning it on or off alone is a change with its own log row, and the same value again is none', async () => {
    const admin = await seedAdmin()
    await save(admin, SETTING)
    expect(await logRows()).toBe(1)
    await save(admin, { ...SETTING, randomOrder: true })
    expect(await logRows()).toBe(2)
    await save(admin, { ...SETTING, randomOrder: true })
    expect(await logRows()).toBe(2)
    await save(admin, SETTING)
    expect(await logRows()).toBe(3)
  })

  it('is only in the public answer while a sponsor is active, so nothing is said of it with none', async () => {
    const admin = await seedAdmin()
    await save(admin, { ...SETTING, randomOrder: true, sponsors: [{ ...ONE, activeUntil: shift(-1) }] })
    clearSiteSettingsCache()
    expect(await expectContract(await invoke(publicGet, {}), PUBLIC_RESPONSE)).not.toHaveProperty('sponsors')
  })

  it('is read as off from a row saved before the setting existed', async () => {
    await env.DB.prepare("INSERT INTO site_settings (key, value) VALUES ('setting.sponsors', ?)").bind(JSON.stringify({ eventSeconds: 10, sponsorSeconds: 6, sponsors: [ONE] })).run()
    clearSiteSettingsCache()
    expect((await expectContract(await invoke(publicGet, {}), PUBLIC_RESPONSE)).sponsors?.randomOrder).toBe(false)
    const admin = await seedAdmin()
    expect((await expectContract(await invoke(adminGet, { as: admin }), ADMIN_GET_RESPONSE)).value?.randomOrder).toBe(false)
  })
})

describe('levels, the show until day and the package address', () => {
  const GRAND = { ...ONE, name: 'Sample Grandmaster', level: 'grandmaster', order: 1 }
  const STATE = { ...ONE, name: 'Sample Statewide', level: 'statewide', order: 2 }
  const CHAMP_OVER = { ...ONE, name: 'Sample Champion Ended', level: 'champion', showUntil: shift(-1), order: 3 }
  const CHAMP_LAST = { ...ONE, name: 'Sample Champion Last Day', level: 'champion', showUntil: lcaToday(), order: 4 }
  const NONE_SET = { ...ONE, name: 'Sample No Level', order: 5 }
  const OTHER = { ...ONE, name: 'Sample Other', level: 'other', order: 6 }
  const saveList = (as: string, sponsors: unknown[]) => save(as, { ...SETTING, sponsors })

  it('saves each sponsor\'s level and show until day, and the page reads them back', async () => {
    const admin = await seedAdmin()
    const page = await expectContract(await saveList(admin, [GRAND, STATE, CHAMP_OVER]), ADMIN_RESPONSE)
    expect(page.value?.sponsors.map((s) => [s.level, s.showUntil])).toEqual([['grandmaster', ''], ['statewide', ''], ['champion', shift(-1)]])
    expect(page.activeNow).toBe(1) // only the Grandmaster shows in the panel
  })

  it('leaves out of the public answer the levels with no website logo and the sponsors whose show until day has passed, though all stay saved', async () => {
    const admin = await seedAdmin()
    await saveList(admin, [GRAND, STATE, CHAMP_OVER, CHAMP_LAST, NONE_SET, OTHER])
    clearSiteSettingsCache()
    const answer = await expectContract(await invoke(publicGet, {}), PUBLIC_RESPONSE)
    expect(answer.sponsors?.items.map((i) => i.name)).toEqual(['Sample Grandmaster', 'Sample Champion Last Day', 'Sample No Level', 'Sample Other'])
    const saved = await expectContract(await invoke(adminGet, { as: admin }), ADMIN_GET_RESPONSE)
    expect(saved.value?.sponsors).toHaveLength(6)
  })

  it('has no sponsors in the public answer when every one is left out by its level or day', async () => {
    const admin = await seedAdmin()
    await saveList(admin, [STATE, CHAMP_OVER, { ...ONE, level: 'community' }])
    clearSiteSettingsCache()
    expect(await expectContract(await invoke(publicGet, {}), PUBLIC_RESPONSE)).not.toHaveProperty('sponsors')
  })

  it('reads a row saved before levels existed as no level and no end, shown as it was', async () => {
    const { level: _l, showUntil: _s, ...old } = ONE
    void _l
    void _s
    await env.DB.prepare("INSERT INTO site_settings (key, value) VALUES ('setting.sponsors', ?)").bind(JSON.stringify({ eventSeconds: 10, sponsorSeconds: 6, sponsors: [old] })).run()
    clearSiteSettingsCache()
    expect((await expectContract(await invoke(publicGet, {}), PUBLIC_RESPONSE)).sponsors?.items).toHaveLength(1)
    const admin = await seedAdmin()
    expect((await expectContract(await invoke(adminGet, { as: admin }), ADMIN_GET_RESPONSE)).value?.sponsors[0]).toMatchObject({ level: '', showUntil: '' })
  })

  it('takes a save from an older form that leaves the new fields out', async () => {
    const admin = await seedAdmin()
    const { level: _l, showUntil: _s, ...old } = ONE
    void _l
    void _s
    const page = await expectContract(await saveList(admin, [old]), ADMIN_RESPONSE)
    expect(page.value?.sponsors[0]).toMatchObject({ level: '', showUntil: '' })
  })

  it.each([
    ['a level that is not in the list', { ...ONE, level: 'gold' }],
    ['a level in the wrong case', { ...ONE, level: 'Champion' }],
    ['a level that is a number', { ...ONE, level: 7 }],
    ['a show until day that is not real', { ...ONE, showUntil: '2027-02-30' }],
    ['a show until day in words', { ...ONE, showUntil: 'soon' }],
  ])('refuses %s with 400 and keeps nothing', async (_what, sponsor) => {
    const admin = await seedAdmin()
    expect((await saveList(admin, [sponsor])).status).toBe(400)
    expect(await rows()).toBe(0)
  })

  it('keeps the package address, carries it in the public answer, and clears it', async () => {
    const admin = await seedAdmin()
    const withPackage = { ...SETTING, packageUrl: 'https://example.org/package.pdf' }
    const page = await expectContract(await invoke(onRequestPut, { method: 'PUT', as: admin, body: { value: withPackage } }), ADMIN_RESPONSE)
    expect(page.value?.packageUrl).toBe('https://example.org/package.pdf')
    clearSiteSettingsCache()
    expect((await expectContract(await invoke(publicGet, {}), PUBLIC_RESPONSE)).sponsorPackage).toBe('https://example.org/package.pdf')
    await invoke(onRequestPut, { method: 'PUT', as: admin, body: { value: { ...withPackage, packageUrl: '' } } })
    clearSiteSettingsCache()
    expect(await expectContract(await invoke(publicGet, {}), PUBLIC_RESPONSE)).not.toHaveProperty('sponsorPackage')
  })

  it('carries the package address even when no sponsor is showing, and not while the sponsors switch is off', async () => {
    const admin = await seedAdmin()
    await invoke(onRequestPut, { method: 'PUT', as: admin, body: { value: { ...SETTING, packageUrl: 'https://example.org/package.pdf', sponsors: [] } } })
    clearSiteSettingsCache()
    const answer = await expectContract(await invoke(publicGet, {}), PUBLIC_RESPONSE)
    expect(answer).not.toHaveProperty('sponsors')
    expect(answer.sponsorPackage).toBe('https://example.org/package.pdf')
    flags.sponsorsOn = false
    clearSiteSettingsCache()
    expect(await expectContract(await invoke(publicGet, {}), PUBLIC_RESPONSE)).not.toHaveProperty('sponsorPackage')
  })

  it.each([
    ['an http address', 'http://example.org/p.pdf'],
    ['a script', 'javascript:alert(1)'],
    ['no scheme', 'example.org/p.pdf'],
    ['a space', 'https://example.org/a b.pdf'],
    ['a long one', `https://example.org/${'a'.repeat(300)}`],
  ])('refuses a package address that is %s, keeping nothing', async (_what, packageUrl) => {
    const admin = await seedAdmin()
    expect((await invoke(onRequestPut, { method: 'PUT', as: admin, body: { value: { ...SETTING, packageUrl } } })).status).toBe(400)
    expect(await rows()).toBe(0)
  })

  it('logs a change of the package address alone as a change, and the same value again as none', async () => {
    const admin = await seedAdmin()
    await saveList(admin, [ONE])
    const before = await logRows()
    await invoke(onRequestPut, { method: 'PUT', as: admin, body: { value: { eventSeconds: 10, sponsorSeconds: 6, randomOrder: false, packageUrl: 'https://example.org/p.pdf', sponsors: [ONE] } } })
    expect(await logRows()).toBe(before + 1)
    await invoke(onRequestPut, { method: 'PUT', as: admin, body: { value: { eventSeconds: 10, sponsorSeconds: 6, randomOrder: false, packageUrl: 'https://example.org/p.pdf', sponsors: [ONE] } } })
    expect(await logRows()).toBe(before + 1)
  })
})

describe('the public read', () => {
  it('leaves sponsors out with none saved, and carries only the active ones, in order, with a label', async () => {
    const admin = await seedAdmin()
    expect(await expectContract(await invoke(publicGet, {}), PUBLIC_RESPONSE)).not.toHaveProperty('sponsors')

    await save(admin, {
      eventSeconds: 12,
      sponsorSeconds: 5,
      randomOrder: true,
      sponsors: [
        { ...ONE, name: 'Sample Ended', activeUntil: shift(-1), order: 1 },
        { ...ONE, name: 'Sample Later', activeFrom: shift(1), order: 2 },
        { ...ONE, name: 'Sample Today', activeFrom: lcaToday(), activeUntil: lcaToday(), order: 4 },
        { ...TWO, name: 'Sample Open', order: 3 },
      ],
    })
    clearSiteSettingsCache()
    const answer = await expectContract(await invoke(publicGet, {}), PUBLIC_RESPONSE)
    expect(answer.sponsors).toEqual({
      eventSeconds: 12,
      sponsorSeconds: 5,
      randomOrder: true,
      items: [
        { name: 'Sample Open', link: TWO.link, logo: TWO.logo, message: '', label: 'Sponsor' },
        { name: 'Sample Today', link: ONE.link, logo: ONE.logo, message: ONE.message, label: 'Official sponsor' },
      ],
    })
  })

  it('leaves sponsors out when every saved sponsor is outside its days', async () => {
    const admin = await seedAdmin()
    await save(admin, { ...SETTING, sponsors: [{ ...ONE, activeUntil: shift(-1) }, { ...TWO, activeFrom: shift(1) }] })
    clearSiteSettingsCache()
    expect(await expectContract(await invoke(publicGet, {}), PUBLIC_RESPONSE)).not.toHaveProperty('sponsors')
  })

  it('ignores a stored row that is not a sponsors setting', async () => {
    await env.DB.prepare("INSERT INTO site_settings (key, value) VALUES ('setting.sponsors', '{\"sponsors\":\"soon\"}')").run()
    expect(await expectContract(await invoke(publicGet, {}), PUBLIC_RESPONSE)).not.toHaveProperty('sponsors')
  })
})
