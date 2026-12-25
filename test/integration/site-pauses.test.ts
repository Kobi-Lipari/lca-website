// test/integration/site-pauses.test.ts
//
// The control room's pauses (sitePauses) on D1, through the real handlers:
// - while the switch is off, as it ships, no pause can be turned on, Site settings does not list them, and a pause
//   that is stored applies nowhere;
// - with it on, a pause is turned on only by an LCA admin with the second sign-in step, and only with a reason: no
//   sign-in, a member, a role that looks only, an admin without the second step and an admin with no reason are each
//   refused, and nothing is stored or logged for any of them;
// - a pause that is turned on is stored with its line in the log (who, the value before and after, the reason), and
//   turning it back off is logged the same way;
// - while paused, each endpoint of the paused part answers 503 with the visitor's words before it reads, writes or
//   calls anything, and the other parts keep running; turned back on, the part runs again.
// Every person, address and event here is made up.
import { onRequestPost as clubContactPost } from '../../functions/api/clubs/[id]/contact'
import { onRequestPost as clubReportPost } from '../../functions/api/clubs/[id]/reports'
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PAUSE_SETTINGS, PAUSE_VISITOR_WORDS, type PauseSetting } from '../../domain/settings/siteSettings'
import { onRequestGet as settingsGet, onRequestPatch as settingsPatch, onRequestPut as settingsPut, PAUSE_NEEDS_REASON_WORDS, SITE_SETTING_ACTION } from '../../functions/api/admin/site-settings'
import { onRequestPost as reportPost } from '../../functions/api/clubs/reports'
import { onRequestPost as contactPost } from '../../functions/api/contact'
import { onRequestPost as donationPost } from '../../functions/api/donations/checkout'
import { onRequestPost as feedPost } from '../../functions/api/feed-stale-report'
import { onRequestGet as meGet, onRequestPatch as mePatch, onRequestPost as mePost } from '../../functions/api/me'
import { onRequestPost as membershipPost } from '../../functions/api/membership/checkout'
import { onRequestGet as publicSettingsGet } from '../../functions/api/site-settings'
import { upsertMemberFromAuth } from '../../functions/utils/admin/members'
import { onRequestPost as entryPost } from '../../functions/api/registrations'
import { onRequestPost as payPost } from '../../functions/api/registrations/[id]/pay'
import { onRequestPost as scanPost } from '../../functions/api/scan/index'
import { onRequestPost as scanJobPost } from '../../functions/api/scan/jobs/index'
import { onRequestPost as supportPost } from '../../functions/api/support'
import { loadControls } from '../../functions/utils/admin/controlRoom'
import { pausedNow, pauseRefusal, readPauseWords } from '../../functions/utils/pauses'
import { clearSiteSettingsCache, settingKey } from '../../functions/utils/siteSettingsRead'
import { seedAdmin, seedMember, seedRegistration, seedTournament } from './factories'
import { invoke, resetHarness, stripeSessions } from './harness'

const flags = vi.hoisted(() => ({ pauses: false }))
vi.mock('../../functions/utils/admin/controlRoomSwitch', () => ({
  CONTROL_ROOM_ON: false,
  JOB_RUNS_ON: false,
  WELLNESS_VIEW_ON: false,
  SCHEDULED_CHANGES_ON: false,
  get PAUSES_ON() {
    return flags.pauses
  },
}))

type Level = 'aal1' | 'aal2'
const change = (as: string | undefined, name: string, value: string, reason?: string, aal: Level = 'aal2') =>
  invoke(settingsPatch, { method: 'PATCH', as, aal, body: { name, value, ...(reason === undefined ? {} : { reason }) } })
const stored = async (name: PauseSetting) => (await env.DB.prepare('SELECT value FROM site_settings WHERE key = ?').bind(settingKey(name)).first<{ value: string }>())?.value ?? null
const logRows = async () => (await env.DB.prepare('SELECT actor_id, detail FROM admin_audit_log WHERE action = ? ORDER BY created_at, rowid').bind(SITE_SETTING_ACTION).all<{ actor_id: string; detail: string }>()).results
/** A pause written straight to the database, as a change made earlier would have left it. */
async function storePause(name: PauseSetting, value: 'on' | 'off' = 'on') {
  await env.DB.prepare('INSERT OR REPLACE INTO site_settings (key, value) VALUES (?, ?)').bind(settingKey(name), JSON.stringify({ value })).run()
  clearSiteSettingsCache()
}
const count = async (table: string) => (await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>())!.n

beforeEach(async () => {
  resetHarness()
  flags.pauses = false
  await env.DB.prepare('DELETE FROM site_settings').run()
  await env.DB.prepare('DELETE FROM admin_audit_log').run()
  clearSiteSettingsCache()
})

describe('while the switch is off, as it ships', () => {
  it('no pause can be turned on, and nothing is stored or logged', async () => {
    const admin = await seedAdmin()
    for (const name of PAUSE_SETTINGS) {
      const answer = await change(admin, name, 'on', 'A made-up reason')
      expect(answer.status, name).toBe(409)
      expect(await stored(name), name).toBeNull()
    }
    expect(await logRows()).toEqual([])
  })

  it('Site settings does not list the pauses', async () => {
    const body = await (await invoke(settingsGet, { as: await seedAdmin() })).json<{ settings: { name: string }[] }>()
    expect(body.settings.length).toBeGreaterThan(0)
    for (const name of PAUSE_SETTINGS) expect(body.settings.map((s) => s.name)).not.toContain(name)
  })

  it('a stored pause applies nowhere', async () => {
    for (const name of PAUSE_SETTINGS) {
      await storePause(name)
      expect(await pausedNow(env.DB, name), name).toBe(false)
      expect(await pauseRefusal(env.DB, name), name).toBeNull()
    }
    expect((await invoke(donationPost, { method: 'POST', body: { amount: 25 } })).status).toBe(200)
    expect((await invoke(scanPost, { method: 'POST' })).status).toBe(401)
    expect((await invoke(mePost, { method: 'POST', as: 'fresh-off-1' })).status).toBe(201)
  })
})

describe('turning a pause on or off', () => {
  beforeEach(() => {
    flags.pauses = true
  })

  it.each(PAUSE_SETTINGS)('%s: refused without a sign-in, for a member, for a role that looks only and without the second sign-in step', async (name) => {
    const admin = await seedAdmin()
    expect((await change(undefined, name, 'on', 'A reason')).status).toBe(401)
    expect((await change(await seedMember(), name, 'on', 'A reason')).status).toBe(403)
    expect((await change(await seedMember({ role: 'lca_observer' }), name, 'on', 'A reason')).status).toBe(403)
    expect((await change(await seedMember({ role: 'lca_officer' }), name, 'on', 'A reason')).status).toBe(403)
    expect((await change(await seedMember({ role: 'tournament_director' }), name, 'on', 'A reason')).status).toBe(403)
    expect((await change(admin, name, 'on', 'A reason', 'aal1')).status).toBe(403)
    expect(await stored(name)).toBeNull()
    expect(await logRows()).toEqual([])
    clearSiteSettingsCache()
    expect(await pausedNow(env.DB, name)).toBe(false)
  })

  it.each(PAUSE_SETTINGS)('%s: refused with no reason, or a reason of spaces alone', async (name) => {
    const admin = await seedAdmin()
    for (const reason of [undefined, '', '   ']) {
      const answer = await change(admin, name, 'on', reason)
      expect(answer.status).toBe(400)
      expect((await answer.json<{ error: string }>()).error).toBe(PAUSE_NEEDS_REASON_WORDS)
    }
    expect(await stored(name)).toBeNull()
    expect(await logRows()).toEqual([])
  })

  it('refuses a value a pause cannot hold', async () => {
    expect((await change(await seedAdmin(), 'paymentsPaused', 'all', 'A reason')).status).toBe(400)
    expect(await stored('paymentsPaused')).toBeNull()
  })

  it('an admin with the second step and a reason pauses, and the log says who, what and why; turning it back on is logged too', async () => {
    const admin = await seedAdmin()
    const on = await change(admin, 'paymentsPaused', 'on', '  Card errors reported at checkout.  ')
    expect(on.status).toBe(200)
    expect(JSON.parse((await stored('paymentsPaused'))!)).toMatchObject({ value: 'on' })
    expect(await pausedNow(env.DB, 'paymentsPaused')).toBe(true)
    expect(await pausedNow(env.DB, 'scanPaused')).toBe(false)
    const page = await on.json<{ settings: { name: string; group: string; value: string }[] }>()
    expect(page.settings.find((s) => s.name === 'paymentsPaused')).toMatchObject({ group: 'Pauses', value: 'on' })

    const off = await change(admin, 'paymentsPaused', 'off')
    expect(off.status).toBe(200)
    expect(await pausedNow(env.DB, 'paymentsPaused')).toBe(false)

    const log = await logRows()
    expect(log.map((r) => r.actor_id)).toEqual([admin, admin])
    expect(log.map((r) => JSON.parse(r.detail))).toEqual([
      { setting: 'paymentsPaused', from: 'Off', to: 'On', events: [], reason: 'Card errors reported at checkout.' },
      { setting: 'paymentsPaused', from: 'On', to: 'Off', events: [], reason: null },
    ])
  })

  it('the control room lists each pause as it stands, with when it changed and no person', async () => {
    const admin = await seedMember({ role: 'lca_admin', fullName: 'Madeup Adminname' })
    await change(admin, 'formsPaused', 'on', 'A made-up reason')
    const { pauses } = await loadControls(env.DB)
    expect(pauses.map((p) => [p.name, p.paused])).toEqual([['emailPaused', false], ['paymentsPaused', false], ['scanPaused', false], ['formsPaused', true], ['signupsPaused', false]])
    expect(pauses[3].changedAt).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
    expect(pauses[3].visitorWords).toBe(PAUSE_VISITOR_WORDS.formsPaused)
    expect(pauses[0]).toMatchObject({ visitorWords: null, changedAt: null })
    expect(JSON.stringify(pauses)).not.toContain('Adminname')
    flags.pauses = false
    expect((await loadControls(env.DB)).pauses.map((p) => p.name)).toEqual(['emailPaused'])
  })

  it('pausing what is already paused writes no second line', async () => {
    const admin = await seedAdmin()
    await change(admin, 'scanPaused', 'on', 'First')
    expect((await change(admin, 'scanPaused', 'on', 'Again')).status).toBe(200)
    expect(await logRows()).toHaveLength(1)
  })
})

describe('while a part is paused', () => {
  beforeEach(() => {
    flags.pauses = true
  })

  const refused = async (answer: Awaited<ReturnType<typeof invoke>>, name: PauseSetting, what: string) => {
    expect(answer.status, what).toBe(503)
    expect(await answer.json(), what).toEqual({ error: PAUSE_VISITOR_WORDS[name], paused: name })
    expect(answer.response.headers.get('Cache-Control'), what).toBe('no-store')
  }

  it('payments: no checkout is started for a membership, a donation, a new entry or an unpaid one, and nothing is written', async () => {
    const member = await seedMember()
    const tournament = await seedTournament({ date: '2099-03-06', sections: [{ name: 'Open', entryFee: 25 }, { name: 'Free', entryFee: 0 }] })
    const unpaid = await seedRegistration({ tournamentId: tournament, memberId: await seedMember(), paymentStatus: 'pending' })
    const owner = (await env.DB.prepare('SELECT member_id FROM registrations WHERE id = ?').bind(unpaid).first<{ member_id: string }>())!.member_id
    await env.DB.prepare(`INSERT INTO payments (id, member_id, amount, type, reference_id, status) VALUES ('pay-pause-1', ?, 25, 'tournament', ?, 'pending')`).bind(owner, unpaid).run()
    const before = { payments: await count('payments'), registrations: await count('registrations') }

    await storePause('paymentsPaused')
    await refused(await invoke(membershipPost, { method: 'POST', as: member, body: { tier: 'adult' } }), 'paymentsPaused', 'membership')
    await refused(await invoke(donationPost, { method: 'POST', body: { amount: 25 } }), 'paymentsPaused', 'donation')
    await refused(await invoke(entryPost, { method: 'POST', as: member, body: { tournamentId: tournament, section: 'Open' } }), 'paymentsPaused', 'entry')
    await refused(await invoke(payPost, { method: 'POST', as: owner, params: { id: unpaid } }), 'paymentsPaused', 'pay')
    expect(stripeSessions).toEqual([])
    expect({ payments: await count('payments'), registrations: await count('registrations') }).toEqual(before)
    expect((await env.DB.prepare(`SELECT checkout_at FROM payments WHERE id = 'pay-pause-1'`).first<{ checkout_at: string | null }>())!.checkout_at).toBeNull()

    // The other parts keep running, and a wrong request is still told what is wrong with it.
    expect((await invoke(donationPost, { method: 'POST', body: { amount: 0 } })).status).toBe(400)
    expect((await invoke(membershipPost, { method: 'POST', body: { tier: 'adult' } })).status).toBe(401)
    expect((await invoke(scanPost, { method: 'POST' })).status).toBe(401)

    await storePause('paymentsPaused', 'off')
    expect((await invoke(donationPost, { method: 'POST', body: { amount: 25 } })).status).toBe(200)
    expect(stripeSessions).toHaveLength(1)
  })

  it('payments: a free entry still goes through', async () => {
    const member = await seedMember({ uscfId: '12345678' })
    const tournament = await seedTournament({ date: '2099-03-06', sections: [{ name: 'Free', entryFee: 0 }], entryFee: 0 })
    await storePause('paymentsPaused')
    const answer = await invoke(entryPost, { method: 'POST', as: member, body: { tournamentId: tournament, section: 'Free' } })
    expect(answer.status).not.toBe(503)
    expect(answer.status).toBeLessThan(300)
  })

  it('scanning: both ways in are closed before the sign-in is read, and open again once it is turned back on', async () => {
    await storePause('scanPaused')
    await refused(await invoke(scanPost, { method: 'POST' }), 'scanPaused', 'scan')
    await refused(await invoke(scanJobPost, { method: 'POST' }), 'scanPaused', 'scan job')
    expect((await invoke(donationPost, { method: 'POST', body: { amount: 25 } })).status).toBe(200)
    await storePause('scanPaused', 'off')
    expect((await invoke(scanPost, { method: 'POST' })).status).not.toBe(503)
    expect((await invoke(scanJobPost, { method: 'POST' })).status).not.toBe(503)
  })

  it('public forms: Contact, club reports, new support messages and the feed report take nothing, and nothing is kept or sent', async () => {
    const before = { contact: await count('contact_messages'), tickets: await count('support_tickets') }
    await storePause('formsPaused')
    const message = { name: 'Made Up', email: 'made.up@sample.test.lca', subject: 'A question', message: 'A made-up message of some length.' }
    await refused(await invoke(contactPost, { method: 'POST', body: message }), 'formsPaused', 'contact')
    await refused(await invoke(reportPost, { method: 'POST', body: { clubId: 'none', message: 'x' } }), 'formsPaused', 'club report')
    await refused(await invoke(supportPost, { method: 'POST', as: await seedMember(), body: { subject: 'Help', message: 'A made-up message.' } }), 'formsPaused', 'support')
    await refused(await invoke(feedPost, { method: 'POST', body: {} }), 'formsPaused', 'feed report')
    // A message to one club, and a report about one club's listing: paused with the rest, before the body is read.
    await refused(await invoke(clubContactPost, { method: 'POST', params: { id: 'any-club' }, body: {} }), 'formsPaused', 'message to a club')
    await refused(await invoke(clubReportPost, { method: 'POST', params: { id: 'any-club' }, body: {} }), 'formsPaused', 'report about a club')
    expect({ contact: await count('contact_messages'), tickets: await count('support_tickets') }).toEqual(before)
    await storePause('formsPaused', 'off')
    for (const [what, post] of [['contact', contactPost], ['club report', reportPost], ['feed report', feedPost]] as const) {
      expect((await invoke(post, { method: 'POST', body: {} })).status, what).not.toBe(503)
    }
  })

  it('new sign-ups: a first sign-in gets no record and is told why, on every way in; people with an account are untouched', async () => {
    const existing = await seedMember()
    const has = async (id: string) => (await env.DB.prepare('SELECT id FROM members WHERE id = ?').bind(id).first()) !== null
    await storePause('signupsPaused')
    await refused(await invoke(meGet, { as: 'fresh-pause-1' }), 'signupsPaused', 'GET me')
    await refused(await invoke(mePost, { method: 'POST', as: 'fresh-pause-1' }), 'signupsPaused', 'POST me')
    await refused(await invoke(mePatch, { method: 'PATCH', as: 'fresh-pause-1', body: { name: 'Made Up' } }), 'signupsPaused', 'PATCH me')
    await refused(await invoke(membershipPost, { method: 'POST', as: 'fresh-pause-1', body: { tier: 'adult' } }), 'signupsPaused', 'a signed-in endpoint')
    expect(await has('fresh-pause-1')).toBe(false)
    expect(stripeSessions).toEqual([])

    // Someone with an account signs in and uses the site as usual.
    expect((await invoke(meGet, { as: existing })).status).toBe(200)
    // Where signing in is optional, a first sign-in counts as a guest: the gift goes through and no record is made.
    expect((await invoke(donationPost, { method: 'POST', as: 'fresh-pause-2', body: { amount: 25 } })).status).toBe(200)
    expect(await has('fresh-pause-2')).toBe(false)
    // An admin adding a member is not a sign-up.
    await upsertMemberFromAuth(env.DB, { id: 'invited-pause-1', email: 'invited@sample.test.lca', user_metadata: { full_name: 'Made Up Invited' } }, undefined, true)
    expect(await has('invited-pause-1')).toBe(true)

    await storePause('signupsPaused', 'off')
    expect((await invoke(mePost, { method: 'POST', as: 'fresh-pause-1' })).status).toBe(201)
    expect(await has('fresh-pause-1')).toBe(true)
  })

  it('new sign-ups: the sign-up pages are told only while it is paused', async () => {
    const read = async () => (await invoke(publicSettingsGet)).json<{ signupsPaused?: string }>()
    expect(await read()).not.toHaveProperty('signupsPaused')
    await storePause('signupsPaused')
    expect((await read()).signupsPaused).toBe(PAUSE_VISITOR_WORDS.signupsPaused)
    flags.pauses = false
    clearSiteSettingsCache()
    expect(await read()).not.toHaveProperty('signupsPaused')
  })

  it('an admin\'s own words replace the standard ones in the refusal, on the sign-up pages and in the control room, and clearing them brings the standard words back', async () => {
    const admin = await seedAdmin()
    const save = (as: string | undefined, name: string, value: string, aal: Level = 'aal2') => invoke(settingsPut, { method: 'PUT', as, aal, body: { name, value } })
    const OWN = 'Card payments are back at 6 PM tonight.'

    // Every refusal first: nothing is saved or logged for any of them.
    expect((await save(undefined, 'pauseWords.paymentsPaused', OWN)).status).toBe(401)
    expect((await save(await seedMember(), 'pauseWords.paymentsPaused', OWN)).status).toBe(403)
    expect((await save(await seedMember({ role: 'lca_observer' }), 'pauseWords.paymentsPaused', OWN)).status).toBe(403)
    expect((await save(admin, 'pauseWords.paymentsPaused', OWN, 'aal1')).status).toBe(403)
    expect((await save(admin, 'pauseWords.notAPause', OWN)).status).toBe(400)
    expect((await save(admin, 'pauseWords.emailPaused', OWN)).status).toBe(400)
    expect((await save(admin, 'pauseWords.paymentsPaused', 'Back <b>soon</b>')).status).toBe(400)
    expect((await save(admin, 'pauseWords.paymentsPaused', 'x'.repeat(241))).status).toBe(400)
    expect(await logRows()).toEqual([])
    expect((await readPauseWords(env.DB)).paymentsPaused).toBe('')

    expect((await save(admin, 'pauseWords.paymentsPaused', `  ${OWN}  `)).status).toBe(200)
    expect((await save(admin, 'pauseWords.signupsPaused', 'New accounts open again on Monday.')).status).toBe(200)
    await storePause('paymentsPaused')
    await storePause('signupsPaused')
    const answer = await invoke(donationPost, { method: 'POST', body: { amount: 25 } })
    expect(answer.status).toBe(503)
    expect(await answer.json()).toEqual({ error: OWN, paused: 'paymentsPaused' })
    expect((await (await invoke(mePost, { method: 'POST', as: 'fresh-words-1' })).json<{ error: string }>()).error).toBe('New accounts open again on Monday.')
    expect((await (await invoke(publicSettingsGet)).json<{ signupsPaused?: string }>()).signupsPaused).toBe('New accounts open again on Monday.')
    const listed = (await loadControls(env.DB)).pauses
    expect(listed.find((p) => p.name === 'paymentsPaused')).toMatchObject({ visitorWords: OWN, ownWords: true })
    expect(listed.find((p) => p.name === 'scanPaused')).toMatchObject({ visitorWords: PAUSE_VISITOR_WORDS.scanPaused, ownWords: false })

    // Saving the same words again writes no second line; clearing them is logged and brings the standard words back.
    await save(admin, 'pauseWords.paymentsPaused', OWN)
    expect((await save(admin, 'pauseWords.paymentsPaused', '')).status).toBe(200)
    expect((await (await invoke(donationPost, { method: 'POST', body: { amount: 25 } })).json<{ error: string }>()).error).toBe(PAUSE_VISITOR_WORDS.paymentsPaused)
    const log = (await logRows()).map((r) => ({ by: r.actor_id, ...JSON.parse(r.detail) }))
    expect(log.filter((l) => l.setting === 'pauseWords.paymentsPaused')).toEqual([
      { by: admin, setting: 'pauseWords.paymentsPaused', from: 'the standard words', to: OWN, events: [], reason: null },
      { by: admin, setting: 'pauseWords.paymentsPaused', from: OWN, to: 'the standard words', events: [], reason: null },
    ])
  })

  it('while the switch is off no words can be saved for a pause', async () => {
    flags.pauses = false
    const answer = await invoke(settingsPut, { method: 'PUT', as: await seedAdmin(), body: { name: 'pauseWords.paymentsPaused', value: 'Made-up words' } })
    expect(answer.status).toBe(409)
    expect(await count('site_settings')).toBe(0)
  })

  it('a pause is not applied when the settings cannot be read', async () => {
    await storePause('formsPaused')
    const broken = { prepare: () => { throw new Error('made-up failure') } } as unknown as D1Database
    clearSiteSettingsCache()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await pausedNow(broken, 'formsPaused')).toBe(false)
    vi.restoreAllMocks()
  })
})
