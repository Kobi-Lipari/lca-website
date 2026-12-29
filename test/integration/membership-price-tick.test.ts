// test/integration/membership-price-tick.test.ts — the prices that depend on who is buying need their tick, and keep it
// with the payment. Stripe is the harness's stand-in; every person here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { onRequestPost as checkout } from '../../functions/api/membership/checkout'
import { PRICE_FOR, priceConfirmation, tickRefusal } from '../../domain/membership/priceFor'
import { seedMember } from './factories'
import { invoke, resetHarness, stripeSessions } from './harness'

beforeEach(resetHarness)

const buy = (as: string, body: Record<string, unknown>) => invoke(checkout, { method: 'POST', as, body })
const kept = async (member: string) =>
  (await env.DB.prepare('SELECT price_confirmed FROM payments WHERE member_id = ?').bind(member).first<{ price_confirmed: string | null }>())?.price_confirmed

describe('a Scholastic or Senior checkout', () => {
  it.each(['scholastic', 'senior'] as const)('%s: needs the tick, and keeps it with the payment', async (tier) => {
    const me = await seedMember()
    for (const confirmed of [undefined, false, 'true']) {
      const refused = await buy(me, { tier, confirmed })
      expect(refused.status).toBe(400)
      expect(await refused.json()).toEqual({ error: tickRefusal(PRICE_FOR[tier]!) })
    }
    expect(stripeSessions).toHaveLength(0)
    expect((await buy(me, { tier, confirmed: true })).status).toBe(200)
    expect(await kept(me)).toBe(priceConfirmation(PRICE_FOR[tier]!, false))
  })

  it('for a child keeps the parent\'s tick', async () => {
    const parent = await seedMember()
    const child = await seedMember({ membershipStatus: 'none' })
    await env.DB.prepare('UPDATE members SET guardian_id = ? WHERE id = ?').bind(parent, child).run()
    expect((await buy(parent, { tier: 'scholastic', childId: child, confirmed: true })).status).toBe(200)
    expect(await kept(child)).toBe(priceConfirmation(PRICE_FOR.scholastic!, true))
  })

  it('is not asked of the other prices', async () => {
    const me = await seedMember()
    expect((await buy(me, { tier: 'adult' })).status).toBe(200)
    expect(await kept(me)).toBeNull()
  })

  it('still starts before migration 0114 has added the column', async () => {
    const me = await seedMember()
    const lagging = new Proxy(env.DB, {
      get(target, prop) {
        if (prop === 'prepare') {
          return (sql: string) => {
            if (!sql.includes('price_confirmed')) return target.prepare(sql)
            const stub = { bind: () => stub, run: async () => { throw new Error('D1_ERROR: no such column: price_confirmed') } }
            return stub as unknown as D1PreparedStatement
          }
        }
        const value = Reflect.get(target, prop) as unknown
        return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(target) : value
      },
    }) as D1Database
    const res = await invoke(checkout, { method: 'POST', as: me, body: { tier: 'senior', confirmed: true }, env: { DB: lagging } })
    expect(res.status).toBe(200)
    expect(await kept(me)).toBeNull()
  })
})
