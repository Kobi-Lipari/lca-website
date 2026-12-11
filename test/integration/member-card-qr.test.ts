// test/integration/member-card-qr.test.ts
//
// The member card's signed QR (memberCardQr): GET /api/me/card issues a member's own card, and POST
// /api/admin/tournaments/:id/checkin-card reads a scanned one for a tournament manager. With
// MEMBER_CARD_QR_ON unset both answer 404 before they read anything. With it set: the card names
// only its owner and carries an id and an expiry in its token; the scan checks the owner in, once
// (a second scan changes nothing), and answers a name and a membership status only; a token that is
// changed, signed by another key, made for another purpose, cut short or expired is refused and
// checks no one in; a member with no entry in this event, or a withdrawn or waitlisted one, is one
// plain 404 that names no one; and only a manager of THIS event may scan. The switch is read
// through a getter on the mocked module. The key, the clock and every name are made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { checkInCardResponseSchema, errorBodySchema, memberCardResponseSchema } from '../../domain/contracts'
import { onRequestGet as cardGet } from '../../functions/api/me/card'
import { onRequestPost as scanPost } from '../../functions/api/admin/tournaments/[id]/checkin-card'
import { readMemberCardToken } from '../../functions/utils/memberCardToken'
import { signToken } from '../../functions/utils/tokens'
import { seedAdmin, seedMember, seedRegistration, seedTournament, seedTournamentDirector } from './factories'
import { expectContract, invoke, resetHarness } from './harness'

const flags = vi.hoisted(() => ({ on: true }))
vi.mock('../../functions/utils/memberCard', () => ({
  get MEMBER_CARD_QR_ON() {
    return flags.on
  },
}))

const KEY = 'example-made-up-member-card-signing-key-0001'
const OTHER_KEY = 'example-made-up-member-card-signing-key-0002'
const NOW = new Date('2026-12-11T15:00:00Z')
const keyed = { SIGNING_SECRET: KEY }
const LONG = 60_000

const throwingDb = {
  prepare() { throw new Error('read the database') },
  batch() { throw new Error('read the database') },
  exec() { throw new Error('read the database') },
} as unknown as D1Database

const card = (as: string | undefined, over: Record<string, unknown> = {}) =>
  invoke(cardGet, { method: 'GET', as, path: '/api/me/card', env: { ...keyed, ...over } })
const scan = (as: string | undefined, tournamentId: string, body: unknown, over: Record<string, unknown> = {}) =>
  invoke(scanPost, { method: 'POST', as, params: { id: tournamentId }, path: `/api/admin/tournaments/${tournamentId}/checkin-card`, body, env: { ...keyed, ...over } })

async function tokenOf(memberId: string): Promise<string> {
  const res = await card(memberId)
  expect(res.status).toBe(200)
  return (await expectContract(res, memberCardResponseSchema)).token
}
const checkedInAt = async (registrationId: string) =>
  (await env.DB.prepare('SELECT checked_in_at FROM registrations WHERE id = ?').bind(registrationId).first<{ checked_in_at: string | null }>())!.checked_in_at

beforeEach(() => {
  resetHarness()
  flags.on = true
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})
afterEach(() => {
  vi.useRealTimers()
})

describe('with the switch off', () => {
  it('answers 404 before any read, signed in or not, on both', async () => {
    flags.on = false
    const member = await seedMember()
    const admin = await seedAdmin()
    for (const as of [member, undefined]) {
      const res = await invoke(cardGet, { method: 'GET', as, path: '/api/me/card', env: { ...keyed, DB: throwingDb } })
      expect(res.status).toBe(404)
      expect(await res.json()).toEqual({ error: 'Not found' })
    }
    for (const as of [admin, undefined]) {
      const res = await invoke(scanPost, { method: 'POST', as, params: { id: 't' }, path: '/api/admin/tournaments/t/checkin-card', body: { token: 'x' }, env: { ...keyed, DB: throwingDb } })
      expect(res.status).toBe(404)
    }
  }, LONG)
})

describe('GET /api/me/card', () => {
  it('answers the signed-in member their own card, to its contract, with no-store', async () => {
    const id = await seedMember({ fullName: 'Maya Fontenot', membershipStatus: 'active' })
    await env.DB.prepare('UPDATE members SET membership_expiry = ? WHERE id = ?').bind('2027-03-14', id).run()
    const res = await card(id)
    expect(res.status).toBe(200)
    const body = await expectContract(res, memberCardResponseSchema)
    expect(body).toMatchObject({ memberId: id, name: 'Maya Fontenot', tier: 'Individual', status: 'active', validThrough: '2027-03-14', expiresAt: '2026-12-12T15:00:00.000Z' })
    expect(res.response.headers.get('Cache-Control')).toBe('private, no-store')
    // The token names the member's id and nothing else: no name, no email.
    expect(await readMemberCardToken(keyed, body.token, NOW)).toEqual({ ok: true, memberId: id })
    expect(body.token).not.toMatch(/Maya|@/)
    expect(atob(body.token.split('.')[2].replace(/-/g, '+').replace(/_/g, '/'))).not.toMatch(/Maya|@|test\.lca/)
  }, LONG)

  it('says Expired for a member whose end date has passed, and None for no membership, with no tier', async () => {
    const lapsed = await seedMember({ membershipStatus: 'active' })
    await env.DB.prepare('UPDATE members SET membership_expiry = ? WHERE id = ?').bind('2026-11-30', lapsed).run()
    const none = await seedMember({ membershipStatus: 'none' })
    expect(await expectContract(await card(lapsed), memberCardResponseSchema)).toMatchObject({ status: 'expired', tier: null })
    expect(await expectContract(await card(none), memberCardResponseSchema)).toMatchObject({ status: 'none', tier: null })
  }, LONG)

  it('answers 401 signed out, and 503 while the signing key is missing', async () => {
    const res = await card(undefined)
    expect(res.status).toBe(401)
    expect(await expectContract(res, errorBodySchema)).toEqual({ error: 'Unauthorized' })
    const id = await seedMember()
    const noKey = await card(id, { SIGNING_SECRET: undefined })
    expect(noKey.status).toBe(503)
    expect(JSON.stringify(await noKey.json())).not.toMatch(/secret|key/i)
  }, LONG)
})

describe('POST /api/admin/tournaments/:id/checkin-card', () => {
  async function setup() {
    const t = await seedTournament({ name: 'Sample Winter Open' })
    const director = await seedMember({ role: 'tournament_director' })
    await seedTournamentDirector(t, director)
    const player = await seedMember({ fullName: 'Maya Fontenot' })
    const reg = await seedRegistration({ tournamentId: t, memberId: player })
    return { t, director, player, reg }
  }

  it('checks the card owner in and answers a name and a membership status only', async () => {
    const { t, director, player, reg } = await setup()
    const res = await scan(director, t, { token: await tokenOf(player) })
    expect(res.status).toBe(200)
    const body = await expectContract(res, checkInCardResponseSchema)
    expect(body).toEqual({ name: 'Maya Fontenot', membership: 'active', alreadyHere: false })
    expect(res.response.headers.get('Cache-Control')).toBe('private, no-store')
    expect(await checkedInAt(reg)).toBe(NOW.toISOString())
  }, LONG)

  it('takes the scanner\'s trailing space or newline, and an LCA admin may scan', async () => {
    const { t, player, reg } = await setup()
    const admin = await seedAdmin()
    const res = await scan(admin, t, { token: `${await tokenOf(player)}\n` })
    expect(res.status).toBe(200)
    expect(await checkedInAt(reg)).not.toBeNull()
  }, LONG)

  it('is idempotent: a second scan, or a replay, changes nothing and says already here', async () => {
    const { t, director, player, reg } = await setup()
    const token = await tokenOf(player)
    await scan(director, t, { token })
    const first = await checkedInAt(reg)
    vi.setSystemTime(new Date(NOW.getTime() + 600_000))
    const again = await scan(director, t, { token })
    expect(again.status).toBe(200)
    expect(await expectContract(again, checkInCardResponseSchema)).toEqual({ name: 'Maya Fontenot', membership: 'active', alreadyHere: true })
    expect(await checkedInAt(reg)).toBe(first)
  }, LONG)

  it('says Expired for an ended membership but still checks the player in', async () => {
    const { t, director, player, reg } = await setup()
    await env.DB.prepare('UPDATE members SET membership_expiry = ? WHERE id = ?').bind('2026-11-30', player).run()
    const body = await expectContract(await scan(director, t, { token: await tokenOf(player) }), checkInCardResponseSchema)
    expect(body.membership).toBe('expired')
    expect(await checkedInAt(reg)).not.toBeNull()
  }, LONG)

  it('writes one audit entry for the check-in that happened, naming the scanner, the event and the member id and never the token, and none for a repeat', async () => {
    const { t, director, player } = await setup()
    const token = await tokenOf(player)
    await scan(director, t, { token })
    await scan(director, t, { token })
    const rows = (await env.DB.prepare(`SELECT actor_id, target_member_id, detail FROM admin_audit_log WHERE action = 'member_card_checkin' AND actor_id = ?`).bind(director).all<{ actor_id: string; target_member_id: string; detail: string }>()).results
    expect(rows).toHaveLength(1)
    expect(rows[0].actor_id).toBe(director)
    expect(rows[0].target_member_id).toBe(player)
    expect(JSON.parse(rows[0].detail)).toMatchObject({ tournament_id: t })
    expect(rows[0].detail).not.toContain(token.split('.')[3])
  }, LONG)

  it('refuses a finished event in plain words and changes nothing', async () => {
    const { t, director, player, reg } = await setup()
    await env.DB.prepare(`UPDATE tournaments SET status = 'completed' WHERE id = ?`).bind(t).run()
    const res = await scan(director, t, { token: await tokenOf(player) })
    expect(res.status).toBe(409)
    expect(await expectContract(res, errorBodySchema)).toEqual({ error: 'This event is finished, so no one can be checked in.' })
    expect(await checkedInAt(reg)).toBeNull()
  }, LONG)

  it('with two entries in one event checks in exactly one row, the active one, and a withdrawn one is left alone', async () => {
    const { t, director, player, reg } = await setup()
    const second = await seedRegistration({ tournamentId: t, memberId: player, section: 'U1200' })
    const gone = await seedRegistration({ tournamentId: t, memberId: player, section: 'U800' })
    await env.DB.prepare('UPDATE registrations SET withdrawn_at = ? WHERE id = ?').bind('2026-12-01T00:00:00.000Z', gone).run()
    const token = await tokenOf(player)
    await scan(director, t, { token })
    await scan(director, t, { token })
    const here = [reg, second, gone]
    const marked = await Promise.all(here.map(async (id) => [id, await checkedInAt(id)] as const))
    expect(marked.filter(([, at]) => at !== null)).toHaveLength(1)
    expect(await checkedInAt(gone)).toBeNull()
  }, LONG)

  it('refuses a token that is changed, foreign, for another purpose, cut short or expired, and checks no one in', async () => {
    const { t, director, player, reg } = await setup()
    const rival = await seedMember({ fullName: 'Remy Guidry' })
    const rivalReg = await seedRegistration({ tournamentId: t, memberId: rival })
    const good = await tokenOf(player)
    const [v, s, , mac] = good.split('.')
    const swapped = btoa(JSON.stringify({ p: 'member-card', c: { m: rival }, e: Math.floor(NOW.getTime() / 1000) + 86_400 })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    const bad = [
      `${v}.${s}.${swapped}.${mac}`,
      good.slice(0, -2),
      good.split('.').slice(0, 3).join('.'),
      await signToken(OTHER_KEY, 'member-card', { m: player }, 3600, NOW),
      await signToken(KEY, 'club_confirm', { m: player }, 3600, NOW),
      player,
      'v1.s.a.b',
    ]
    for (const token of bad) {
      const res = await scan(director, t, { token })
      expect(res.status, token).toBe(400)
      expect(await expectContract(res, errorBodySchema), token).toEqual({ error: 'This is not a valid LCA card.' })
    }
    const old = await signToken(KEY, 'member-card', { m: player }, 3600, new Date(NOW.getTime() - 7_200_000))
    const expired = await scan(director, t, { token: old })
    expect(expired.status).toBe(400)
    expect((await expectContract(expired, errorBodySchema)).error).toMatch(/expired/)
    expect(await checkedInAt(reg)).toBeNull()
    expect(await checkedInAt(rivalReg)).toBeNull()
  }, LONG)

  it('answers one 404 naming no one for a member of another event, a withdrawn entry or a waitlisted one', async () => {
    const { t, director } = await setup()
    const other = await seedTournament({ name: 'Sample Spring Open' })
    const elsewhere = await seedMember({ fullName: 'Lena Broussard' })
    const elsewhereReg = await seedRegistration({ tournamentId: other, memberId: elsewhere })
    const withdrawn = await seedMember({ fullName: 'Theo Landry' })
    const withdrawnReg = await seedRegistration({ tournamentId: t, memberId: withdrawn })
    await env.DB.prepare('UPDATE registrations SET withdrawn_at = ? WHERE id = ?').bind('2026-12-01T00:00:00.000Z', withdrawnReg).run()
    const waiting = await seedMember({ fullName: 'Ava Thibodeaux' })
    const waitingReg = await seedRegistration({ tournamentId: t, memberId: waiting })
    await env.DB.prepare(`UPDATE registrations SET waitlisted_at = datetime('now') WHERE id = ?`).bind(waitingReg).run()
    const noEntry = await seedMember({ fullName: 'Noah Hebert' })
    for (const who of [elsewhere, withdrawn, waiting, noEntry]) {
      const res = await scan(director, t, { token: await tokenOf(who) })
      expect(res.status).toBe(404)
      expect(await expectContract(res, errorBodySchema)).toEqual({ error: 'This member has no entry in this event.' })
    }
    for (const reg of [elsewhereReg, withdrawnReg, waitingReg]) expect(await checkedInAt(reg)).toBeNull()
  }, LONG)

  it('lets only a manager of this event scan: signed out 401, a plain member 403, another event\'s director 403', async () => {
    const { t, player, reg } = await setup()
    const token = await tokenOf(player)
    const otherEvent = await seedTournament({ name: 'Sample Spring Open' })
    const otherDirector = await seedMember({ role: 'tournament_director' })
    await seedTournamentDirector(otherEvent, otherDirector)
    const plain = await seedMember()
    expect((await scan(undefined, t, { token })).status).toBe(401)
    expect((await scan(plain, t, { token })).status).toBe(403)
    expect((await scan(player, t, { token })).status).toBe(403)
    expect((await scan(otherDirector, t, { token })).status).toBe(403)
    expect(await checkedInAt(reg)).toBeNull()
  }, LONG)

  it('answers 400 for a body that is not { token }, and 503 while the key is missing', async () => {
    const { t, director, player } = await setup()
    for (const body of [{}, { token: '' }, { token: 5 }, { token: 'x', extra: 1 }, 'text']) {
      expect((await scan(director, t, body)).status, JSON.stringify(body)).toBe(400)
    }
    const token = await tokenOf(player)
    expect((await scan(director, t, { token }, { SIGNING_SECRET: undefined })).status).toBe(503)
  }, LONG)
})
