// test/integration/player-review.test.ts
//
// What a player is told on event day, after an event, after paying for a
// membership, and what the public answer for an event leaves out. Every name
// here is made up, and no mail leaves the test: the harness keeps it.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { onRequestGet as meGet } from '../../functions/api/me'
import { onRequestGet as eventGet } from '../../functions/api/tournaments/[id]'
import { onRequestPost as confirmPost } from '../../functions/api/membership/confirm'
import { onRequestPost as webhookPost } from '../../functions/api/stripe/webhook'
import { myRegistrationPlaySchema } from '../../domain/contracts/me'
import { scanDay } from '../../domain/scanner/scanDay'
import { seedAdmin, seedMember, seedRegistration, seedTournament } from './factories'
import { emailOutbox, flushWaitUntil, invoke, resetHarness, signStripePayload, stripeBehavior } from './harness'

beforeEach(resetHarness)

const day = (offset: number) => {
  const d = new Date(`${scanDay()}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + offset)
  return d.toISOString().slice(0, 10)
}

let games = 0
async function game(tournamentId: string, round: number, board: number, white: string, black: string | null, result: string) {
  await env.DB.prepare(
    `INSERT INTO tournament_games (id, tournament_id, round, board, section, white_member_id, black_member_id, result) VALUES (?, ?, ?, ?, 'Open', ?, ?, ?)`,
  ).bind(`pr-game-${++games}`, tournamentId, round, board, white, black, result).run()
}

type Row = Record<string, unknown> & { tournament_id: string }
const myRows = async (as: string) => {
  const res = await invoke(meGet, { method: 'GET', as, path: '/api/me' })
  expect(res.status).toBe(200)
  return (await res.json<{ registrations: Row[] }>()).registrations
}
const play = (row: Row) => ({ current_pairing: row.current_pairing, my_score: row.my_score })

describe('GET /api/me: the round being played and the score of a finished event', () => {
  it('gives the latest posted round, board and color on an event day', async () => {
    const [me, other] = [await seedMember({ fullName: 'Casey Sample' }), await seedMember({ fullName: 'Robin Sample' })]
    const event = await seedTournament({ date: day(0), status: 'active' })
    await seedRegistration({ tournamentId: event, memberId: me })
    await seedRegistration({ tournamentId: event, memberId: other })
    expect(play((await myRows(me))[0])).toEqual({ current_pairing: null, my_score: null })
    await game(event, 1, 1, me, other, '1-0')
    await game(event, 3, 2, me, other, 'pending')
    const [row] = await myRows(me)
    expect(play(row)).toEqual({ current_pairing: { round: 3, board: 2, color: 'white' }, my_score: null })
    expect(myRegistrationPlaySchema.safeParse(play(row)).success).toBe(true)
    expect(play((await myRows(other))[0]).current_pairing).toEqual({ round: 3, board: 2, color: 'black' })
  })

  it('says a bye with no board, and nothing for a player left out of the latest round', async () => {
    const [me, out, a, b] = await Promise.all(['Casey', 'Robin', 'Jamie', 'Drew'].map((n) => seedMember({ fullName: `${n} Sample` })))
    const event = await seedTournament({ date: day(0), status: 'active' })
    for (const id of [me, out, a, b]) await seedRegistration({ tournamentId: event, memberId: id })
    await game(event, 1, 1, out, a, '1-0')
    await game(event, 2, 1, a, b, 'pending')
    await game(event, 2, 2, me, null, 'bye-half')
    expect((await myRows(me))[0].current_pairing).toEqual({ round: 2, board: null, color: null })
    expect((await myRows(out))[0].current_pairing).toBeNull()
  })

  it('gives the score of an event that is over', async () => {
    const [me, other] = [await seedMember(), await seedMember()]
    const event = await seedTournament({ date: day(-10), status: 'completed' })
    await seedRegistration({ tournamentId: event, memberId: me })
    await game(event, 1, 1, me, other, '1-0')
    await game(event, 2, 1, other, me, '1/2-1/2')
    await game(event, 3, 1, other, me, '1-0 F')
    await game(event, 4, 1, me, null, 'bye-half')
    expect(play((await myRows(me))[0])).toEqual({ current_pairing: null, my_score: 2 })
  })

  it('leaves a playoff, a round past the advertised number, out of that score', async () => {
    const [me, other] = [await seedMember(), await seedMember()]
    const event = await seedTournament({ date: day(-10), status: 'completed', rounds: 1 })
    await seedRegistration({ tournamentId: event, memberId: me })
    await game(event, 1, 1, me, other, '1/2-1/2')
    await game(event, 2, 1, me, other, '1-0')
    expect(play((await myRows(me))[0]).my_score).toBe(0.5)
  })
})

describe('GET /api/tournaments/:id leaves withdrawn entries out for someone not running it', () => {
  it('drops them from the list and from standings with no games', async () => {
    const [stays, gone, viewer] = [await seedMember({ fullName: 'Casey Sample' }), await seedMember({ fullName: 'Robin Sample' }), await seedMember()]
    const event = await seedTournament({})
    await seedRegistration({ tournamentId: event, memberId: stays })
    const entry = await seedRegistration({ tournamentId: event, memberId: gone })
    await env.DB.prepare(`UPDATE registrations SET withdrawn_at = datetime('now') WHERE id = ?`).bind(entry).run()
    const read = async (as?: string) => (await invoke(eventGet, { method: 'GET', as, params: { id: event } }))
      .json<{ roster: Array<{ member_id: string }>; standings: Array<{ member_id: string }>; myRegistration: { withdrawn_at: string | null } | null }>()
    for (const as of [undefined, viewer, gone]) {
      const body = await read(as)
      expect(body.roster.map((r) => r.member_id)).toEqual([stays])
      expect(body.standings.map((r) => r.member_id)).not.toContain(gone)
    }
    expect((await read(gone)).myRegistration?.withdrawn_at).toBeTruthy()
    expect((await read(await seedAdmin())).roster.map((r) => r.member_id).sort()).toEqual([stays, gone].sort())
  })
})

describe('a membership payment sends one confirmation', () => {
  async function pending(memberId: string, id: string) {
    await env.DB.prepare(
      `INSERT INTO payments (id, member_id, amount, type, reference_id, status, stripe_session_id) VALUES (?, ?, 20, 'membership', 'adult', 'pending', ?)`,
    ).bind(id, memberId, `cs_${id}`).run()
  }
  const paidNotice = async (memberId: string, id: string) => {
    const rawBody = JSON.stringify({
      id: `evt_${id}`, type: 'checkout.session.completed',
      data: { object: { id: `cs_${id}`, payment_status: 'paid', payment_intent: `pi_${id}`, metadata: { type: 'membership', payment_id: id, member_id: memberId } } },
    })
    return invoke(webhookPost, { method: 'POST', rawBody, headers: { 'stripe-signature': await signStripePayload(rawBody) } })
  }
  const expiry = async (id: string) => (await env.DB.prepare('SELECT membership_expiry AS e FROM members WHERE id = ?').bind(id).first<{ e: string }>())!.e

  it('from Stripe\'s notice, once, however many times it and the success page arrive', async () => {
    const me = await seedMember({ fullName: 'Casey Sample' })
    await pending(me, 'pay-mail-1')
    expect((await paidNotice(me, 'pay-mail-1')).status).toBe(200)
    await paidNotice(me, 'pay-mail-1')
    await invoke(confirmPost, { method: 'POST', as: me, body: { paymentId: 'pay-mail-1' } })
    await flushWaitUntil()
    expect(emailOutbox).toHaveLength(1)
    const mail = emailOutbox[0]
    expect(mail.subject).toBe('Your LCA membership is paid')
    const year = (await expiry(me)).slice(0, 4)
    expect(mail.text).toContain('Member through')
    expect(mail.text).toContain(year)
    expect(mail.text).toContain('/dashboard?tab=payments&receipt=pay-mail-1')
    expect(mail.text).not.toMatch(/[–—]/)
  })

  it('from the success page when it arrives first', async () => {
    const me = await seedMember()
    await pending(me, 'pay-mail-2')
    stripeBehavior.sessionPaymentStatus = 'paid'
    const res = await invoke(confirmPost, { method: 'POST', as: me, body: { paymentId: 'pay-mail-2' } })
    await flushWaitUntil()
    expect((await res.json<{ paymentState: string }>()).paymentState).toBe('paid')
    expect(emailOutbox.map((m) => m.subject)).toEqual(['Your LCA membership is paid'])
  })

  it('for a child goes to the parent, and the success page is told the child\'s date', async () => {
    const parent = await seedMember({ fullName: 'Pat Parent' })
    const child = await seedMember({ fullName: 'Casey Child' })
    await env.DB.prepare('UPDATE members SET guardian_id = ? WHERE id = ?').bind(parent, child).run()
    await pending(child, 'pay-mail-3')
    const res = await invoke(confirmPost, { method: 'POST', as: parent, body: { paymentId: 'pay-mail-3' } })
    await flushWaitUntil()
    const body = await res.json<{ child: { membershipExpiry: string } }>()
    expect(body.child.membershipExpiry).toBe(await expiry(child))
    const to = (await env.DB.prepare('SELECT email FROM members WHERE id = ?').bind(parent).first<{ email: string }>())!.email
    expect(emailOutbox.map((m) => m.to)).toEqual([to])
    expect(emailOutbox[0].text).toContain('Casey Child')
  })
})
