// test/integration/site-load-rows.test.ts
// Rows read on busy pages, before and after, on made-up data: the homepage's
// feed, the dashboard's entries, and the two payment lookups that 0082 gives
// an index. Each case also holds that what the page shows is unchanged.
import { describe, it, expect, beforeAll } from 'vitest'
import { env } from 'cloudflare:test'
import { invoke } from './harness'
import { seedMember, seedRegistration, seedTournament } from './factories'
import { louisianaFirst, type UnifiedTournament } from '@/areas/events/clearinghouse'

import { onRequestGet as feedGet } from '../../functions/api/clearinghouse'
import { onRequestGet as meGet } from '../../functions/api/me'

type Meta = { meta?: { rows_read?: number } }

/**
 * A database over the test's D1 that adds up the rows each statement reads,
 * as D1 reports them in meta.rows_read. first() and raw() report no meta, so
 * each is also run once through all() to be counted; every statement here
 * only reads.
 */
function rowCounter(): { db: D1Database; read: () => number } {
  let read = 0
  const count = (answer: Meta) => { read += answer.meta?.rows_read ?? 0 }
  const real = new WeakMap<object, D1PreparedStatement>()
  const wrap = (statement: D1PreparedStatement): D1PreparedStatement => {
    const counted = async () => count(await statement.all())
    const wrapped = {
      bind: (...values: unknown[]) => wrap(statement.bind(...values)),
      all: async () => { const answer = await statement.all(); count(answer); return answer },
      run: async () => { const answer = await statement.run(); count(answer); return answer },
      first: async (column?: string) => { await counted(); return column === undefined ? statement.first() : statement.first(column) },
      raw: async (options?: { columnNames?: boolean }) => { await counted(); return statement.raw(options as { columnNames: true }) },
    }
    real.set(wrapped, statement)
    return wrapped as unknown as D1PreparedStatement
  }
  const db = {
    prepare: (sql: string) => wrap(env.DB.prepare(sql)),
    batch: async (statements: D1PreparedStatement[]) => {
      const answers = await env.DB.batch(statements.map((s) => real.get(s) ?? s))
      for (const answer of answers) count(answer)
      return answers
    },
    exec: (sql: string) => env.DB.exec(sql),
    dump: () => env.DB.dump(),
  }
  return { db: db as unknown as D1Database, read: () => read }
}

/** Rows one statement reads, run on its own. */
async function rowsRead(sql: string, ...binds: unknown[]): Promise<number> {
  const answer = await env.DB.prepare(sql).bind(...binds).all()
  return answer.meta.rows_read ?? 0
}

/** A date this many days from today, as the tables keep one. */
function inDays(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
}

/** What the homepage draws from a feed: its five rows and its banner, as HomePage.tsx works them out. */
function homeShows(feed: UnifiedTournament[]) {
  const list = louisianaFirst(feed.filter((t) => t.status !== 'completed'))
  const banner = list.find((t) => t.source === 'lca' && t.registration_status === 'open') ?? list.find((t) => t.state === 'LA')
  return { rows: list.slice(0, 5), banner }
}

describe('the homepage feed reads only the rows the homepage shows', () => {
  beforeAll(async () => {
    // 40 LCA events with 8 entries each, a quarter completed, and the first open one far down the list.
    const players = await Promise.all(Array.from({ length: 8 }, (_, i) => seedMember({ fullName: `Player ${i + 1}`, email: `player-${i + 1}@example.org` })))
    for (let i = 0; i < 40; i++) {
      const id = await seedTournament({
        name: `Sample Open ${i + 1}`,
        date: inDays(10 + i),
        status: i % 4 === 0 ? 'completed' : 'upcoming',
        registrationStatus: i === 30 ? 'open' : 'closed',
      })
      for (const memberId of players) await seedRegistration({ tournamentId: id, memberId })
    }
    // 30 partner events, half in Louisiana.
    for (let i = 0; i < 30; i++) {
      await env.DB.prepare(
        `INSERT INTO clearinghouse (id, name, start_date, end_date, organizer, city, state, venue, link, is_lca)
         VALUES (?1, ?2, ?3, ?3, 'Example Organizer', 'Sample City', ?4, '', 'https://example.org/sample', 0)`,
      ).bind(`site-load-ch-${i}`, `Sample Partner Open ${i + 1}`, inDays(5 + i * 2), i % 2 === 0 ? 'LA' : 'MS').run()
    }
  })

  it('reads fewer rows and draws the same five rows and banner', async () => {
    const before = rowCounter()
    const whole = await (await invoke(feedGet, { path: '/api/clearinghouse?upcoming=true', env: { DB: before.db } })).json<{ tournaments: UnifiedTournament[] }>()
    const after = rowCounter()
    const home = await (await invoke(feedGet, { path: '/api/clearinghouse?upcoming=true&view=home', env: { DB: after.db } })).json<{ tournaments: UnifiedTournament[] }>()

    expect(homeShows(home.tournaments)).toEqual(homeShows(whole.tournaments))
    expect(homeShows(home.tournaments).banner?.name).toBe('Sample Open 31')
    expect(home.tournaments.length).toBeLessThanOrEqual(16)
    // The count of entries is read for the shown events alone: 40 events of 8 entries make the whole read over 320.
    expect(before.read()).toBeGreaterThan(320)
    expect(after.read()).toBeLessThan(before.read() / 2)
  })

  it('draws the same rows with events on the same day, an open event among the five, and a state asked for', async () => {
    // Three LCA events and two Louisiana partner events on one day, before all the others; the second LCA one is open.
    for (let i = 0; i < 3; i++) {
      await seedTournament({ name: `Sample Same Day ${i + 1}`, date: inDays(1), registrationStatus: i === 1 ? 'open' : 'closed' })
    }
    for (let i = 0; i < 2; i++) {
      await env.DB.prepare(
        `INSERT INTO clearinghouse (id, name, start_date, end_date, organizer, city, state, venue, link, is_lca)
         VALUES (?1, ?2, ?3, ?3, 'Example Organizer', 'Sample City', 'LA', '', 'https://example.org/sample', 0)`,
      ).bind(`site-load-same-${i}`, `Sample Partner Same Day ${i + 1}`, inDays(1)).run()
    }
    for (const asked of ['', '&state=LA', '&state=MS', '&state=all']) {
      const whole = await (await invoke(feedGet, { path: `/api/clearinghouse?upcoming=true${asked}` })).json<{ tournaments: UnifiedTournament[] }>()
      const home = await (await invoke(feedGet, { path: `/api/clearinghouse?upcoming=true${asked}&view=home` })).json<{ tournaments: UnifiedTournament[] }>()
      expect(homeShows(home.tournaments), asked).toEqual(homeShows(whole.tournaments))
    }
    const shown = homeShows((await (await invoke(feedGet, { path: '/api/clearinghouse?upcoming=true&view=home' })).json<{ tournaments: UnifiedTournament[] }>()).tournaments)
    expect(shown.rows.map((t) => t.name)).toEqual(['Sample Same Day 1', 'Sample Same Day 2', 'Sample Same Day 3', 'Sample Partner Same Day 1', 'Sample Partner Same Day 2'])
    expect(shown.banner?.name).toBe('Sample Same Day 2')
  })

  it('sends the whole feed when upcoming is false, whatever view says', async () => {
    const whole = await (await invoke(feedGet, { path: '/api/clearinghouse?upcoming=false' })).json()
    const home = await (await invoke(feedGet, { path: '/api/clearinghouse?upcoming=false&view=home' })).json()
    expect(home).toEqual(whole)
  })

  it('leaves the full feed as it was for the Tournaments and Scholastic pages', async () => {
    const whole = await (await invoke(feedGet, { path: '/api/clearinghouse?upcoming=true' })).json<{ tournaments: UnifiedTournament[] }>()
    expect(whole.tournaments.filter((t) => t.name.startsWith('Sample Open ')).length).toBe(30)
    expect(whole.tournaments.filter((t) => t.name.startsWith('Sample Partner Open ')).length).toBe(30)
  })
})

describe('the dashboard reads only the member\'s own entries and their children\'s', () => {
  it('reads fewer rows and answers the same entries', async () => {
    const parent = await seedMember({ fullName: 'Player One', email: 'player-one@example.org' })
    const child = await seedMember({ fullName: 'Player Two', email: 'player-two@example.org' })
    await env.DB.prepare('UPDATE members SET guardian_id = ? WHERE id = ?').bind(parent, child).run()
    // 60 other players with 5 entries each, and 2 entries for the parent and 1 for the child.
    const tournaments = await Promise.all(Array.from({ length: 5 }, (_, i) => seedTournament({ name: `Sample Event ${i + 1}`, date: inDays(20 + i) })))
    for (let p = 0; p < 60; p++) {
      const other = await seedMember({ fullName: `Player ${p + 3}`, email: `player-${p + 3}@example.org` })
      for (const tournamentId of tournaments) await seedRegistration({ tournamentId, memberId: other })
    }
    const own = [
      await seedRegistration({ tournamentId: tournaments[0], memberId: parent }),
      await seedRegistration({ tournamentId: tournaments[1], memberId: parent }),
      await seedRegistration({ tournamentId: tournaments[2], memberId: child }),
    ]

    const OLD = `SELECT r.*, t.name as tournament_name, t.date as tournament_date, t.location as tournament_location,
            p.full_name AS player_name, (r.member_id != ?1) AS is_child_entry
     FROM registrations r
     JOIN tournaments t ON t.id = r.tournament_id
     JOIN members p ON p.id = r.member_id
     WHERE r.member_id = ?1 OR p.guardian_id = ?1
     ORDER BY r.registered_at DESC`
    const NEW = OLD.replace('WHERE r.member_id = ?1 OR p.guardian_id = ?1', 'WHERE r.member_id IN (SELECT ?1 UNION ALL SELECT id FROM members WHERE guardian_id = ?1)')
    const before = await rowsRead(OLD, parent)
    const after = await rowsRead(NEW, parent)
    expect(before).toBeGreaterThanOrEqual(300)
    expect(after).toBeLessThan(20)

    const res = await invoke(meGet, { as: parent, path: '/api/me' })
    expect(res.status).toBe(200)
    const body = await res.json<{ registrations: Array<{ id: string; is_child_entry: number; player_name: string }> }>()
    expect(body.registrations.map((r) => r.id).sort()).toEqual([...own].sort())
    expect(body.registrations.find((r) => r.id === own[2])).toMatchObject({ is_child_entry: 1, player_name: 'Player Two' })
  })

  it('lists entries made in the same second in the order they were written', async () => {
    const parent = await seedMember({ fullName: 'Player Three', email: 'player-three@example.org' })
    const kids = await Promise.all(['Player Four', 'Player Five'].map((fullName, i) => seedMember({ id: i === 0 ? 'zz-site-load-kid' : 'aa-site-load-kid', fullName, email: `player-${i + 4}-kid@example.org` })))
    for (const kid of kids) await env.DB.prepare('UPDATE members SET guardian_id = ? WHERE id = ?').bind(parent, kid).run()
    const tournamentId = await seedTournament({ name: 'Sample One Checkout', date: inDays(30) })
    const add = env.DB.prepare(
      `INSERT INTO registrations (id, tournament_id, member_id, section, payment_status, registered_at)
       VALUES (?1, ?2, ?3, 'Open', 'paid', '2026-11-02 19:00:00')`,
    )
    const written = ['site-load-tie-1', 'site-load-tie-2', 'site-load-tie-3']
    await env.DB.batch([add.bind(written[0], tournamentId, kids[0]), add.bind(written[1], tournamentId, kids[1]), add.bind(written[2], tournamentId, parent)])
    const body = await (await invoke(meGet, { as: parent, path: '/api/me' })).json<{ registrations: Array<{ id: string }> }>()
    expect(body.registrations.map((r) => r.id)).toEqual(written)
  })
})

describe('the payment lookups that 0082 indexes', () => {
  it('finds a payment by its entry and by its Stripe session without reading the table', async () => {
    const payer = await seedMember({ fullName: 'Player One', email: 'player-one-pays@example.org' })
    const insert = env.DB.prepare(
      `INSERT INTO payments (id, member_id, amount, type, reference_id, status, stripe_session_id)
       VALUES (?1, ?2, 25, 'tournament', ?3, 'pending', ?4)`,
    )
    await env.DB.batch(Array.from({ length: 400 }, (_, i) => insert.bind(`site-load-pay-${i}`, payer, `site-load-reg-${i}`, `cs_test_sample_${i}`)))

    const byEntry = (indexed: boolean) => `SELECT id, status FROM payments${indexed ? '' : ' NOT INDEXED'} WHERE reference_id = ? AND type = 'tournament'`
    const bySession = (indexed: boolean) => `SELECT reference_id FROM payments${indexed ? '' : ' NOT INDEXED'} WHERE stripe_session_id = ? AND type = 'tournament' AND status != 'completed'`

    for (const [name, sql, value] of [['entry', byEntry, 'site-load-reg-200'], ['session', bySession, 'cs_test_sample_200']] as const) {
      const before = await rowsRead(sql(false), value)
      const after = await rowsRead(sql(true), value)
      expect(before, name).toBeGreaterThanOrEqual(400)
      expect(after, name).toBeLessThanOrEqual(2)
      expect((await env.DB.prepare(sql(true)).bind(value).all()).results).toEqual((await env.DB.prepare(sql(false)).bind(value).all()).results)
    }
    const plan = await env.DB.prepare(`EXPLAIN QUERY PLAN ${bySession(true)}`).bind('cs_test_sample_1').all<{ detail: string }>()
    expect(plan.results.map((r) => r.detail).join(' ')).toContain('idx_payments_stripe_session_id')
  })
})
