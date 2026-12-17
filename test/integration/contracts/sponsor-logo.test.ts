// test/integration/contracts/sponsor-logo.test.ts
//
// The logo upload of the Sponsors group (sponsors) through the real handlers, on the D1 database and the R2 bucket every
// integration test gets: POST and DELETE /api/admin/site-settings/sponsors/logo, GET /api/sponsor-logos/<file>, and the
// clean-up the sponsors' own save does. SITE_SETTINGS_ON and SPONSORS_ON are read through getters on the mocked
// functions/utils/siteSettingsSwitch. Every picture is made up (test/shared/logoFiles.ts).
//
// It holds:
// - with either switch unset, upload, removal and serving answer 404 and store nothing;
// - only an LCA admin with the second sign-in step uploads or removes;
// - a file is judged by its bytes: a PNG, JPEG or WebP from 200 to 600 pixels wide and up to 2 MB is stored, and a file
//   with the wrong content (whatever its header says), an SVG, a GIF, an empty body, one too small, too wide or too big
//   is refused in words with nothing stored and nothing logged;
// - a stored picture is served with its own type, and only under the site's own pattern;
// - a removal deletes a picture the saved sponsors do not use, and keeps one they do; a save deletes what it stops using
//   unless another sponsor still uses it;
// - each upload and removal writes the admin log row; calls are limited to 60 an hour for one admin.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts } from '../../../domain/contracts'
import { LOGO_MAX_BYTES, LOGO_WORDS } from '../../../domain/settings/sponsorLogo'
import { SITE_SETTING_ACTION } from '../../../functions/api/admin/site-settings'
import { onRequestPut as savePut } from '../../../functions/api/admin/site-settings/sponsors'
import { LOGO_CALLS_PER_HOUR, onRequestDelete, onRequestPost } from '../../../functions/api/admin/site-settings/sponsors/logo'
import { onRequestGet as serve } from '../../../functions/api/sponsor-logos/[file]'
import { clearSiteSettingsCache } from '../../../functions/utils/siteSettings'
import { seedAdmin, seedMember } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'
import { fakeGif, fakeJpeg, fakePng, fakeSvg, fakeWebp, fakeWebpLossless, notAPicture, padded } from '../../shared/logoFiles'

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

const UPLOAD = contracts['admin/site-settings/sponsors/logo'].POST.response
const REMOVE = contracts['admin/site-settings/sponsors/logo'].DELETE.response

const upload = (as: string | undefined, file: Uint8Array, type = 'image/png', aal: 'aal1' | 'aal2' = 'aal2', address = `198.18.${Math.floor(Math.random() * 256)}.1`) =>
  invoke(onRequestPost, { method: 'POST', as, aal, bytes: file, headers: { 'Content-Type': type, 'CF-Connecting-IP': address } })
const remove = (as: string | undefined, logo: unknown, aal: 'aal1' | 'aal2' = 'aal2') => invoke(onRequestDelete, { method: 'DELETE', as, aal, body: { logo } })
const save = (as: string, sponsors: unknown[]) => invoke(savePut, { method: 'PUT', as, body: { value: { eventSeconds: 10, sponsorSeconds: 6, sponsors } } })
const fetchFile = (file: string) => invoke(serve, { params: { file } })

const sponsor = (logo: string, n = 1) => ({ name: `Sample Sponsor ${n}`, link: `https://example.org/s${n}`, logo, message: '', label: '', activeFrom: '', activeUntil: '', order: n })
const stored = async () => (await env.CLUB_LOGOS.list({ prefix: 'sponsors/' })).objects.map((o) => o.key)
const logRows = async () => (await env.DB.prepare('SELECT COUNT(*) AS n FROM admin_audit_log WHERE action = ?').bind(SITE_SETTING_ACTION).first<{ n: number }>())!.n
const fileOf = (logo: string) => logo.replace('/api/sponsor-logos/', '')

beforeEach(async () => {
  resetHarness()
  flags.settingsOn = true
  flags.sponsorsOn = true
  clearSiteSettingsCache()
  await env.DB.prepare("DELETE FROM site_settings WHERE key LIKE 'setting.%'").run()
  await env.DB.prepare('DELETE FROM admin_audit_log WHERE action = ?').bind(SITE_SETTING_ACTION).run()
  for (const key of await stored()) await env.CLUB_LOGOS.delete(key)
})

describe('while a switch is off', () => {
  it('answers 404 to upload, removal and serving, whichever switch is unset, and stores nothing', async () => {
    const admin = await seedAdmin()
    const first = await expectContract(await upload(admin, fakePng(400, 150)), UPLOAD)
    for (const flag of ['sponsorsOn', 'settingsOn'] as const) {
      flags[flag] = false
      expect((await upload(admin, fakePng(400, 150))).status).toBe(404)
      expect((await remove(admin, first.logo)).status).toBe(404)
      expect((await fetchFile(fileOf(first.logo))).status).toBe(404)
      flags[flag] = true
    }
    expect(await stored()).toHaveLength(1)
    expect((await fetchFile(fileOf(first.logo))).status).toBe(200)
  })
})

describe('who may upload and remove', () => {
  it('refuses a visitor, a member and an admin without the second sign-in step', async () => {
    const admin = await seedAdmin()
    const member = await seedMember()
    expect((await upload(undefined, fakePng(400, 150))).status).toBe(401)
    expect((await upload(member, fakePng(400, 150))).status).toBe(403)
    expect([401, 403]).toContain((await upload(admin, fakePng(400, 150), 'image/png', 'aal1')).status)
    expect((await remove(undefined, '/x')).status).toBe(401)
    expect((await remove(member, '/x')).status).toBe(403)
    expect([401, 403]).toContain((await remove(admin, '/x', 'aal1')).status)
    expect(await stored()).toEqual([])
    expect(await logRows()).toBe(0)
  })
})

describe('what may be uploaded', () => {
  it.each([
    ['a PNG', fakePng(400, 150), 'image/png', 'png'],
    ['a JPEG', fakeJpeg(500, 300), 'image/jpeg', 'jpg'],
    ['a lossy WebP', fakeWebp(320, 200), 'image/webp', 'webp'],
    ['a lossless WebP', fakeWebpLossless(600, 150), 'image/webp', 'webp'],
    ['a PNG exactly 200 pixels wide', fakePng(200, 80), 'image/png', 'png'],
    ['a PNG exactly 600 pixels wide', fakePng(600, 80), 'image/png', 'png'],
    ['a PNG exactly 2 MB', padded(fakePng(400, 150), LOGO_MAX_BYTES), 'image/png', 'png'],
  ])('stores %s under sponsors/<random id>.%s and answers the site\'s own address for it', async (_what, file, type, ext) => {
    const admin = await seedAdmin()
    const answer = await expectContract(await upload(admin, file, type), UPLOAD)
    expect(answer.logo).toMatch(new RegExp(`^/api/sponsor-logos/[0-9a-f]{32}\\.${ext}$`))
    const keys = await stored()
    expect(keys).toEqual([`sponsors/${fileOf(answer.logo)}`])
    expect((await env.CLUB_LOGOS.get(keys[0]))?.httpMetadata?.contentType).toBe(type)
    expect(await logRows()).toBe(1)
  })

  it('names the size it read, and gives each upload its own address', async () => {
    const admin = await seedAdmin()
    const a = await expectContract(await upload(admin, fakePng(400, 150)), UPLOAD)
    const b = await expectContract(await upload(admin, fakePng(400, 150)), UPLOAD)
    expect(a).toMatchObject({ width: 400, height: 150 })
    expect(a.logo).not.toBe(b.logo)
    expect(await stored()).toHaveLength(2)
  })

  it.each([
    ['a text file that says it is a PNG', notAPicture(), 'image/png', 400, LOGO_WORDS.type],
    ['an SVG', fakeSvg(), 'image/svg+xml', 400, LOGO_WORDS.type],
    ['an SVG that says it is a PNG', fakeSvg(), 'image/png', 400, LOGO_WORDS.type],
    ['a GIF', fakeGif(), 'image/gif', 400, LOGO_WORDS.type],
    ['a PNG that says it is plain text', notAPicture(), 'text/plain', 400, LOGO_WORDS.type],
    ['an empty body', new Uint8Array(0), 'image/png', 400, LOGO_WORDS.empty],
    ['a PNG 199 pixels wide', fakePng(199, 100), 'image/png', 400, 'That picture is only 199 pixels wide. Choose one at least 200 pixels wide.'],
    ['a JPEG 150 pixels wide', fakeJpeg(150, 100), 'image/jpeg', 400, 'That picture is only 150 pixels wide. Choose one at least 200 pixels wide.'],
    ['a PNG 601 pixels wide', fakePng(601, 100), 'image/png', 400, LOGO_WORDS.wide],
    ['a PNG one byte over 2 MB', padded(fakePng(400, 150), LOGO_MAX_BYTES + 1), 'image/png', 413, LOGO_WORDS.big],
  ])('refuses %s with %i in words and keeps nothing', async (_what, file, type, status, words) => {
    const admin = await seedAdmin()
    const answer = await upload(admin, file, type)
    expect(answer.status).toBe(status)
    expect((await answer.json<{ error: string }>()).error).toBe(words)
    expect(await stored()).toEqual([])
    expect(await logRows()).toBe(0)
  })

  it('goes by the bytes, not the header: a real PNG sent as plain text is kept as a PNG', async () => {
    const admin = await seedAdmin()
    const answer = await expectContract(await upload(admin, fakePng(400, 150), 'text/plain'), UPLOAD)
    expect(answer.logo.endsWith('.png')).toBe(true)
    expect((await env.CLUB_LOGOS.get(`sponsors/${fileOf(answer.logo)}`))?.httpMetadata?.contentType).toBe('image/png')
  })
})

describe('serving a stored picture', () => {
  it('sends the picture with its own type, no sniffing, and a year of caching', async () => {
    const admin = await seedAdmin()
    const answer = await expectContract(await upload(admin, fakeJpeg(500, 300), 'image/jpeg'), UPLOAD)
    const res = await fetchFile(fileOf(answer.logo))
    expect(res.status).toBe(200)
    expect(res.response.headers.get('Content-Type')).toBe('image/jpeg')
    expect(res.response.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(res.response.headers.get('Cache-Control')).toContain('immutable')
    expect(new Uint8Array(await res.response.arrayBuffer())).toEqual(fakeJpeg(500, 300))
  })

  it.each(['x.png', `${'a'.repeat(32)}.svg`, `${'a'.repeat(32)}.png`, `../${'a'.repeat(32)}.png`, `${'A'.repeat(32)}.png`, ''])('answers 404 for %s', async (file) => {
    expect((await fetchFile(file)).status).toBe(404)
  })

  it('does not serve other keys of the same bucket', async () => {
    await env.CLUB_LOGOS.put(`posts/${'b'.repeat(32)}.png`, fakePng(400, 150))
    expect((await fetchFile(`${'b'.repeat(32)}.png`)).status).toBe(404)
  })
})

describe('removing a picture', () => {
  it('deletes one the saved sponsors do not use, and logs it', async () => {
    const admin = await seedAdmin()
    const { logo } = await expectContract(await upload(admin, fakePng(400, 150)), UPLOAD)
    expect((await expectContract(await remove(admin, logo), REMOVE)).deleted).toBe(true)
    expect(await stored()).toEqual([])
    expect(await logRows()).toBe(2)
  })

  it('keeps one a saved sponsor uses, and says so', async () => {
    const admin = await seedAdmin()
    const { logo } = await expectContract(await upload(admin, fakePng(400, 150)), UPLOAD)
    expect((await save(admin, [sponsor(logo)])).status).toBe(200)
    expect((await expectContract(await remove(admin, logo), REMOVE)).deleted).toBe(false)
    expect(await stored()).toHaveLength(1)
  })

  it('refuses an address that is not one of the site\'s own, and deletes nothing', async () => {
    const admin = await seedAdmin()
    await upload(admin, fakePng(400, 150))
    for (const logo of ['https://example.org/a.png', '/api/clubs/x/logo', `/api/sponsor-logos/../x.png`, '', 5, null]) {
      expect((await remove(admin, logo)).status).toBe(400)
    }
    expect(await stored()).toHaveLength(1)
  })

  it('is not an error to remove one that is already gone', async () => {
    const admin = await seedAdmin()
    expect((await expectContract(await remove(admin, `/api/sponsor-logos/${'c'.repeat(32)}.png`), REMOVE)).deleted).toBe(true)
  })
})

describe('saving the sponsors cleans up the pictures it stops using', () => {
  it('deletes a picture that a save drops or replaces, and keeps the ones still in use', async () => {
    const admin = await seedAdmin()
    const one = (await expectContract(await upload(admin, fakePng(400, 150)), UPLOAD)).logo
    const two = (await expectContract(await upload(admin, fakeJpeg(400, 150), 'image/jpeg'), UPLOAD)).logo
    const three = (await expectContract(await upload(admin, fakeWebp(400, 150), 'image/webp'), UPLOAD)).logo
    await save(admin, [sponsor(one, 1), sponsor(two, 2), sponsor(three, 3)])
    expect(await stored()).toHaveLength(3)
    await save(admin, [sponsor(one, 1), sponsor('https://example.org/elsewhere.png', 2)])
    expect(await stored()).toEqual([`sponsors/${fileOf(one)}`])
    await save(admin, [])
    expect(await stored()).toEqual([])
  })

  it('keeps a picture that another sponsor still uses', async () => {
    const admin = await seedAdmin()
    const one = (await expectContract(await upload(admin, fakePng(400, 150)), UPLOAD)).logo
    await save(admin, [sponsor(one, 1), sponsor(one, 2)])
    await save(admin, [sponsor(one, 2)])
    expect(await stored()).toHaveLength(1)
  })

  it('deletes the pictures when the whole setting is cleared', async () => {
    const admin = await seedAdmin()
    const one = (await expectContract(await upload(admin, fakePng(400, 150)), UPLOAD)).logo
    await save(admin, [sponsor(one)])
    expect((await invoke(savePut, { method: 'PUT', as: admin, body: { value: null } })).status).toBe(200)
    expect(await stored()).toEqual([])
  })

  it('does not keep a save that names a path of the site that is not a stored picture shape', async () => {
    const admin = await seedAdmin()
    expect((await save(admin, [sponsor('/api/sponsor-logos/nope.png')])).status).toBe(400)
  })
})

describe('the hourly limit', () => {
  it('counts uploads and removals together for one admin, and answers 429 in words when it is used up', async () => {
    const admin = await seedAdmin()
    const other = await seedAdmin()
    for (let i = 0; i < LOGO_CALLS_PER_HOUR; i++) expect((await remove(admin, `/api/sponsor-logos/${'d'.repeat(32)}.png`)).status).toBe(200)
    const refused = await upload(admin, fakePng(400, 150))
    expect(refused.status).toBe(429)
    expect((await refused.json<{ error: string }>()).error).toBe(LOGO_WORDS.tooMany)
    expect(await stored()).toEqual([])
    expect((await upload(other, fakePng(400, 150))).status).toBe(200)
  })
})
