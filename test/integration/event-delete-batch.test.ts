// test/integration/event-delete-batch.test.ts
//
// DELETE /api/admin/tournaments/[id] takes the whole event in one batch.
// - An LCA admin's delete of an event with a row in every table under it:
//   the entries, games, directors, reminders, round publications, result
//   reports, follows, sections, schedules, entrant mail and round email
//   opt-outs all go. A member's scanned game stays in their My games, untied
//   from the event's game; the event's scan uploads stay with the event taken
//   off them; a state champion row keeps its title with the event taken off
//   it; payments and household orders stay as the record of what was paid.
//   Nothing under another event changes.
// - Before, the admin's delete ran six statements one at a time and missed
//   the round publications and the scan uploads. Their references to the
//   event have no cascade, so the event's own row could not be deleted after
//   its entries and games were already gone. Each of the two alone is shown
//   here, on a twin event, to stop the old six half way, and to be deleted
//   with the event now. The result reports went with their games before, by
//   cascade; the list now names them too.
// - One batch: when the event's own row cannot be deleted, nothing is
//   deleted. A table made in the test, with a reference to the event and no
//   cascade, stands in for any row the list might ever miss.
// - A creator's delete of their own draft, once CREATION_ROLES_ON is set,
//   runs the same batch after its guard.
// All data is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestDelete as deleteTournament } from '../../functions/api/admin/tournaments/[id]'
import { seedAdmin, seedDirector, seedMember, seedRegistration, seedTournament, seedTournamentDirector } from './factories'
import { invoke, resetHarness } from './harness'

const flags = vi.hoisted(() => ({ rolesOn: false }))
vi.mock('../../functions/utils/events/creation', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/events/creation')>()
  return {
    ...real,
    get CREATION_ROLES_ON() {
      return flags.rolesOn
    },
  }
})

beforeEach(resetHarness)
afterEach(() => {
  flags.rolesOn = false
  vi.restoreAllMocks()
})

let seq = 0

const run = (sql: string, ...binds: unknown[]) => env.DB.prepare(sql).bind(...binds).run()
const count = async (sql: string, ...binds: unknown[]) => (await env.DB.prepare(sql).bind(...binds).first<{ n: number }>())?.n ?? 0

/** The rows that name the event, table by table, with the column that names it. */
const NAMED: ReadonlyArray<readonly [string, string]> = [
  ['tournaments', 'id'],
  ['registrations', 'tournament_id'],
  ['tournament_games', 'tournament_id'],
  ['tournament_directors', 'tournament_id'],
  ['tournament_reminders', 'tournament_id'],
  ['tournament_attendee_reminders', 'tournament_id'],
  ['tournament_sections', 'tournament_id'],
  ['tournament_schedules', 'tournament_id'],
  ['round_publications', 'tournament_id'],
  ['result_reports', 'tournament_id'],
  ['entrant_sends', 'tournament_id'],
  ['scan_jobs', 'tournament_id'],
  ['state_champions', 'tournament_id'],
  ['registration_orders', 'tournament_id'],
]

/** Every count of rows tied to the event, in one read. */
async function rowsOf(tournamentId: string): Promise<Record<string, number>> {
  const row = await env.DB.prepare(
    `SELECT ${NAMED.map(([table, column]) => `(SELECT COUNT(*) FROM ${table} WHERE ${column} = ?1) AS ${table}`).join(', ')},
            (SELECT COUNT(*) FROM follows WHERE target_kind = 'event' AND target_key = ?1) AS follows,
            (SELECT COUNT(*) FROM round_alert_optouts o JOIN registrations r ON r.id = o.registration_id WHERE r.tournament_id = ?1) AS round_alert_optouts,
            (SELECT COUNT(*) FROM tournament_schedule_rounds sr JOIN tournament_schedules s ON s.id = sr.schedule_id WHERE s.tournament_id = ?1) AS tournament_schedule_rounds`,
  ).bind(tournamentId).first<Record<string, number>>()
  return { ...row } as Record<string, number>
}

interface Seeded {
  id: string
  player: string
  scannedGame: string
  scanJob: string
  champion: string
  payment: string
  order: string
}

/**
 * A published event with a row in every table under it: an entry with a round email opt-out and a paid payment, a
 * director, a reminder asked for and one sent, a game with a result report, a round published, a follow, a schedule
 * with a round, an entrant mail, a scan upload whose scanned game is tied to the game, a state champion row and a
 * household order with a line for the entry.
 */
async function seedFullEvent(): Promise<Seeded> {
  const n = ++seq
  const id = await seedTournament({ name: `Batch Probe Open ${n}` })
  const player = await seedMember()
  const opponent = await seedMember()
  const entry = await seedRegistration({ tournamentId: id, memberId: player })
  await run('INSERT INTO round_alert_optouts (registration_id, member_id) VALUES (?, ?)', entry, player)
  const payment = `pay-batch-${n}`
  await run("INSERT INTO payments (id, member_id, amount, type, reference_id, status) VALUES (?, ?, 25, 'tournament', ?, 'completed')", payment, player, entry)
  await seedTournamentDirector(id, await seedMember())
  await run('INSERT INTO tournament_reminders (id, member_id, tournament_id, email) VALUES (?, ?, ?, ?)', `rem-batch-${n}`, player, id, `${player}@test.lca`)
  await run('INSERT INTO tournament_attendee_reminders (id, tournament_id, member_id, reminder_number) VALUES (?, ?, ?, 1)', `att-batch-${n}`, id, player)
  const section = (await env.DB.prepare('SELECT id FROM tournament_sections WHERE tournament_id = ? ORDER BY position LIMIT 1').bind(id).first<{ id: string }>())!.id
  const game = `game-batch-${n}`
  await run(
    "INSERT INTO tournament_games (id, tournament_id, round, board, section, section_id, white_member_id, black_member_id, result) VALUES (?, ?, 1, 1, 'Open', ?, ?, ?, 'pending')",
    game, id, section, player, opponent,
  )
  await run("INSERT INTO result_reports (game_id, tournament_id, round, reporter_member_id, reporter_side, result) VALUES (?, ?, 1, ?, 'white', '1-0')", game, id, player)
  await run("INSERT INTO round_publications (tournament_id, round, section_id, published_at) VALUES (?, 1, ?, datetime('now'))", id, section)
  await run("INSERT INTO follows (member_id, target_kind, target_key) VALUES (?, 'event', ?)", opponent, id)
  const schedule = `sched-batch-${n}`
  await run("INSERT INTO tournament_schedules (id, tournament_id) VALUES (?, ?)", schedule, id)
  await run("INSERT INTO tournament_schedule_rounds (schedule_id, round, time) VALUES (?, 1, '10:00')", schedule)
  await run("INSERT INTO entrant_sends (id, tournament_id, message_key, subject, body) VALUES (?, ?, 'note', 'A note', 'Made-up words.')", `send-batch-${n}`, id)
  const scanJob = `scan-batch-${n}`
  await run("INSERT INTO scan_jobs (id, started_by, kind, game_id, tournament_id, pages, status) VALUES (?, ?, 'player', ?, ?, 1, 'read')", scanJob, player, game, id)
  const scannedGame = `scanned-batch-${n}`
  await run(
    "INSERT INTO scanned_games (id, job_id, member_id, status, game_id, linked_at, linked_by) VALUES (?, ?, ?, 'checked', ?, datetime('now'), ?)",
    scannedGame, scanJob, player, game, player,
  )
  const champion = `champ-batch-${n}`
  await run("INSERT INTO state_champions (id, year, title, champion, tournament_id) VALUES (?, 2026, 'Made-up title', 'Made-up Champion', ?)", champion, id)
  const order = `order-batch-${n}`
  await run("INSERT INTO registration_orders (id, payer_member_id, tournament_id, idempotency_key, status, total_cents, plan_json) VALUES (?, ?, ?, ?, 'paid', 2500, '{}')", order, player, id, `key-${n}`)
  await run("INSERT INTO registration_order_lines (order_id, kind, member_id, registration_id, label, amount_cents) VALUES (?, 'entry', ?, ?, 'Open', 2500)", order, player, entry)
  return { id, player, scannedGame, scanJob, champion, payment, order }
}

/** The admin's delete before this change: six statements, run one at a time. */
const OLD_SIX = [
  'DELETE FROM registrations WHERE tournament_id = ?',
  'DELETE FROM tournament_games WHERE tournament_id = ?',
  'DELETE FROM tournament_directors WHERE tournament_id = ?',
  'DELETE FROM tournament_reminders WHERE tournament_id = ?',
  'DELETE FROM tournament_attendee_reminders WHERE tournament_id = ?',
  'DELETE FROM tournaments WHERE id = ?',
]

const adminDelete = async (id: string) => invoke(deleteTournament, { method: 'DELETE', as: await seedAdmin(), params: { id } })

/** Counts with the event's own rows gone and only the kept ones left. */
const AFTER = {
  tournaments: 0, registrations: 0, tournament_games: 0, tournament_directors: 0, tournament_reminders: 0,
  tournament_attendee_reminders: 0, tournament_sections: 0, tournament_schedules: 0, round_publications: 0,
  result_reports: 0, entrant_sends: 0, scan_jobs: 0, state_champions: 0, registration_orders: 1,
  follows: 0, round_alert_optouts: 0, tournament_schedule_rounds: 0,
}

describe('an LCA admin\'s delete of an event', () => {
  it('takes every row under the event, keeps the members\' scanned games, the champion row and the money records, and touches no other event', async () => {
    const event = await seedFullEvent()
    const other = await seedFullEvent()
    const otherBefore = await rowsOf(other.id)
    expect(Object.values(await rowsOf(event.id)).every((n) => n >= 1)).toBe(true)

    const res = await adminDelete(event.id)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ success: true })

    expect(await rowsOf(event.id)).toEqual(AFTER)
    expect(await rowsOf(other.id)).toEqual(otherBefore)

    // The member's game stays in their My games, untied from the event's game, and its upload stays with no event.
    const game = await env.DB.prepare('SELECT member_id, game_id, linked_at, linked_by, job_id FROM scanned_games WHERE id = ?').bind(event.scannedGame).first()
    expect(game).toEqual({ member_id: event.player, game_id: null, linked_at: null, linked_by: null, job_id: event.scanJob })
    const job = await env.DB.prepare('SELECT tournament_id, game_id FROM scan_jobs WHERE id = ?').bind(event.scanJob).first()
    expect(job).toEqual({ tournament_id: null, game_id: null })
    // The other event's game is still tied.
    expect(await count('SELECT COUNT(*) AS n FROM scanned_games WHERE id = ? AND linked_at IS NOT NULL AND game_id IS NOT NULL', other.scannedGame)).toBe(1)

    // The champion keeps the title; the payment and the household order stay as the record of what was paid.
    expect(await env.DB.prepare('SELECT title, tournament_id FROM state_champions WHERE id = ?').bind(event.champion).first()).toEqual({ title: 'Made-up title', tournament_id: null })
    expect(await count("SELECT COUNT(*) AS n FROM payments WHERE id = ? AND status = 'completed'", event.payment)).toBe(1)
    expect(await count('SELECT COUNT(*) AS n FROM registration_order_lines WHERE order_id = ?', event.order)).toBe(1)
  })

  for (const [table, add] of [
    ['round_publications', async (id: string, section: string) => run("INSERT INTO round_publications (tournament_id, round, section_id, published_at) VALUES (?, 1, ?, datetime('now'))", id, section)],
    ['scan_jobs', async (id: string, _section: string, game: string, member: string) => run("INSERT INTO scan_jobs (id, started_by, kind, game_id, tournament_id, pages, status) VALUES (?, ?, 'director', ?, ?, 1, 'read')", `scan-one-${++seq}`, member, game, id)],
  ] as const) {
    it(`deletes an event with a row in ${table}, an entry and a game, where the old six statements failed half way`, async () => {
      const seedOne = async () => {
        const id = await seedTournament()
        const member = await seedMember()
        const other = await seedMember()
        await seedRegistration({ tournamentId: id, memberId: member })
        const section = (await env.DB.prepare('SELECT id FROM tournament_sections WHERE tournament_id = ? LIMIT 1').bind(id).first<{ id: string }>())!.id
        const game = `game-one-${++seq}`
        await run("INSERT INTO tournament_games (id, tournament_id, round, board, section, section_id, white_member_id, black_member_id, result) VALUES (?, ?, 1, 1, 'Open', ?, ?, ?, 'pending')", game, id, section, member, other)
        await add(id, section, game, member)
        return id
      }
      const [id, twin] = [await seedOne(), await seedOne()]

      // The twin, through the six statements the admin's delete ran before, one at a time: the event's own row
      // cannot go, and by then its entry and game are already gone.
      let refused = false
      for (const statement of OLD_SIX) {
        try {
          await run(statement, twin)
        } catch {
          refused = true
        }
      }
      expect(refused).toBe(true)
      const half = await rowsOf(twin)
      expect([half.tournaments, half.registrations, half.tournament_games]).toEqual([1, 0, 0])

      const res = await adminDelete(id)
      expect(res.status).toBe(200)
      const left = await rowsOf(id)
      expect([left.tournaments, left[table], left.registrations, left.tournament_games]).toEqual([0, 0, 0, 0])
    })
  }

  it('is one batch: when the event\'s own row cannot be deleted, nothing under it is deleted either', async () => {
    const event = await seedFullEvent()
    // A table the list does not know, with a reference to the event and no cascade, holds the event's row.
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS batch_probe_hold (tournament_id TEXT NOT NULL REFERENCES tournaments(id))').run()
    await run('INSERT INTO batch_probe_hold (tournament_id) VALUES (?)', event.id)
    const before = await rowsOf(event.id)
    const scanned = await env.DB.prepare('SELECT game_id, linked_at FROM scanned_games WHERE id = ?').bind(event.scannedGame).first()

    const admin = await seedAdmin()
    const failed = await invoke(deleteTournament, { method: 'DELETE', as: admin, params: { id: event.id } })
      .then((res) => res.status >= 500, () => true)
    expect(failed).toBe(true)

    expect(await rowsOf(event.id)).toEqual(before)
    expect(await env.DB.prepare('SELECT game_id, linked_at FROM scanned_games WHERE id = ?').bind(event.scannedGame).first()).toEqual(scanned)
    await run('DELETE FROM batch_probe_hold WHERE tournament_id = ?', event.id)
  })
})

describe('a creator\'s delete of their own draft, with CREATION_ROLES_ON set', () => {
  beforeEach(() => {
    flags.rolesOn = true
  })

  it('runs the same batch after its guard: the draft\'s follows and scan uploads no longer hold it', async () => {
    const director = await seedDirector()
    const id = await seedTournament({ isVisible: false, createdBy: director })
    await seedTournamentDirector(id, director)
    const follower = await seedMember()
    await run("INSERT INTO follows (member_id, target_kind, target_key) VALUES (?, 'event', ?)", follower, id)
    const job = `scan-draft-${++seq}`
    await run("INSERT INTO scan_jobs (id, started_by, kind, tournament_id, pages, status) VALUES (?, ?, 'director', ?, 1, 'read')", job, director, id)

    const res = await invoke(deleteTournament, { method: 'DELETE', as: director, params: { id }, aal: 'aal1' })
    expect(res.status).toBe(200)
    const left = await rowsOf(id)
    expect(left.tournaments).toBe(0)
    expect(left.follows).toBe(0)
    expect(left.scan_jobs).toBe(0)
    expect(await count('SELECT COUNT(*) AS n FROM scan_jobs WHERE id = ? AND tournament_id IS NULL', job)).toBe(1)
  })
})
