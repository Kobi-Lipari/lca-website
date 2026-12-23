// test/integration/practice-events.test.ts
// The practice events of scripts/seed (npm run db:practice:load, :roles and :clear), run here on a database built from
// the migrations: what a load leaves is what the pages need on the day it is run, loading twice changes nothing, the
// parts people take survive a reset, and a clear takes away everything it brought and nothing else.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { EventModeResponse } from '../../domain/contracts/eventMode'
import type { LiveResponse } from '../../domain/contracts/live'
import { onRequestGet as eventMode } from '../../functions/api/me/event-mode'
import { onRequestPost as startOrder } from '../../functions/api/registrations/household'
import { onRequestGet as liveGet } from '../../functions/api/tournaments/[id]/live'
import clearSql from '../../scripts/seed/practice-clear.sql?raw'
import loadSql from '../../scripts/seed/practice-load.sql?raw'
import rolesSql from '../../scripts/seed/practice-roles.sql?raw'
import PACKAGE from '../../package.json?raw'
import { splitSql } from '../shared/splitSql'
import { seedMember, seedRegistration, seedTournament } from './factories'
import { invoke, resetHarness } from './harness'

vi.mock('../../functions/utils/registration/checkout', () => ({ HOUSEHOLD_CHECKOUT_ON: true }))
vi.mock('../../functions/utils/live/publishSwitch', () => ({ PUBLISH_ROUNDS_ON: true }))
// The card's own setting is on for every event once its build switch is.
vi.mock('../../functions/utils/siteSettingsSwitch', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../functions/utils/siteSettingsSwitch')>()), EVENT_DAY_CARD_ON: true }))

const run = (sql: string) => env.DB.batch(splitSql(sql).map((s) => env.DB.prepare(s)))
const load = async () => { await run(clearSql); await run(loadSql); await run(rolesSql) }
const count = async (sql: string, ...args: unknown[]) => (await env.DB.prepare(`SELECT COUNT(*) n FROM ${sql}`).bind(...args).first<{ n: number }>())!.n
const TABLES = ['clubs', 'members', 'tournaments', 'tournament_sections', 'tournament_schedules', 'tournament_schedule_rounds', 'tournament_directors', 'tournament_games', 'round_publications', 'registrations', 'registration_orders', 'registration_order_lines', 'payments']
const counts = async () => Object.fromEntries(await Promise.all(TABLES.map(async (t) => [t, await count(t)])))
const faults = async () => (await env.DB.prepare('PRAGMA foreign_key_check').all()).results.length
const roles = (value: object) => env.DB.prepare(`INSERT INTO site_settings (key, value) VALUES ('practice.roles', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).bind(JSON.stringify(value)).run()
const day = (offset: number) => new Date(Date.now() - 6 * 3_600_000 + offset * 86_400_000).toISOString().slice(0, 10)

beforeEach(() => { resetHarness(); vi.stubGlobal('caches', undefined) })
afterEach(() => vi.unstubAllGlobals())

describe('the practice events', () => {
  it('load as one event under way today, one finished and two open for sign-up, and loading again changes nothing', async () => {
    await load()
    const first = await counts()
    expect(await faults()).toBe(0)
    const { results } = await env.DB.prepare(`SELECT id, date, end_date, status, registration_status, live_state FROM tournaments WHERE id LIKE 'practice-%' ORDER BY date`)
      .all<{ id: string; date: string; end_date: string; status: string; registration_status: string; live_state: string }>()
    const [done, now, soon, club] = results
    expect(done).toMatchObject({ id: 'practice-fall-quick', status: 'completed', live_state: 'finished' })
    expect(done.end_date < day(-6)).toBe(true)
    expect(now).toMatchObject({ id: 'practice-winter-open', date: day(-1), end_date: day(1), status: 'active', registration_status: 'closed', live_state: 'live' })
    expect(soon).toMatchObject({ id: 'practice-family-day', registration_status: 'open' })
    expect(soon.date > day(20)).toBe(true)
    expect(club).toMatchObject({ id: 'practice-club-night', registration_status: 'open' })

    const live = await (await invoke(liveGet, { params: { id: now.id } })).json<LiveResponse>()
    expect(JSON.stringify(live)).toContain('Rook Testerman')

    await load()
    expect(await counts()).toEqual(first)
  })

  it('gives the people named their parts, keeps the parts over a reset, and hands them back', async () => {
    const [player, parent, director] = [await seedMember(), await seedMember(), await seedMember()]
    await load()
    expect((await invoke(eventMode, { path: '/api/me/event-mode', as: player })).status).toBe(204)
    await roles({ player, parent, directors: [director, 'no-such-member'] })
    for (const step of [() => run(rolesSql), load]) {
      await step()
      const shown = async (as: string) => (await (await invoke(eventMode, { path: '/api/me/event-mode', as })).json<EventModeResponse>()).items.map((i) => i.tournamentId)
      expect(await shown(player)).toContain('practice-winter-open')
      expect(await shown(parent)).toContain('practice-winter-open')
      expect(await shown(director)).toContain('practice-winter-open')
      expect(await count(`tournament_games WHERE tournament_id = 'practice-winter-open' AND round = 3 AND ? IN (white_member_id, black_member_id)`, player)).toBe(1)
      expect(await count('members WHERE guardian_id = ?', parent)).toBe(2)
      expect(await count('tournament_directors WHERE member_id = ?', director)).toBe(4)
    }
    await roles({ player: null, parent: null, directors: [] })
    await run(rolesSql)
    expect((await invoke(eventMode, { path: '/api/me/event-mode', as: player })).status).toBe(204)
    expect(await count('members WHERE guardian_id = ?', parent)).toBe(0)
    expect(await count('tournament_directors WHERE member_id = ?', director)).toBe(0)
    expect(await faults()).toBe(0)
  })

  it('clear away with everything tried on them, and leave the rest of the database alone', async () => {
    await run(clearSql)
    const other = await seedTournament({ sections: [{ name: 'Open', entryFee: 30 }] })
    const tester = await seedMember({ membershipStatus: 'active' })
    await seedRegistration({ tournamentId: other, memberId: tester })
    const before = await counts()

    await roles({ player: null, parent: tester, directors: [tester] })
    await load()
    const order = await invoke(startOrder, { method: 'POST', as: tester, body: { tournamentId: 'practice-family-day', idempotencyKey: 'practice-order-1', players: [{ section: 'Open' }] } })
    expect(order.status).toBe(201)
    expect(await count(`registration_orders WHERE tournament_id = 'practice-family-day'`)).toBe(1)
    // The club's event is free and asks for no membership, so its order is complete with no payment page.
    const free = await invoke(startOrder, { method: 'POST', as: await seedMember(), body: { tournamentId: 'practice-club-night', idempotencyKey: 'practice-order-2', players: [{ section: 'Everyone' }] } })
    expect(await free.json()).toMatchObject({ totalCents: 0, paymentUrl: null })

    await run(clearSql)
    expect(await counts()).toEqual({ ...before, members: before.members + 1 })
    expect(await faults()).toBe(0)
  })
})

describe('the commands', () => {
  it('each stop at the preview guard first and name the preview database alone', () => {
    const { scripts } = JSON.parse(PACKAGE) as { scripts: Record<string, string> }
    for (const name of ['load', 'roles', 'clear']) {
      const steps = scripts[`db:practice:${name}`].split(' && ').filter((s) => !s.startsWith('npm run db:practice:'))
      expect(steps[0]).toContain(`scripts/db/preview-guard.ts --seed scripts/seed/practice-${name}.sql lca-db-preview`)
      expect(steps[1]).toBe(`wrangler d1 execute lca-db-preview --remote --env preview --file=scripts/seed/practice-${name}.sql`)
    }
    expect(scripts['db:practice:load'].startsWith('npm run db:practice:clear && ')).toBe(true)
  })
})
