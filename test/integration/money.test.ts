// test/integration/money.test.ts
//
// GET /api/admin/money: who may read it, and that its figures are the stored payment records'.
import { beforeEach, describe, expect, it } from 'vitest'
import { env } from 'cloudflare:test'
import { invoke, resetHarness, type Aal } from './harness'
import { seedAdmin, seedMember, seedRegistration, seedSeat, seedTournament } from './factories'
import { onRequestGet as moneyGet } from '../../functions/api/admin/money'
import { moneyResponseSchema, type MoneyResponse } from '../../domain/contracts/money'

beforeEach(async () => {
  await resetHarness()
  for (const table of ['registration_order_lines', 'registration_orders', 'payments', 'admin_audit_log']) await env.DB.prepare(`DELETE FROM ${table}`).run()
})

const get = (as: string | undefined, query = '', aal: Aal = 'aal2') => invoke(moneyGet, { as, aal, path: `/api/admin/money?${query}` })

/** Gives the member a current term on the Secretary-Treasurer seat, which the migrations already hold. */
async function seat(memberId: string) {
  const found = await env.DB.prepare(`SELECT id FROM board_members WHERE slug = 'secretary-treasurer'`).first<{ id: string }>()
  if (!found) return void (await seedSeat({ slug: 'secretary-treasurer' }, [memberId]))
  await env.DB.prepare('UPDATE board_members SET is_active = 1 WHERE id = ?').bind(found.id).run()
  await env.DB.prepare(`INSERT INTO board_seat_assignments (id, seat_id, member_id, started_at) VALUES (?, ?, ?, datetime('now'))`)
    .bind(`term-${memberId}`, found.id, memberId).run()
}

let n = 0
async function pay(row: {
  memberId: string | null; amount: number; type: 'membership' | 'tournament' | 'donation'; reference?: string
  status?: string; at?: string; intent?: string | null; payerName?: string | null
}) {
  const id = `pay-test-${++n}`
  await env.DB.prepare(
    `INSERT INTO payments (id, member_id, amount, type, reference_id, status, stripe_payment_intent, stripe_session_id, created_at, payer_name)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(id, row.memberId, row.amount, row.type, row.reference ?? row.type, row.status ?? 'completed', row.intent ?? null,
    row.intent ? `cs_secret_${n}` : null, row.at ?? '2026-11-10 18:00:00', row.payerName ?? null).run()
  return id
}

describe('who may read the money', () => {
  it('is an LCA admin with the second step or the Secretary-Treasurer seat without it, and nobody else', async () => {
    const admin = await seedAdmin()
    const treasurer = await seedMember()
    await seat(treasurer)
    const others = [await seedMember(), await seedMember({ role: 'lca_observer' }), await seedMember({ role: 'lca_officer' }), await seedMember({ role: 'club_rep' })]

    expect((await get(undefined)).status).toBe(401)
    for (const who of others) expect((await get(who)).status).toBe(403)
    for (const query of ['', 'format=csv']) {
      expect((await get(admin, query)).status).toBe(200)
      const refused = await get(admin, query, 'aal1')
      expect(refused.status).toBe(403)
      expect(await refused.response.json()).toMatchObject({ mfaRequired: true })
      expect((await get(treasurer, query, 'aal1')).status).toBe(200)
    }
    await env.DB.prepare(`UPDATE board_seat_assignments SET ended_at = datetime('now') WHERE member_id = ?`).bind(treasurer).run()
    expect((await get(treasurer)).status).toBe(403)
  })
})

describe('the figures', () => {
  it('match the stored records to the cent, with refunds, by kind and by Louisiana month', async () => {
    const admin = await seedAdmin()
    const ann = await seedMember({ fullName: 'Ann Example' })
    const ben = await seedMember({ fullName: 'Ben Example' })
    const event = await seedTournament({ name: 'Sample Open' })
    const paidEntry = await seedRegistration({ tournamentId: event, memberId: ann, paymentStatus: 'paid' })
    const refundedEntry = await seedRegistration({ tournamentId: event, memberId: ben, paymentStatus: 'refunded' })
    const cashEntry = await seedRegistration({ tournamentId: event, memberId: await seedMember(), paymentStatus: 'paid' })
    const unpaidEntry = await seedRegistration({ tournamentId: event, memberId: await seedMember(), paymentStatus: 'pending' })

    await pay({ memberId: ann, amount: 30.1, type: 'tournament', reference: paidEntry, intent: 'pi_a' })
    await pay({ memberId: ben, amount: 25, type: 'tournament', reference: refundedEntry, intent: 'pi_b' })
    await pay({ memberId: ann, amount: 5, type: 'tournament', reference: `extra:${refundedEntry}`, intent: 'pi_c' })
    await pay({ memberId: ben, amount: 20, type: 'tournament', reference: cashEntry, status: 'pending' })
    await pay({ memberId: ben, amount: 99, type: 'tournament', reference: unpaidEntry, status: 'pending' })
    await pay({ memberId: null, amount: 0.2, type: 'donation', intent: 'pi_d' })
    await pay({ memberId: null, amount: 40, type: 'membership', reference: 'adult', intent: 'pi_e', payerName: 'Gone Person' })
    // 8 pm on November 30 in Louisiana.
    await pay({ memberId: ann, amount: 12.5, type: 'donation', intent: 'pi_f', at: '2026-12-01 02:00:00' })
    // 1 am on December 1 there.
    await pay({ memberId: ann, amount: 7, type: 'donation', intent: 'pi_g', at: '2026-12-01 07:00:00' })
    // A free entry is not a payment.
    await pay({ memberId: ann, amount: 0, type: 'tournament' })

    const res = await get(admin, 'month=2026-11')
    const text = await res.response.text()
    expect(text).not.toMatch(/pi_|cs_secret|@test\.lca/)
    const body: MoneyResponse = moneyResponseSchema.parse(JSON.parse(text))
    expect(body.months.map((m) => [m.month, m.netCents])).toEqual([['2026-12', 700], ['2026-11', 10780]])
    expect(body.totals).toMatchObject({ count: 7, receivedCents: 13280, refundedCents: 2500, netCents: 10780 })
    expect(body.totals.byKind.map((k) => [k.kind, k.netCents])).toEqual([['entry', 5010], ['membership', 4000], ['donation', 1270], ['extra', 500]])
    expect(body.payments.map((p) => p.amountCents).sort((a, b) => a - b)).toEqual([20, 500, 1250, 2000, 2500, 3010, 4000])
    expect(body.payments.find((p) => p.amountCents === 2500)).toMatchObject({ status: 'refunded', who: 'Ben Example', card: true })
    expect(body.payments.find((p) => p.amountCents === 2000)).toMatchObject({ status: 'paid', card: false })
    expect(body.payments.find((p) => p.amountCents === 4000)).toMatchObject({ who: 'Gone Person', what: 'Adult membership' })
    expect(body.payments.find((p) => p.amountCents === 20)).toMatchObject({ who: 'Not signed in' })
    expect(body.notReceived).toBe(1)

    const withUnpaid = await (await get(admin, 'month=2026-11&unpaid=1')).response.json() as MoneyResponse
    expect(withUnpaid.payments.find((p) => p.amountCents === 9900)).toMatchObject({ status: 'unpaid' })

    const csvRes = await get(admin, 'month=2026-11&format=csv')
    expect(csvRes.response.headers.get('Content-Disposition')).toContain('lca-money-2026-11.csv')
    const csv = await csvRes.response.text()
    expect(csv).not.toMatch(/pi_|cs_secret|@test\.lca/)
    const [header, ...rows] = csv.replace('﻿', '').trim().split('\r\n').map((line) => line.match(/("(?:[^"]|"")*"|[^,]*)(,|$)/g)!.map((cell) => cell.replace(/,$/, '')))
    const sum = (name: string) => rows.reduce((total, row) => total + Math.round(Number(row[header.indexOf(name)]) * 100), 0)
    expect(rows).toHaveLength(8)
    expect([sum('Received'), sum('Refunded'), sum('Net')]).toEqual([13280, 2500, 10780])
    const log = await env.DB.prepare(`SELECT COUNT(*) AS n FROM admin_audit_log WHERE action = 'money_export'`).first<{ n: number }>()
    expect(log?.n).toBe(1)

    expect((await get(admin, 'month=nope')).status).toBe(400)
  })

  it('lists a held household order and its records as held', async () => {
    const admin = await seedAdmin()
    const payer = await seedMember({ fullName: 'Pat Payer' })
    const event = await seedTournament()
    const payment = await pay({ memberId: payer, amount: 35, type: 'membership', reference: 'adult', status: 'pending' })
    await env.DB.prepare(
      `INSERT INTO registration_orders (id, payer_member_id, tournament_id, idempotency_key, status, total_cents, plan_json, review_reason)
       VALUES ('order-1', ?, ?, 'key-1', 'review', 3500, '{}', 'A sample reason.')`,
    ).bind(payer, event).run()
    await env.DB.prepare(
      `INSERT INTO registration_order_lines (order_id, kind, member_id, payment_id, label, amount_cents) VALUES ('order-1', 'membership', ?, ?, 'Pat Payer: membership', 3500)`,
    ).bind(payer, payment).run()

    const body = await (await get(admin, 'month=all&unpaid=1')).response.json() as MoneyResponse
    expect(body.totals.receivedCents).toBe(0)
    expect(body.problems).toEqual([{ key: 'held', rows: [expect.objectContaining({ who: 'Pat Payer', what: 'A sample reason.', amountCents: 3500 })] }])
    expect(body.payments[0].note).toBe('The card was charged. The order is held for review.')
  })
})
