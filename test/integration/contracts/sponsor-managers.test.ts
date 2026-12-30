// test/integration/contracts/sponsor-managers.test.ts
//
// Who may manage the sponsors (requireSponsorManager in functions/utils/auth.ts), through the real handlers: GET and PUT
// /api/admin/site-settings/sponsors and POST and DELETE /api/admin/site-settings/sponsors/logo. An LCA admin, the holder of
// the President seat and the holder of the Media manager seat, each with the second sign-in step; nobody else. The seats are
// read at each request. SITE_SETTINGS_ON and SPONSORS_ON are read through getters on the mocked
// functions/utils/siteSettingsSwitch. Every name here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestGet, onRequestPut } from '../../../functions/api/admin/site-settings/sponsors'
import { onRequestDelete, onRequestPost } from '../../../functions/api/admin/site-settings/sponsors/logo'
import { SPONSORS_SECOND_FACTOR } from '../../../functions/utils/auth'
import { clearSiteSettingsCache } from '../../../functions/utils/siteSettings'
import { seedAdmin, seedMember, seedSeat } from '../factories'
import { invoke, resetHarness } from '../harness'
import { fakePng } from '../../shared/logoFiles'

vi.mock('../../../functions/utils/siteSettingsSwitch', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../functions/utils/siteSettingsSwitch')>()),
  SITE_SETTINGS_ON: true,
  SPONSORS_ON: true,
}))

const SETTING = {
  eventSeconds: 10, sponsorSeconds: 6, randomOrder: false, packageUrl: '',
  sponsors: [{ name: 'Sample Sponsor', link: 'https://example.org/a', logo: 'https://example.org/a.png', message: '', label: '', activeFrom: '', activeUntil: '', order: 1, level: 'champion', showUntil: '' }],
}

const read = (as: string | undefined, aal: 'aal1' | 'aal2' = 'aal2') => invoke(onRequestGet, { as, aal })
const save = (as: string | undefined, aal: 'aal1' | 'aal2' = 'aal2') => invoke(onRequestPut, { method: 'PUT', as, aal, body: { value: SETTING } })
const upload = (as: string | undefined, aal: 'aal1' | 'aal2' = 'aal2') =>
  invoke(onRequestPost, { method: 'POST', as, aal, bytes: fakePng(400, 150), headers: { 'Content-Type': 'image/png', 'CF-Connecting-IP': `198.18.${Math.floor(Math.random() * 256)}.2` } })
const remove = (as: string | undefined, aal: 'aal1' | 'aal2' = 'aal2') => invoke(onRequestDelete, { method: 'DELETE', as, aal, body: { logo: `/api/sponsor-logos/${'e'.repeat(32)}.png` } })

const CALLS = { 'read the sponsors': read, 'save the sponsors': save, 'upload a logo': upload, 'remove a logo': remove }

const stored = async () => (await env.CLUB_LOGOS.list({ prefix: 'sponsors/' })).objects.length
const rows = async () => (await env.DB.prepare("SELECT COUNT(*) AS n FROM site_settings WHERE key = 'setting.sponsors'").first<{ n: number }>())!.n

/** A member holding the seat with this link name now: the seat the migrations seeded when there is one, else a new one. */
async function holder(slug: string, over: { role?: 'member' | 'lca_observer' | 'lca_officer' } = {}, seat: { isActive?: boolean } = {}) {
  const id = await seedMember(over)
  const found = await env.DB.prepare('SELECT id FROM board_members WHERE slug = ?').bind(slug).first<{ id: string }>()
  if (found) {
    await env.DB.prepare("INSERT INTO board_seat_assignments (id, seat_id, member_id, started_at) VALUES (?, ?, ?, datetime('now'))").bind(`term-${id}`, found.id, id).run()
  } else {
    await seedSeat({ slug, role: 'Sample seat', ...seat }, [id])
  }
  return id
}

beforeEach(async () => {
  resetHarness()
  clearSiteSettingsCache()
  await env.DB.prepare("DELETE FROM board_seat_assignments WHERE id LIKE 'term-%'").run()
  await env.DB.prepare("DELETE FROM board_members WHERE id LIKE 'seat-%'").run()
  await env.DB.prepare("DELETE FROM site_settings WHERE key LIKE 'setting.%'").run()
  for (const object of (await env.CLUB_LOGOS.list({ prefix: 'sponsors/' })).objects) await env.CLUB_LOGOS.delete(object.key)
})

describe('who may manage the sponsors', () => {
  // The second step is asked of the seats only while the authenticator switch is on (seat-step-switch.test.ts holds both).
  beforeEach(async () => {
    await env.DB.prepare(`INSERT OR REPLACE INTO site_settings (key, value) VALUES ('setting.seatSecondStep', '{"value":"on","events":[]}')`).run()
    clearSiteSettingsCache()
  })

  for (const [what, call] of Object.entries(CALLS)) {
    describe(what, () => {
      it('lets in an LCA admin', async () => {
        expect((await call(await seedAdmin())).status).toBe(200)
      })
      it('lets in the holder of the President seat, whatever their role', async () => {
        expect((await call(await holder('president'))).status).toBe(200)
        expect((await call(await holder('president', { role: 'lca_observer' }))).status).toBe(200)
        expect((await call(await holder('president', { role: 'lca_officer' }))).status).toBe(200)
      })
      it('lets in the holder of the Media manager seat, whatever their role', async () => {
        expect((await call(await holder('media-manager'))).status).toBe(200)
        expect((await call(await holder('media-manager', { role: 'lca_observer' }))).status).toBe(200)
      })
      it('refuses a visitor with 401', async () => {
        expect((await call(undefined)).status).toBe(401)
      })
      it('refuses a plain member with 403', async () => {
        expect((await call(await seedMember())).status).toBe(403)
      })
      it('refuses an observer and an officer who hold no seat', async () => {
        expect((await call(await seedMember({ role: 'lca_observer' }))).status).toBe(403)
        expect((await call(await seedMember({ role: 'lca_officer' }))).status).toBe(403)
      })
      it('refuses the holder of another seat, the Treasurer among them', async () => {
        for (const slug of ['treasurer', 'secretary', 'vice-president', 'media-manager-2']) expect((await call(await holder(slug))).status, slug).toBe(403)
      })
      it('refuses a holder whose term has ended, and a holder of an inactive seat', async () => {
        const ended = await holder('president')
        await env.DB.prepare("UPDATE board_seat_assignments SET ended_at = datetime('now', '-1 day') WHERE member_id = ?").bind(ended).run()
        expect((await call(ended)).status).toBe(403)
        expect((await call(await holder('media-manager', {}, { isActive: false }))).status).toBe(403)
      })
      it('asks every one of the three for the second sign-in step, in words for a seat holder', async () => {
        for (const id of [await seedAdmin(), await holder('president'), await holder('media-manager')]) {
          const answer = await call(id, 'aal1')
          expect(answer.status).toBe(403)
          expect((await answer.json<{ mfaRequired?: boolean }>()).mfaRequired).toBe(true)
        }
        expect((await (await call(await holder('president'), 'aal1')).json<{ error: string }>()).error).toBe(SPONSORS_SECOND_FACTOR)
      })
    })
  }
})

describe('what a seat holder changes is kept as an admin\'s is', () => {
  it('saves for the President, the Media manager and an admin alike, with each one named in the log', async () => {
    for (const id of [await holder('president'), await holder('media-manager'), await seedAdmin()]) {
      await env.DB.prepare("DELETE FROM site_settings WHERE key = 'setting.sponsors'").run()
      clearSiteSettingsCache()
      expect((await save(id)).status).toBe(200)
      expect(await rows()).toBe(1)
      const log = await env.DB.prepare("SELECT actor_id FROM admin_audit_log WHERE action = 'site_setting_set' ORDER BY created_at DESC, rowid DESC LIMIT 1").first<{ actor_id: string }>()
      expect(log?.actor_id).toBe(id)
    }
  })

  it('stores an upload from a seat holder, and a refused person stores nothing', async () => {
    expect((await upload(await seedMember())).status).toBe(403)
    expect(await stored()).toBe(0)
    expect((await upload(await holder('media-manager'))).status).toBe(200)
    expect(await stored()).toBe(1)
  })

  it('writes nothing for a plain member or an observer without a seat', async () => {
    expect((await save(await seedMember())).status).toBe(403)
    expect((await save(await seedMember({ role: 'lca_observer' }))).status).toBe(403)
    expect(await rows()).toBe(0)
  })
})
