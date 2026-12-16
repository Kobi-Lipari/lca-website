// test/integration/contracts/tournaments-current.test.ts
// GET /api/tournaments in the paging plan's fourth part: `status=current` answers the events not completed, in full,
// and a short line for each completed one, newest first; `ids` answers those events in full. For every kind of reader
// (signed out, a member, a club rep, a director, an LCA admin and an observer), the two hold exactly what today's whole list gives that reader: the same current rows, in order,
// the same completed events, newest first, and the same full row for each, created_by only where the reader manages
// the event. Without either, the answer is today's. Every name is made up.
import { beforeEach, describe, expect, it } from 'vitest'
import { contracts } from '../../../domain/contracts'
import { TOURNAMENTS_IDS_MAX } from '../../../domain/contracts/events'
import { onRequestGet as tournamentsGet } from '../../../functions/api/tournaments'
import { seedClub, seedMember, seedTournament, seedTournamentDirector } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

beforeEach(resetHarness)

const contract = contracts['tournaments'].GET
type Row = { id: string; status: string; is_visible: number; club_id: string | null; created_by?: string | null; name: string; date: string }
type Line = { id: string; name: string; date: string; is_visible: number; club_id: string | null; created_by?: string | null }

async function read(as: string | undefined, query = ''): Promise<{ tournaments: Row[]; completed?: Line[] }> {
  const res = await invoke(tournamentsGet, { as, path: `/api/tournaments${query}` })
  expect(res.status, query).toBe(200)
  return await expectContract(res, contract.response) as { tournaments: Row[]; completed?: Line[] }
}

/** A club, a rep, a director and a mix of events: listed and drafts, current and completed, with ties on the date. */
async function world() {
  const club = await seedClub({ name: 'Sample Chess Club' })
  const other = await seedClub({ name: 'Other Chess Club' })
  const rep = await seedMember({ role: 'club_rep', clubId: club })
  const director = await seedMember({ role: 'tournament_director' })
  const creator = await seedMember({ role: 'lca_admin' })
  const made: string[] = []
  const add = async (o: Parameters<typeof seedTournament>[0]) => { made.push(await seedTournament({ createdBy: creator, ...o })); return made.at(-1)! }
  await add({ name: 'Sample Spring Open', date: '2027-03-13' })
  await add({ name: 'Sample Club Draft', date: '2027-02-06', clubId: club, isVisible: false })
  await add({ name: 'Other Club Draft', date: '2027-02-06', clubId: other, isVisible: false })
  const directed = await add({ name: 'Directed Draft', date: '2027-01-16', isVisible: false })
  await add({ name: 'Sample Live Swiss', date: '2026-12-05', status: 'active' })
  for (let i = 0; i < 7; i++) await add({ name: `Sample Past Open ${i}`, date: i < 3 ? '2026-06-06' : `2025-0${i}-01`, status: 'completed' })
  await add({ name: 'Sample Club Past Draft', date: '2026-05-02', clubId: club, isVisible: false, status: 'completed' })
  await add({ name: 'Other Club Past Draft', date: '2026-05-02', clubId: other, isVisible: false, status: 'completed' })
  const directedDone = await add({ name: 'Directed Past Draft', date: '2026-04-04', isVisible: false, status: 'completed' })
  await seedTournamentDirector(directed, director)
  await seedTournamentDirector(directedDone, director)
  const readers: [string, string | undefined][] = [
    ['signed out', undefined],
    ['a member', await seedMember()],
    ['a club rep', rep],
    ['a director', director],
    ['an LCA admin', creator],
    ['an observer', await seedMember({ role: 'lca_observer' })],
  ]
  return { readers, made }
}

describe('GET /api/tournaments?status=current and ?ids=', () => {
  it('holds, for every reader, exactly what today\'s whole list gives them', async () => {
    const { readers } = await world()
    for (const [who, as] of readers) {
      const whole = (await read(as)).tournaments
      const current = await read(as, '?status=current')
      expect(current.tournaments, who).toEqual(whole.filter((t) => t.status !== 'completed'))
      const done = whole.filter((t) => t.status === 'completed').reverse()
      expect(current.completed!.map((l) => l.id), who).toEqual(done.map((t) => t.id))
      // Each line says what the full row says, created_by only where the full row has it.
      for (const line of current.completed!) {
        const row = done.find((t) => t.id === line.id)!
        expect(line, who).toEqual({ id: row.id, name: row.name, date: row.date, is_visible: row.is_visible, club_id: row.club_id, ...('created_by' in row ? { created_by: row.created_by } : {}) })
      }
      // The full rows by id, a few at a time, newest first, as the whole list has them.
      const asked = done.slice(0, 4).map((t) => t.id)
      if (asked.length > 0) expect((await read(as, `?ids=${asked.join(',')}`)).tournaments, who).toEqual(done.slice(0, 4))
    }
  })

  it('leaves out an event the reader may not see, even asked for by id', async () => {
    const { readers, made } = await world()
    const member = readers[1][1]
    const all = (await read(readers[4][1])).tournaments.map((t) => t.id)
    const seen = new Set((await read(member)).tournaments.map((t) => t.id))
    const hidden = all.filter((id) => !seen.has(id))
    expect(hidden.length).toBeGreaterThan(0)
    expect((await read(member, `?ids=${hidden.join(',')}`)).tournaments).toEqual([])
    expect(made.length).toBe(15)
  })

  it('answers today\'s whole list with neither, and refuses a query it cannot answer', async () => {
    await world()
    expect(Object.keys(await read(undefined))).toEqual(['tournaments'])
    const many = Array.from({ length: TOURNAMENTS_IDS_MAX + 1 }, (_, i) => `t-${i}`).join(',')
    for (const bad of ['?status=completed', `?ids=${many}`, '?ids=', '?ids=,,']) {
      const res = await invoke(tournamentsGet, { path: `/api/tournaments${bad}` })
      expect(res.status, bad).toBe(400)
      expect(await res.json()).toEqual({ error: 'The list was asked for in a way it cannot answer.' })
    }
  })
})
