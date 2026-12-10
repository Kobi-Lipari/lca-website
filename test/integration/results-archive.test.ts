// test/integration/results-archive.test.ts
// GET /api/results (WS10): the finished LCA events of a year, newest first, each
// with its section winners and no standings; the years that have results; the
// State Championship filter. From today's tables: an event is finished when its
// status is 'completed' and a game has a result. A hidden draft, an event not
// finished and one with nothing played are never listed. Every name here is made
// up.
import { beforeEach, describe, expect, it } from 'vitest'
import { env } from 'cloudflare:test'
import { onRequestGet } from '../../functions/api/results'
import { invoke, resetHarness } from './harness'
import { clearEvents, seedFinishedEvent } from './helpers/news'

interface Answer { events: Array<{ id: string; name: string; winners_line: string; is_state_championship: number }>; years: number[]; year: number | null }
const ask = async (query = '') => (await (await invoke(onRequestGet, { path: `/api/results${query}` })).json<Answer>())

beforeEach(async () => {
  resetHarness()
  await clearEvents()
})

describe('the results index', () => {
  it('lists a year newest first, with the winners and no standings table', async () => {
    await seedFinishedEvent({ id: 'r-a', name: 'Spring Sample Open', date: '2026-03-07', players: ['Avery Sample', 'Riley Example'] })
    await seedFinishedEvent({ id: 'r-b', name: 'Fall Sample Open', date: '2026-10-10', players: ['Jordan Sample', 'Casey Example'] })
    const answer = await ask()
    expect(answer.year).toBe(2026)
    expect(answer.events.map((e) => e.id)).toEqual(['r-b', 'r-a'])
    expect(answer.events[0].winners_line).toBe('Open: Jordan Sample')
    expect(Object.keys(answer.events[0]).sort()).toEqual(['date', 'end_date', 'id', 'is_state_championship', 'location', 'name', 'winners', 'winners_line'])
  })

  it('picks the newest year with results, lists every year, and answers a year asked for', async () => {
    await seedFinishedEvent({ id: 'y-25', name: 'Old Sample Open', date: '2025-04-05' })
    await seedFinishedEvent({ id: 'y-26', name: 'New Sample Open', date: '2026-04-05' })
    const newest = await ask()
    expect(newest.years).toEqual([2026, 2025])
    expect(newest.events.map((e) => e.id)).toEqual(['y-26'])
    expect((await ask('?year=2025')).events.map((e) => e.id)).toEqual(['y-25'])
    expect((await ask('?year=1999')).events).toEqual([])
    expect((await ask('?year=banana')).year).toBe(2026)
  })

  it('keeps the State Championship events when asked', async () => {
    await seedFinishedEvent({ id: 'c-1', name: 'Plain Sample Open', date: '2026-04-05' })
    await seedFinishedEvent({ id: 'c-2', name: 'Sample State Championship', date: '2026-05-05' })
    await env.DB.prepare(`UPDATE tournaments SET is_state_championship = 1 WHERE id = 'c-2'`).run()
    const only = await ask('?type=championship')
    expect(only.events.map((e) => [e.id, e.is_state_championship])).toEqual([['c-2', 1]])
  })

  it('leaves out a hidden draft, an event not finished and one with nothing played', async () => {
    await seedFinishedEvent({ id: 'x-1', name: 'Draft', date: '2026-04-05', isVisible: false })
    await seedFinishedEvent({ id: 'x-2', name: 'Running', date: '2026-04-06', status: 'active' })
    await seedFinishedEvent({ id: 'x-3', name: 'Upcoming', date: '2026-04-07', status: 'upcoming' })
    await seedFinishedEvent({ id: 'x-4', name: 'No games', date: '2026-04-08', withGames: false })
    const answer = await ask()
    expect(answer.events).toEqual([])
    expect(answer.years).toEqual([])
    expect(answer.year).toBeNull()
  })

  it('names co-winners of a section, and counts a large tie instead of listing it', async () => {
    const id = await seedFinishedEvent({ id: 't-1', name: 'Tied Sample Open', date: '2026-04-05', players: ['Avery Sample', 'Riley Example', 'Casey Sample', 'Jordan Example'] })
    const who = async (name: string) => (await env.DB.prepare('SELECT id FROM members WHERE full_name = ?').bind(name).first<{ id: string }>())!.id
    await env.DB.prepare(`INSERT INTO tournament_games (id, tournament_id, round, board, section, white_member_id, black_member_id, result) VALUES ('t-1-g2', ?, 1, 2, 'Open', ?, ?, '1-0')`)
      .bind(id, await who('Casey Sample'), await who('Jordan Example')).run()
    expect((await ask()).events[0].winners_line).toBe('Open: Avery Sample and Casey Sample')
  })
})
