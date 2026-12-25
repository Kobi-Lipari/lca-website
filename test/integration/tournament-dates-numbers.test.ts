// test/integration/tournament-dates-numbers.test.ts
//
// The create and the edit refuse an event that would end before it starts,
// and a round count the forms do not offer, each with the words the forms
// say under the field (domain/events/basics.ts). Nothing is written by a
// refused request. A save that sends neither a date nor a round count is not
// checked, so an older event can still have its other fields saved.
import { describe, expect, it } from 'vitest'
import { env } from 'cloudflare:test'
import { END_BEFORE_START_MESSAGE, ROUNDS_MESSAGE } from '../../domain/events/basics'
import { invoke } from './harness'
import { seedAdmin, seedTournament } from './factories'
import { onRequestPost as createTournament } from '../../functions/api/admin/tournaments'
import { onRequestPatch as patchTournament } from '../../functions/api/admin/tournaments/[id]'

const BASE = { name: 'Sample Open', location: 'Kenner, LA', date: '2027-03-20', entryFee: 0 }

const row = (id: string) => env.DB.prepare('SELECT name, date, end_date, rounds FROM tournaments WHERE id = ?').bind(id)
  .first<{ name: string; date: string; end_date: string | null; rounds: number }>()
const count = async () => (await env.DB.prepare('SELECT COUNT(*) AS n FROM tournaments').first<{ n: number }>())!.n

describe('creating an event: dates and rounds', () => {
  it('refuses an end date before the start date, and writes nothing', async () => {
    const admin = await seedAdmin()
    const before = await count()
    const res = await invoke(createTournament, { method: 'POST', body: { ...BASE, endDate: '2027-03-19' }, as: admin })
    expect(res.status).toBe(400)
    expect((await res.json<{ error: string }>()).error).toBe(END_BEFORE_START_MESSAGE)
    expect(await count()).toBe(before)
  })

  it('takes an end date on the start date, a later one, and none', async () => {
    const admin = await seedAdmin()
    for (const endDate of ['2027-03-20', '2027-03-21', null]) {
      const res = await invoke(createTournament, { method: 'POST', body: { ...BASE, endDate }, as: admin })
      expect(res.status).toBe(201)
    }
  })

  it('refuses 0 rounds, a count below 0 and one above 20, and takes 1 and 20', async () => {
    const admin = await seedAdmin()
    for (const rounds of [0, -1, 21]) {
      const res = await invoke(createTournament, { method: 'POST', body: { ...BASE, rounds }, as: admin })
      expect(res.status).toBe(400)
      expect((await res.json<{ error: string }>()).error).toBe(ROUNDS_MESSAGE)
    }
    for (const rounds of [1, 20]) {
      const res = await invoke(createTournament, { method: 'POST', body: { ...BASE, rounds }, as: admin })
      expect(res.status).toBe(201)
    }
  })
})

describe('editing an event: dates and rounds', () => {
  it('refuses an end date before the stored start date, and a start date after the stored end date, and keeps the row', async () => {
    const admin = await seedAdmin()
    const id = await seedTournament({ date: '2027-03-20' })
    let res = await invoke(patchTournament, { method: 'PATCH', params: { id }, body: { endDate: '2027-03-19' }, as: admin })
    expect(res.status).toBe(400)
    expect((await res.json<{ error: string }>()).error).toBe(END_BEFORE_START_MESSAGE)
    expect((await row(id))!.end_date).toBeNull()

    res = await invoke(patchTournament, { method: 'PATCH', params: { id }, body: { endDate: '2027-03-21' }, as: admin })
    expect(res.status).toBe(200)
    res = await invoke(patchTournament, { method: 'PATCH', params: { id }, body: { date: '2027-03-22' }, as: admin })
    expect(res.status).toBe(400)
    expect((await row(id))!.date).toBe('2027-03-20')
  })

  it('takes both dates moved together, and an end date cleared', async () => {
    const admin = await seedAdmin()
    const id = await seedTournament({ date: '2027-03-20' })
    let res = await invoke(patchTournament, { method: 'PATCH', params: { id }, body: { date: '2027-04-10', endDate: '2027-04-11' }, as: admin })
    expect(res.status).toBe(200)
    res = await invoke(patchTournament, { method: 'PATCH', params: { id }, body: { date: '2027-05-01', endDate: null }, as: admin })
    expect(res.status).toBe(200)
    expect(await row(id)).toMatchObject({ date: '2027-05-01', end_date: null })
  })

  it('still saves another field of an older event whose stored end date is before its start date', async () => {
    const admin = await seedAdmin()
    const id = await seedTournament({ date: '2027-03-20' })
    await env.DB.prepare('UPDATE tournaments SET end_date = ? WHERE id = ?').bind('2027-03-01', id).run()
    const res = await invoke(patchTournament, { method: 'PATCH', params: { id }, body: { name: 'Renamed Open' }, as: admin })
    expect(res.status).toBe(200)
    expect((await row(id))!.name).toBe('Renamed Open')
  })

  it('refuses a round count of 0 or above 20 and keeps the stored count, and takes one from 1 to 20', async () => {
    const admin = await seedAdmin()
    const id = await seedTournament({ rounds: 4 })
    for (const rounds of [0, -2, 21]) {
      const res = await invoke(patchTournament, { method: 'PATCH', params: { id }, body: { rounds }, as: admin })
      expect(res.status).toBe(400)
      expect((await res.json<{ error: string }>()).error).toBe(ROUNDS_MESSAGE)
    }
    expect((await row(id))!.rounds).toBe(4)
    const res = await invoke(patchTournament, { method: 'PATCH', params: { id }, body: { rounds: 6 }, as: admin })
    expect(res.status).toBe(200)
    expect((await row(id))!.rounds).toBe(6)
  })
})
