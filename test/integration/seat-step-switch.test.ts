// test/integration/seat-step-switch.test.ts
//
// The mail archive, sponsors and site photos follow the authenticator switch (Admin, Site settings): off, a seat's
// holder needs only their password; on, they need the code. An LCA admin needs it either way.
import { beforeEach, describe, expect, it } from 'vitest'
import { env } from 'cloudflare:test'
import { invoke, resetHarness, type Aal } from './harness'
import { seedAdmin, seedMember, seedSeat } from './factories'
import { onRequestGet as archiveList } from '../../functions/api/admin/mail-archive'
import { onRequestPut as routeSave } from '../../functions/api/admin/mail-archive/routes'
import { onRequestGet as sponsorsGet } from '../../functions/api/admin/site-settings/sponsors'
import { onRequestGet as photosGet } from '../../functions/api/admin/site-photos'
import { onRequestPatch as settingsPatch } from '../../functions/api/admin/site-settings'
import { clearSiteSettingsCache } from '../../functions/utils/siteSettings'

beforeEach(async () => {
  resetHarness()
  await env.DB.prepare(`DELETE FROM site_settings WHERE key = 'setting.seatSecondStep'`).run()
  clearSiteSettingsCache()
})

async function holder(slug: string): Promise<string> {
  const memberId = await seedMember()
  const seat = await env.DB.prepare('SELECT id FROM board_members WHERE slug = ?').bind(slug).first<{ id: string }>()
  if (!seat) await seedSeat({ slug }, [memberId])
  else {
    await env.DB.prepare('UPDATE board_members SET is_active = 1 WHERE id = ?').bind(seat.id).run()
    await env.DB.prepare(`INSERT INTO board_seat_assignments (id, seat_id, member_id, started_at) VALUES (?, ?, ?, datetime('now'))`)
      .bind(`term-${memberId}-${slug}`, seat.id, memberId).run()
  }
  return memberId
}

const turn = async (value: 'on' | 'off') => {
  const answer = await invoke(settingsPatch as never, { method: 'PATCH', as: await seedAdmin(), body: { name: 'seatSecondStep', value } })
  expect(answer.status).toBe(200)
}

const AREAS = {
  'the mail archive': { call: (as: string, aal: Aal) => invoke(archiveList as never, { as, aal, path: '/api/admin/mail-archive' }), seats: ['president', 'secretary-treasurer'] },
  'the forwarding addresses': { call: (as: string, aal: Aal) => invoke(routeSave as never, { method: 'PUT', as, aal, body: { address: 'info', destinations: ['a@sample.test.lca'] } }), seats: ['president'] },
  sponsors: { call: (as: string, aal: Aal) => invoke(sponsorsGet as never, { as, aal }), seats: ['president', 'media-manager'] },
  'site photos': { call: (as: string, aal: Aal) => invoke(photosGet as never, { as, aal }), seats: ['president', 'media-manager'] },
}

describe.each(Object.entries(AREAS))('%s', (_name, { call, seats }) => {
  it.each(seats)('asks the %s seat for the code only while the switch is on', async (slug) => {
    const who = await holder(slug)
    expect((await call(who, 'aal1')).status).toBe(200)
    await turn('on')
    const refused = await call(who, 'aal1')
    expect(refused.status).toBe(403)
    expect(await refused.response.json()).toMatchObject({ mfaRequired: true })
    expect((await call(who, 'aal2')).status).toBe(200)
    await turn('off')
    expect((await call(who, 'aal1')).status).toBe(200)
  })

  it.each(['off', 'on'] as const)('asks an LCA admin for it with the switch %s', async (value) => {
    const admin = await seedAdmin()
    await turn(value)
    expect((await call(admin, 'aal1')).status).toBe(403)
    expect((await call(admin, 'aal2')).status).toBe(200)
  })
})
