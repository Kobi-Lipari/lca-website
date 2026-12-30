// test/integration/contracts/site-photos.test.ts
//
// Site photos (sitePhotos) through the real handlers, on the D1 database and the R2 bucket every integration test gets: GET and
// PUT /api/admin/site-photos, POST and DELETE /api/admin/site-photos/files, GET /api/site-photos and GET /api/site-photos/<file>.
// SITE_SETTINGS_ON and SITE_PHOTOS_ON are read through getters on the mocked functions/utils/siteSettingsSwitch. Every picture
// is made up (test/shared/photoFiles.ts).
//
// It holds:
// - with either switch unset, every route answers 404 and stores nothing;
// - an LCA admin, the President seat's holder and the Media manager seat's holder may manage, each only with the second
//   sign-in step; a member, a visitor and a holder of another seat may not;
// - a file is judged by its bytes (a JPEG or a WebP of the width asked for, up to 400 KB), has its camera and place details
//   taken out before it is stored, and is refused in words, with nothing stored, otherwise;
// - a save needs a description, the right to use the photo and, for a photo with people, their agreement, and a photo whose
//   sizes are not all stored is refused; a photo that shows people is refused with no softening, for an admin as for anyone; a save writes the row and its log row together, and the log carries no description;
// - the public answer carries nothing private, a stored size is served with its own type, nosniff and a year's cache, and a
//   removal clears a place and deletes the files nothing uses.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts } from '../../../domain/contracts'
import { PHOTO_WORDS, photoKeyOf } from '../../../domain/settings/sitePhotos'
import { SITE_SETTING_ACTION } from '../../../functions/api/admin/site-settings'
import { SAVES_PER_HOUR, onRequestGet as adminGet, onRequestPut as adminPut } from '../../../functions/api/admin/site-photos'
import { FILE_CALLS_PER_HOUR, onRequestDelete as removeFiles, onRequestPost as uploadFile } from '../../../functions/api/admin/site-photos/files'
import { onRequestGet as publicGet } from '../../../functions/api/site-photos'
import { onRequestGet as serve } from '../../../functions/api/site-photos/[file]'
import { clearSiteSettingsCache } from '../../../functions/utils/siteSettings'
import { seedAdmin, seedMember, seedSeat } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'
import { PLACE_WORDS, contains, fakeJpeg, fakePng, fakeSvg, fakeWebp, padded } from '../../shared/photoFiles'

const flags = vi.hoisted(() => ({ settingsOn: true, photosOn: true }))
vi.mock('../../../functions/utils/siteSettingsSwitch', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../functions/utils/siteSettingsSwitch')>()
  return {
    ...real,
    get SITE_SETTINGS_ON() {
      return flags.settingsOn
    },
    get SITE_PHOTOS_ON() {
      return flags.photosOn
    },
  }
})

const PAGE = contracts['admin/site-photos'].GET.response
const SAVE = contracts['admin/site-photos'].PUT.response
const UPLOAD = contracts['admin/site-photos/files'].POST.response
const REMOVE = contracts['admin/site-photos/files'].DELETE.response
const PUBLIC = contracts['site-photos'].GET.response

const ip = () => `198.18.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}`
const upload = (as: string | undefined, file: Uint8Array, width = 640, id?: string, aal: 'aal1' | 'aal2' = 'aal2') =>
  invoke(uploadFile, { method: 'POST', as, aal, bytes: file, path: `/api/admin/site-photos/files?slot=homeTop&width=${width}${id ? `&id=${id}` : ''}`, headers: { 'CF-Connecting-IP': ip() } })
const remove = (as: string, id: string) => invoke(removeFiles, { method: 'DELETE', as, body: { id } })
const save = (as: string | undefined, slot: string, value: unknown, aal: 'aal1' | 'aal2' = 'aal2') => invoke(adminPut, { method: 'PUT', as, aal, body: { slot, value } })
const readPage = (as: string | undefined, aal: 'aal1' | 'aal2' = 'aal2') => invoke(adminGet, { as, aal })
const stored = async () => (await env.CLUB_LOGOS.list({ prefix: 'site-photos/' })).objects.map((o) => o.key)
const logRows = async () => (await env.DB.prepare('SELECT detail FROM admin_audit_log WHERE action = ? AND target_label = ? ORDER BY rowid').bind(SITE_SETTING_ACTION, 'Site photos').all<{ detail: string }>()).results

/** Uploads the three sizes of one photo and answers its id and type. */
async function uploadAll(as: string, jpeg = false): Promise<string> {
  const make = jpeg ? fakeJpeg : fakeWebp
  const first = await expectContract(await upload(as, make(640, 480), 640), UPLOAD)
  await expectContract(await upload(as, make(1024, 768), 1024, first.id), UPLOAD)
  await expectContract(await upload(as, make(1600, 1200), 1600, first.id), UPLOAD)
  return first.id
}
const photo = (id: string, over: Record<string, unknown> = {}) => ({
  id, type: 'webp', widths: [640, 1024, 1600], width: 1600, height: 1200, alt: 'Players at tables in a hall', focusX: 50, focusY: 70,
  peopleShown: true, peopleAgreed: true, rightsOk: true, softening: 'light', permissionNote: 'Release forms, folder A', scrim: 0.72, ...over,
})
/** A current term on the seat with this link name, made if the database has no such seat yet. */
async function seatFor(slug: string, memberId: string): Promise<void> {
  const seat = await env.DB.prepare('SELECT id FROM board_members WHERE slug = ?').bind(slug).first<{ id: string }>()
  if (!seat) {
    await seedSeat({ slug }, [memberId])
    return
  }
  await env.DB.prepare("INSERT INTO board_seat_assignments (id, seat_id, member_id, started_at) VALUES (?, ?, ?, datetime('now'))").bind(crypto.randomUUID(), seat.id, memberId).run()
}
const value = (photos: unknown[], randomOrder = false) => ({ randomOrder, photos })

beforeEach(async () => {
  resetHarness()
  flags.settingsOn = true
  flags.photosOn = true
  await env.DB.prepare("DELETE FROM site_settings WHERE key LIKE 'photos.%'").run()
  await env.DB.prepare('DELETE FROM admin_audit_log WHERE action = ?').bind(SITE_SETTING_ACTION).run()
  for (const key of await stored()) await env.CLUB_LOGOS.delete(key)
})

describe('while a switch is off', () => {
  it('answers 404 to every route, whichever switch is unset, and stores nothing', async () => {
    const admin = await seedAdmin()
    const id = await uploadAll(admin)
    for (const flag of ['photosOn', 'settingsOn'] as const) {
      flags[flag] = false
      expect((await readPage(admin)).status).toBe(404)
      expect((await save(admin, 'homeTop', null)).status).toBe(404)
      expect((await upload(admin, fakeWebp(640, 480))).status).toBe(404)
      expect((await remove(admin, id)).status).toBe(404)
      expect((await invoke(publicGet)).status).toBe(404)
      expect((await invoke(serve, { params: { file: `${id}-640.webp` } })).status).toBe(404)
      flags[flag] = true
    }
    expect(await stored()).toHaveLength(3)
    expect((await invoke(serve, { params: { file: `${id}-640.webp` } })).status).toBe(200)
  })
})

describe('who may manage', () => {
  // The second step is asked of the seats only while the authenticator switch is on (seat-step-switch.test.ts holds both).
  beforeEach(async () => {
    await env.DB.prepare(`INSERT OR REPLACE INTO site_settings (key, value) VALUES ('setting.seatSecondStep', '{"value":"on","events":[]}')`).run()
    clearSiteSettingsCache()
  })

  it('lets an LCA admin, the President seat and the Media manager seat in, each with the second step, and no one else', async () => {
    const admin = await seedAdmin()
    const president = await seedMember()
    await seatFor('president', president)
    const media = await seedMember()
    await seatFor('media-manager', media)
    const treasurer = await seedMember()
    await seatFor('treasurer', treasurer)
    const member = await seedMember()

    for (const who of [admin, president, media]) {
      expect((await readPage(who)).status).toBe(200)
      expect((await upload(who, fakeWebp(640, 480))).status).toBe(200)
      const noStep = await readPage(who, 'aal1')
      expect(noStep.status).toBe(403)
      expect((await noStep.json<{ mfaRequired?: boolean }>()).mfaRequired).toBe(true)
      expect((await upload(who, fakeWebp(640, 480), 640, undefined, 'aal1')).status).toBe(403)
      expect((await save(who, 'homeTop', null, 'aal1')).status).toBe(403)
    }
    for (const who of [treasurer, member]) {
      expect((await readPage(who)).status).toBe(403)
      expect((await upload(who, fakeWebp(640, 480))).status).toBe(403)
      expect((await save(who, 'homeTop', null)).status).toBe(403)
      expect((await remove(who, 'a'.repeat(32))).status).toBe(403)
    }
    for (const call of [readPage(undefined), upload(undefined, fakeWebp(640, 480)), save(undefined, 'homeTop', null)]) expect((await call).status).toBe(401)
    expect(await stored()).toHaveLength(3)
  })

  it('reads the President seat again at each request: a seat that has ended grants nothing', async () => {
    const president = await seedMember()
    await seatFor('president', president)
    expect((await readPage(president)).status).toBe(200)
    await env.DB.prepare("UPDATE board_seat_assignments SET ended_at = datetime('now') WHERE member_id = ?").bind(president).run()
    expect((await readPage(president)).status).toBe(403)
  })
})

describe('the upload of one size', () => {
  it('stores a JPEG or a WebP with the camera and place details taken out, under its own random id, and serves it as that type', async () => {
    const admin = await seedAdmin()
    const webp = await expectContract(await upload(admin, fakeWebp(640, 480)), UPLOAD)
    expect(webp).toMatchObject({ width: 640, type: 'webp', path: `/api/site-photos/${webp.id}-640.webp` })
    const jpeg = await expectContract(await upload(admin, fakeJpeg(1024, 768), 1024), UPLOAD)
    expect(jpeg.type).toBe('jpg')
    expect(jpeg.id).not.toBe(webp.id)

    const keptWebp = new Uint8Array(await (await env.CLUB_LOGOS.get(photoKeyOf(webp.id, 640, 'webp')))!.arrayBuffer())
    const keptJpeg = new Uint8Array(await (await env.CLUB_LOGOS.get(photoKeyOf(jpeg.id, 1024, 'jpg')))!.arrayBuffer())
    expect(contains(fakeWebp(640, 480), PLACE_WORDS) && contains(fakeJpeg(1024, 768), PLACE_WORDS)).toBe(true)
    expect(contains(keptWebp, PLACE_WORDS)).toBe(false)
    expect(contains(keptJpeg, PLACE_WORDS)).toBe(false)

    const served = await invoke(serve, { params: { file: `${jpeg.id}-1024.jpg` } })
    expect(served.status).toBe(200)
    expect(served.response.headers.get('Content-Type')).toBe('image/jpeg')
    expect(served.response.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(served.response.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable')
    expect((await invoke(serve, { params: { file: `${webp.id}-640.webp` } })).response.headers.get('Content-Type')).toBe('image/webp')
  })

  it.each([
    ['a PNG', () => fakePng(640, 480), 400],
    ['an SVG', () => fakeSvg(), 400],
    ['an empty body', () => new Uint8Array(0), 400],
    ['a file whose width is not the one asked for', () => fakeWebp(800, 600), 400],
    ['a file over 400 KB', () => padded(fakeWebp(640, 480), 400 * 1024 + 1), 413],
    ['a file that cannot be walked', () => fakeJpeg(640, 480).slice(0, 40), 400],
  ])('refuses %s, with nothing stored', async (_what, make, status) => {
    const admin = await seedAdmin()
    const r = await upload(admin, make())
    expect(r.status).toBe(status)
    expect((await r.json<{ error: string }>()).error.length).toBeGreaterThan(0)
    expect(await stored()).toHaveLength(0)
  })

  it('judges the bytes, whatever the header says', async () => {
    const admin = await seedAdmin()
    const r = await invoke(uploadFile, { method: 'POST', as: admin, bytes: fakeSvg(), path: '/api/admin/site-photos/files?slot=homeTop&width=640', headers: { 'Content-Type': 'image/webp', 'CF-Connecting-IP': ip() } })
    expect(r.status).toBe(400)
    expect(await stored()).toHaveLength(0)
  })

  it('refuses an unknown place, a width not kept, a bad id and a mix of types for one photo', async () => {
    const admin = await seedAdmin()
    const post = (path: string, file = fakeWebp(640, 480)) => invoke(uploadFile, { method: 'POST', as: admin, bytes: file, path, headers: { 'CF-Connecting-IP': ip() } })
    expect((await post('/api/admin/site-photos/files?slot=nowhere&width=640')).status).toBe(400)
    expect((await post('/api/admin/site-photos/files?slot=homeTop&width=800')).status).toBe(400)
    expect((await post('/api/admin/site-photos/files?slot=homeTop&width=640&id=../x')).status).toBe(400)
    const first = await expectContract(await upload(admin, fakeWebp(640, 480)), UPLOAD)
    expect((await upload(admin, fakeJpeg(1024, 768), 1024, first.id)).status).toBe(400)
  })

  it('counts calls against an hourly limit for one member', async () => {
    const admin = await seedAdmin()
    const address = ip()
    const call = () => invoke(uploadFile, { method: 'POST', as: admin, bytes: new Uint8Array(0), path: '/api/admin/site-photos/files?slot=homeTop&width=640', headers: { 'CF-Connecting-IP': address } })
    for (let i = 0; i < FILE_CALLS_PER_HOUR; i += 1) expect((await call()).status).toBe(400)
    expect((await call()).status).toBe(429)
    expect(SAVES_PER_HOUR).toBeGreaterThan(0)
  })
})

describe('saving a place', () => {
  it('keeps a place in its order, writes the row with its log row, and answers the page with the value', async () => {
    const admin = await seedAdmin()
    const a = await uploadAll(admin)
    const b = await uploadAll(admin, true)
    const r = await save(admin, 'homeTop', value([photo(a), photo(b, { type: 'jpg', alt: 'A second, secret description' })], true))
    expect(r.status).toBe(200)
    const page = await expectContract(r, SAVE)
    expect(page.slots[0].id).toBe('homeTop')
    expect(page.slots[0].value?.photos.map((p) => p.id)).toEqual([a, b])
    expect(page.slots[0].value?.randomOrder).toBe(true)
    expect(page.slots[0].changedAt).not.toBeNull()
    expect((await expectContract(await readPage(admin), PAGE)).slots[0].value?.photos).toHaveLength(2)

    const rows = await logRows()
    expect(rows).toHaveLength(1)
    const detail = JSON.parse(rows[0].detail)
    expect(detail).toMatchObject({ setting: 'sitePhotos', from: 'Home page top: built-in picture', to: 'Home page top: 2 photos, random order' })
    expect(rows[0].detail).not.toContain('secret')
    expect(rows[0].detail).not.toContain('Release forms')
  })

  it('writes nothing for a save that changes nothing', async () => {
    const admin = await seedAdmin()
    const a = await uploadAll(admin)
    expect((await save(admin, 'homeTop', value([photo(a)]))).status).toBe(200)
    expect((await save(admin, 'homeTop', value([photo(a)]))).status).toBe(200)
    expect(await logRows()).toHaveLength(1)
  })

  it.each([
    ['no description', { alt: ' ' }, PHOTO_WORDS.alt],
    ['no right to use it', { rightsOk: false }, PHOTO_WORDS.rights],
    ['people shown without their agreement', { peopleShown: true, peopleAgreed: false }, PHOTO_WORDS.people],
    ['people shown with no softening', { peopleShown: true, softening: 'none' }, PHOTO_WORDS.softening],
  ])('refuses a photo with %s, in words, and keeps what was there', async (_what, over, words) => {
    const admin = await seedAdmin()
    const a = await uploadAll(admin)
    const r = await save(admin, 'homeTop', value([photo(a, over)]))
    expect(r.status).toBe(400)
    expect((await r.json<{ error: string }>()).error).toBe(words)
    expect((await expectContract(await readPage(admin), PAGE)).slots[0].value).toBeNull()
    expect(await logRows()).toHaveLength(0)
  })

  it('refuses a photo whose sizes are not all stored, an unknown place and a sixth photo', async () => {
    const admin = await seedAdmin()
    const a = await uploadAll(admin)
    const half = (await expectContract(await upload(admin, fakeWebp(640, 480)), UPLOAD)).id
    expect(await (await save(admin, 'homeTop', value([photo(half)]))).json()).toEqual({ error: PHOTO_WORDS.missing })
    expect((await save(admin, 'nowhere', value([photo(a)]))).status).toBe(400)
    const six = ['1', '2', '3', '4', '5', '6'].map((c) => photo(c.repeat(32)))
    expect((await save(admin, 'homeTop', value(six))).status).toBe(400)
    expect((await save(admin, 'homeTop', { randomOrder: false, photos: [{ ...photo(a), extra: 1 }] })).status).toBe(400)
  })

  it('deletes the files a save stops using, keeps the ones it still names, and a removal puts the built-in picture back', async () => {
    const admin = await seedAdmin()
    const a = await uploadAll(admin)
    const b = await uploadAll(admin)
    await save(admin, 'homeTop', value([photo(a), photo(b)]))
    expect(await stored()).toHaveLength(6)
    await save(admin, 'homeTop', value([photo(b)]))
    expect((await stored()).sort()).toEqual([1024, 1600, 640].map((w) => photoKeyOf(b, w, 'webp')).sort())
    const cleared = await expectContract(await save(admin, 'homeTop', null), PAGE)
    expect(cleared.slots[0].value).toBeNull()
    expect(await stored()).toHaveLength(0)
    expect((await logRows()).map((r) => JSON.parse(r.detail).to)).toEqual(['Home page top: 2 photos, in order', 'Home page top: 1 photo', 'Home page top: built-in picture'])
  })
})

describe('removing an upload', () => {
  it('deletes the sizes of an upload no place uses, and keeps those a saved place names', async () => {
    const admin = await seedAdmin()
    const loose = await uploadAll(admin)
    const used = await uploadAll(admin)
    await save(admin, 'homeTop', value([photo(used)]))
    expect(await expectContract(await remove(admin, used), REMOVE)).toEqual({ deleted: false })
    expect(await stored()).toHaveLength(6)
    expect(await expectContract(await remove(admin, loose), REMOVE)).toEqual({ deleted: true })
    expect(await stored()).toHaveLength(3)
    expect((await invoke(removeFiles, { method: 'DELETE', as: admin, body: { id: '../x' } })).status).toBe(400)
  })
})

describe('what a visitor may read', () => {
  it('answers null for a place left to its built-in picture and, for one with photos, only what a page draws', async () => {
    const admin = await seedAdmin()
    expect(await expectContract(await invoke(publicGet), PUBLIC)).toEqual({ slots: { homeTop: null } })
    const a = await uploadAll(admin)
    await save(admin, 'homeTop', value([photo(a)], true))
    const r = await invoke(publicGet)
    expect(r.response.headers.get('Cache-Control')).toContain('public')
    const answer = await expectContract(r, PUBLIC)
    expect(answer.slots.homeTop?.randomOrder).toBe(true)
    expect(Object.keys(answer.slots.homeTop!.photos[0]).sort()).toEqual(['alt', 'focusX', 'focusY', 'height', 'id', 'scrim', 'type', 'width', 'widths'])
    expect(JSON.stringify(answer)).not.toContain('Release forms')
  })

  it('serves only the site\'s own file pattern and 404s a file that is not there', async () => {
    const id = 'f'.repeat(32)
    for (const file of ['..%2Fx', `${id}-800.webp`, `${id}-640.png`, `${id}-640.webp`, 'x']) expect((await invoke(serve, { params: { file } })).status).toBe(404)
  })
})

describe('privacy softening', () => {
  it('lets a photo with no people be saved at none, Light or Medium, and refuses none for people, whoever saves it', async () => {
    const admin = await seedAdmin()
    const president = await seedMember()
    await seatFor('president', president)
    const a = await uploadAll(admin)
    for (const who of [admin, president]) {
      const refused = await save(who, 'homeTop', value([photo(a, { peopleShown: true, softening: 'none' })]))
      expect(refused.status).toBe(400)
      expect((await refused.json<{ error: string }>()).error).toBe(PHOTO_WORDS.softening)
    }
    for (const softening of ['none', 'light', 'medium']) {
      const ok = await save(admin, 'homeTop', value([photo(a, { peopleShown: false, peopleAgreed: false, softening })]))
      expect(ok.status).toBe(200)
      expect((await expectContract(ok, SAVE)).slots[0].value?.photos[0].softening).toBe(softening)
    }
    expect((await save(admin, 'homeTop', value([photo(a, { softening: 'strong' })]))).status).toBe(400)
  })

  it('does not hand the softening to a visitor, and logs a change of it without content', async () => {
    const admin = await seedAdmin()
    const a = await uploadAll(admin)
    await save(admin, 'homeTop', value([photo(a, { peopleShown: false, peopleAgreed: false, softening: 'none' })]))
    await save(admin, 'homeTop', value([photo(a, { peopleShown: false, peopleAgreed: false, softening: 'medium' })]))
    const answer = await expectContract(await invoke(publicGet), PUBLIC)
    expect(JSON.stringify(answer)).not.toContain('softening')
    const changes = (await logRows()).map((r) => JSON.parse(r.detail).changes as string)
    expect(changes.at(-1)).toBe('Home page top: one photo edited, softening changed')
    expect((await logRows()).map((r) => r.detail).join('')).not.toMatch(/medium|"none"/i)
  })
})
