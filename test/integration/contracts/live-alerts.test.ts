// test/integration/contracts/live-alerts.test.ts
// The round email endpoints of live mode (WS07) to their contracts, through the real handlers: the person's switches,
// their follows and the signed unsubscribe link. The three tables they use are made here (their migration is pending).
// Every person and address is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts, errorBodySchema } from '../../../domain/contracts'
import { onRequestDelete as followsDelete, onRequestGet as followsGet, onRequestPost as followsPost } from '../../../functions/api/me/follows'
import { onRequestGet as alertsGet, onRequestPut as alertsPut } from '../../../functions/api/me/round-alerts'
import { onRequestGet as linkGet, onRequestPost as linkPost } from '../../../functions/api/round-alerts/unsubscribe/[token]'
import { UNSUBSCRIBE_PURPOSE } from '../../../functions/utils/live/alerts'
import { MAX_FOLLOWS } from '../../../functions/utils/live/alertsDb'
import { signToken } from '../../../functions/utils/tokens'
import { seedClub, seedMember, seedRegistration, seedTournament } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'
import { clearAlertTables } from '../helpers/alertTables'

const flags = vi.hoisted(() => ({ round: true }))
vi.mock('../../../functions/utils/live/alerts', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../functions/utils/live/alerts')>()
  return {
    ...real,
    get ROUND_ALERTS_ON() {
      return flags.round
    },
  }
})

const KEY = { SIGNING_SECRET: 'example-made-up-signing-key-for-alert-links-0042' }
const switches = (as: string | undefined) => invoke(alertsGet, { as })
const set = (as: string | undefined, body: unknown) => invoke(alertsPut, { method: 'PUT', as, body })

async function kid(parent: string, name: string, email: string) {
  const id = await seedMember({ fullName: `${name} Sample`, email })
  await env.DB.prepare('UPDATE members SET guardian_id = ? WHERE id = ?').bind(parent, id).run()
  return id
}

beforeEach(async () => {
  resetHarness()
  flags.round = true
  await clearAlertTables()
})

describe('GET and PUT /api/me/round-alerts', () => {
  it('lists the person\'s own entry and each child\'s, all on, and switches one off without touching the other', async () => {
    const t = await seedTournament({ name: 'Sample Open' })
    const parent = await seedMember({ email: 'pat@sample.test.lca' })
    const maya = await kid(parent, 'Maya', 'pat@sample.test.lca')
    const leo = await kid(parent, 'Leo', 'pat@sample.test.lca')
    const own = await seedRegistration({ tournamentId: t, memberId: parent })
    const mayaReg = await seedRegistration({ tournamentId: t, memberId: maya })
    await seedRegistration({ tournamentId: t, memberId: leo })

    const first = await expectContract(await switches(parent), contracts['me/round-alerts'].GET.response)
    expect(first.alerts).toHaveLength(3)
    expect(first.alerts.every((a) => a.on)).toBe(true)
    expect(first.alerts.find((a) => a.registrationId === own)?.forSelf).toBe(true)
    expect(first.alerts.find((a) => a.registrationId === mayaReg)?.forSelf).toBe(false)

    const after = await expectContract(await set(parent, { registrationId: mayaReg, on: false }), contracts['me/round-alerts'].PUT.response)
    expect(after.alerts.filter((a) => !a.on).map((a) => a.registrationId)).toEqual([mayaReg])
    const back = await expectContract(await set(parent, { registrationId: mayaReg, on: true }), contracts['me/round-alerts'].PUT.response)
    expect(back.alerts.every((a) => a.on)).toBe(true)
  })

  it('refuses another person\'s entry, a child\'s own sign-in, signed out, a bad body and a switch that is off', async () => {
    const t = await seedTournament()
    const parent = await seedMember()
    const maya = await kid(parent, 'Maya', 'maya@sample.test.lca')
    const reg = await seedRegistration({ tournamentId: t, memberId: maya })
    const stranger = await seedMember()
    expect((await expectContract(await set(stranger, { registrationId: reg, on: false }), errorBodySchema))).toBeTruthy()
    expect((await set(stranger, { registrationId: reg, on: false })).status).toBe(403)
    // The child's profile does not hold its own switch: the guardian does.
    expect((await set(maya, { registrationId: reg, on: false })).status).toBe(403)
    expect((await switches(undefined)).status).toBe(401)
    expect((await set(parent, { registrationId: reg })).status).toBe(400)
    flags.round = false
    expect((await switches(parent)).status).toBe(403)
    expect((await set(parent, { registrationId: reg, on: false })).status).toBe(403)
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM round_alert_optouts').first<{ n: number }>())?.n).toBe(0)
  })

  it('leaves out an event that is over and a withdrawn entry', async () => {
    const done = await seedTournament({ status: 'completed' })
    const live = await seedTournament()
    const p = await seedMember()
    await seedRegistration({ tournamentId: done, memberId: p })
    const gone = await seedRegistration({ tournamentId: live, memberId: p })
    await env.DB.prepare("UPDATE registrations SET withdrawn_at = datetime('now') WHERE id = ?").bind(gone).run()
    const body = await expectContract(await switches(p), contracts['me/round-alerts'].GET.response)
    expect(body.alerts).toEqual([])
  })
})

describe('GET, POST and DELETE /api/me/follows', () => {
  const follow = (as: string | undefined, body: unknown) => invoke(followsPost, { method: 'POST', as, body, env: KEY as never })
  const unfollow = (as: string | undefined, body: unknown) => invoke(followsDelete, { method: 'DELETE', as, body, env: KEY as never })

  it('follows and unfollows a player, a club and an event, each answering the whole list, idempotently', async () => {
    const me = await seedMember({ uscfId: '12345678' })
    const t = await seedTournament()
    const club = await seedClub()
    expect((await expectContract(await invoke(followsGet, { as: me }), contracts['me/follows'].GET.response)).follows).toEqual([])
    await follow(me, { kind: 'player', key: '12345678' })
    await follow(me, { kind: 'player', key: '12345678' })
    await follow(me, { kind: 'club', key: club })
    const list = await expectContract(await follow(me, { kind: 'event', key: t }), contracts['me/follows'].POST.response)
    expect(list.follows.map((f) => `${f.kind}:${f.key}`).sort()).toEqual([`club:${club}`, `event:${t}`, 'player:12345678'])
    const left = await expectContract(await unfollow(me, { kind: 'club', key: club }), contracts['me/follows'].DELETE.response)
    expect(left.follows).toHaveLength(2)
    expect((await unfollow(me, { kind: 'club', key: club })).status).toBe(200)
  })

  it('keeps each person\'s list to themselves, and refuses unknown events and clubs, bad bodies and signed out', async () => {
    const a = await seedMember({ uscfId: '10000001' })
    const b = await seedMember()
    await follow(a, { kind: 'player', key: '10000001' })
    expect((await expectContract(await invoke(followsGet, { as: b }), contracts['me/follows'].GET.response)).follows).toEqual([])
    expect((await expectContract(await follow(a, { kind: 'event', key: 'nope' }), errorBodySchema)).error).toBe('No such event.')
    expect((await follow(a, { kind: 'club', key: 'nope' })).status).toBe(404)
    expect((await follow(a, { kind: 'team', key: 'x' })).status).toBe(400)
    expect((await follow(a, { kind: 'player', key: '' })).status).toBe(400)
    expect((await follow(undefined, { kind: 'player', key: '1' })).status).toBe(401)
    expect((await invoke(followsGet, {})).status).toBe(401)
  })

  it('holds a person to the most follows', async () => {
    const me = await seedMember({ uscfId: 'p0' })
    const club = await seedClub()
    const values = Array.from({ length: MAX_FOLLOWS }, (_, i) => `('${me}', 'player', 'p${i}')`).join(', ')
    await env.DB.prepare(`INSERT INTO follows (member_id, target_kind, target_key) VALUES ${values}`).run()
    const over = await follow(me, { kind: 'club', key: club })
    expect(over.status).toBe(409)
    expect((await follow(me, { kind: 'player', key: 'p0' })).status).toBe(200)
  })
})

describe('GET and POST /api/round-alerts/unsubscribe/:token', () => {
  async function link(members: string[], tournamentId: string) {
    return signToken(KEY.SIGNING_SECRET, UNSUBSCRIBE_PURPOSE, { m: members.join(','), t: tournamentId }, 3600)
  }
  const get = (token: string, accept = 'application/json') => invoke(linkGet, { params: { token }, headers: { Accept: accept }, env: KEY as never })
  const post = (token: string, accept = 'application/json') => invoke(linkPost, { method: 'POST', params: { token }, headers: { Accept: accept }, env: KEY as never })

  it('changes nothing on GET, switches off the event for those people on POST, and answers the same again', async () => {
    const t = await seedTournament({ name: 'Sample Open' })
    const other = await seedTournament({ name: 'Other Event' })
    const parent = await seedMember()
    const maya = await kid(parent, 'Maya', 'maya@sample.test.lca')
    const reg = await seedRegistration({ tournamentId: t, memberId: maya })
    const elsewhere = await seedRegistration({ tournamentId: other, memberId: maya })
    await env.DB.prepare("INSERT INTO follows (member_id, target_kind, target_key) VALUES (?, 'event', ?), (?, 'event', ?)").bind(parent, t, parent, other).run()
    const token = await link([parent], t)

    expect(await expectContract(await get(token), contracts['round-alerts/unsubscribe/[token]'].GET.response)).toEqual({ event: 'Sample Open' })
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM round_alert_optouts').first<{ n: number }>())?.n).toBe(0)

    const done = await expectContract(await post(token), contracts['round-alerts/unsubscribe/[token]'].POST.response)
    expect(done).toEqual({ unsubscribed: true, event: 'Sample Open' })
    const optouts = (await env.DB.prepare('SELECT registration_id FROM round_alert_optouts').all<{ registration_id: string }>()).results
    expect(optouts.map((o) => o.registration_id)).toEqual([reg])
    expect(optouts.map((o) => o.registration_id)).not.toContain(elsewhere)
    expect((await env.DB.prepare('SELECT target_key FROM follows WHERE member_id = ?').bind(parent).all<{ target_key: string }>()).results.map((r) => r.target_key)).toEqual([other])
    await post(token)
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM round_alert_optouts').first<{ n: number }>())?.n).toBe(1)
  })

  it('answers a page with a button to a browser, and a page again after the press', async () => {
    const t = await seedTournament({ name: 'Sample Open' })
    const p = await seedMember()
    const token = await link([p], t)
    const page = await get(token, 'text/html')
    expect(page.response.headers.get('Content-Type')).toContain('text/html')
    expect(await page.response.text()).toContain('<button type="submit">Stop these emails</button>')
    const after = await post(token, 'text/html')
    expect(await after.response.text()).toContain('You will get no more round pairings emails')
  })

  it('is not working for a forged token, another purpose, an expired link, a missing event, and with no key', async () => {
    const t = await seedTournament()
    const p = await seedMember()
    const good = await link([p], t)
    for (const token of ['nope', `${good}x`, await signToken(KEY.SIGNING_SECRET, 'something-else', { m: p, t }, 3600), await signToken(KEY.SIGNING_SECRET, UNSUBSCRIBE_PURPOSE, { m: p, t }, 1, new Date(Date.now() - 86_400_000)), await link([p], 'gone')]) {
      const res = await get(token)
      expect(res.status).toBe(404)
      expect((await expectContract(res, errorBodySchema)).error).toBe("This link isn't working.")
      expect((await post(token)).status).toBe(404)
    }
    expect((await invoke(linkGet, { params: { token: good }, headers: { Accept: 'application/json' } })).status).toBe(404)
  })
})
