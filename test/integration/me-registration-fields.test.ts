// test/integration/me-registration-fields.test.ts
//
// The four read-only fields GET /api/me adds to each registration row
// (decision 126, myRegistrationExtrasSchema in domain/contracts/me.ts):
// payment_amount, registration_closes_at, tournament_end_date and
// first_round_at. They are read from rows that already exist and change
// nothing: no payment, entry or event is written by the read. Cases: an
// entry with a payment row (the amount Pay now reads), a free entry (a
// payment row of $0, and an entry with none), a child's entry listed for the
// parent, an event with round times and one without, a second payment row for
// one entry never doubling the entry, and an event with an end date. Every
// name here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { onRequestGet as meGet } from '../../functions/api/me'
import { myRegistrationExtrasSchema } from '../../domain/contracts/me'
import { seedMember, seedRegistration, seedTournament } from './factories'
import { invoke, resetHarness } from './harness'

beforeEach(resetHarness)

type Row = Record<string, unknown> & { id: string; is_child_entry: number }

const read = async (as: string) => {
  const res = await invoke(meGet, { method: 'GET', as, path: '/api/me' })
  expect(res.status).toBe(200)
  return (await res.json<{ registrations: Row[] }>()).registrations
}

async function pay(registrationId: string, memberId: string, amount: number, id: string, createdAt = '2026-09-01 10:00:00') {
  await env.DB.prepare(
    `INSERT INTO payments (id, member_id, amount, type, reference_id, status, created_at) VALUES (?, ?, ?, 'tournament', ?, 'pending', ?)`,
  ).bind(id, memberId, amount, registrationId, createdAt).run()
}

async function counts() {
  const one = async (table: string) => (await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>())!.n
  return { payments: await one('payments'), registrations: await one('registrations'), tournaments: await one('tournaments') }
}

const extras = (row: Row) => ({
  tournament_is_rated: row.tournament_is_rated,
  payment_amount: row.payment_amount,
  registration_closes_at: row.registration_closes_at,
  tournament_end_date: row.tournament_end_date,
  first_round_at: row.first_round_at,
})

describe('GET /api/me: the four read-only fields on each registration row', () => {
  it('gives the amount of the entry\'s payment, when entry closes, the last day and round 1, each as stored', async () => {
    const parent = await seedMember({ fullName: 'Pat Parent' })
    const event = await seedTournament({ name: 'Made-up Open', date: '2026-10-24', registrationClosesAt: '2026-10-20' })
    await env.DB.prepare('UPDATE tournaments SET end_date = ? WHERE id = ?').bind('2026-10-25', event).run()
    await env.DB.prepare('UPDATE tournaments SET round_schedule = ? WHERE id = ?').bind(JSON.stringify([
      { round: 2, date: '2026-10-24', time: '13:00' },
      { round: 1, date: '2026-10-24', time: '10:00' },
    ]), event).run()
    const entry = await seedRegistration({ tournamentId: event, memberId: parent, paymentStatus: 'pending' })
    await pay(entry, parent, 25, 'pay-1')

    const rows = await read(parent)
    expect(rows).toHaveLength(1)
    expect(extras(rows[0])).toEqual({
      payment_amount: 25,
      registration_closes_at: '2026-10-20',
      tournament_end_date: '2026-10-25',
      tournament_is_rated: 0,
      first_round_at: '2026-10-24 10:00',
    })
    expect(myRegistrationExtrasSchema.safeParse(extras(rows[0])).success).toBe(true)
  })

  it('gives null for each field that has nothing to say, and keeps every field the row had', async () => {
    const parent = await seedMember({ fullName: 'Pat Parent' })
    const event = await seedTournament({ name: 'Made-up Quads' })
    await seedRegistration({ tournamentId: event, memberId: parent, paymentStatus: 'paid' })

    const [row] = await read(parent)
    expect(extras(row)).toEqual({ payment_amount: null, registration_closes_at: null, tournament_end_date: null, tournament_is_rated: 0, first_round_at: null })
    for (const field of ['id', 'tournament_id', 'member_id', 'section', 'payment_status', 'registered_at', 'tournament_name', 'tournament_date', 'tournament_location', 'player_name', 'is_child_entry', 'withdrawn_at', 'waitlisted_at']) {
      expect(Object.hasOwn(row, field), field).toBe(true)
    }
  })

  it('gives 0, not null, for a free entry whose payment row says $0, and null for a free entry with no payment row', async () => {
    const parent = await seedMember({ fullName: 'Pat Parent' })
    const event = await seedTournament({ name: 'Made-up Free Day', sections: [{ name: 'Open', entryFee: 0 }], entryFee: 0 })
    const withRow = await seedRegistration({ tournamentId: event, memberId: parent, paymentStatus: 'paid' })
    await pay(withRow, parent, 0, 'pay-free')
    const other = await seedMember({ fullName: 'Sam Sibling' })
    await seedRegistration({ tournamentId: event, memberId: other, paymentStatus: 'paid' })

    const [mine] = await read(parent)
    expect(mine.payment_amount).toBe(0)
    const [theirs] = await read(other)
    expect(theirs.payment_amount).toBeNull()
  })

  it('lists a child\'s entry for the parent with the same four fields, and the child\'s payment amount', async () => {
    const parent = await seedMember({ fullName: 'Pat Parent' })
    const child = await seedMember({ fullName: 'Robin Child' })
    await env.DB.prepare('UPDATE members SET guardian_id = ? WHERE id = ?').bind(parent, child).run()
    const event = await seedTournament({ name: 'Made-up Scholastic', date: '2026-11-07', registrationClosesAt: '2026-11-04' })
    await env.DB.prepare('UPDATE tournaments SET end_date = ?, round_schedule = ? WHERE id = ?')
      .bind('2026-11-08', JSON.stringify([{ round: 1, date: '2026-11-07', time: '' }]), event).run()
    const entry = await seedRegistration({ tournamentId: event, memberId: child, paymentStatus: 'pending' })
    await pay(entry, parent, 20, 'pay-child')

    const rows = await read(parent)
    expect(rows).toHaveLength(1)
    expect(rows[0].is_child_entry).toBe(1)
    expect(extras(rows[0])).toEqual({
      payment_amount: 20,
      registration_closes_at: '2026-11-04',
      tournament_end_date: '2026-11-08',
      tournament_is_rated: 0,
      first_round_at: '2026-11-07',
    })
  })

  it('takes round 1 only: null when round 1 has a blank date and round 2 has one, and null when there is no round 1 row', async () => {
    const parent = await seedMember({ fullName: 'Pat Parent' })
    const blankFirst = await seedTournament({ name: 'Made-up Blank First', date: '2026-10-24' })
    await env.DB.prepare('UPDATE tournaments SET round_schedule = ? WHERE id = ?').bind(JSON.stringify([
      { round: 1, date: '  ', time: '10:00' },
      { round: 2, date: '2026-10-24', time: '13:00' },
    ]), blankFirst).run()
    const noFirst = await seedTournament({ name: 'Made-up No First', date: '2026-10-25' })
    await env.DB.prepare('UPDATE tournaments SET round_schedule = ? WHERE id = ?').bind(JSON.stringify([{ round: 2, date: '2026-10-25', time: '13:00' }]), noFirst).run()
    const blankTime = await seedTournament({ name: 'Made-up Blank Time', date: '2026-10-26' })
    await env.DB.prepare('UPDATE tournaments SET round_schedule = ? WHERE id = ?').bind(JSON.stringify([{ round: 1, date: ' 2026-10-26 ', time: '  ' }]), blankTime).run()
    for (const event of [blankFirst, noFirst, blankTime]) await seedRegistration({ tournamentId: event, memberId: parent, paymentStatus: 'paid' })

    const byName = Object.fromEntries((await read(parent)).map((r) => [String(r.tournament_name), r.first_round_at]))
    expect(byName).toEqual({ 'Made-up Blank First': null, 'Made-up No First': null, 'Made-up Blank Time': '2026-10-26' })
  })

  it('falls back to the registration deadline when the event has no closing time of its own', async () => {
    const parent = await seedMember({ fullName: 'Pat Parent' })
    const event = await seedTournament({ name: 'Made-up Deadline' })
    await env.DB.prepare('UPDATE tournaments SET registration_deadline = ? WHERE id = ?').bind('2026-10-18', event).run()
    await seedRegistration({ tournamentId: event, memberId: parent, paymentStatus: 'paid' })
    expect((await read(parent))[0].registration_closes_at).toBe('2026-10-18')
    await env.DB.prepare('UPDATE tournaments SET registration_closes_at = ? WHERE id = ?').bind('2026-10-20', event).run()
    expect((await read(parent))[0].registration_closes_at).toBe('2026-10-20')
  })

  it('says whether the event is rated, as stored', async () => {
    const parent = await seedMember({ fullName: 'Pat Parent' })
    const rated = await seedTournament({ name: 'Made-up Rated', isRated: true })
    const unrated = await seedTournament({ name: 'Made-up Unrated', isRated: false })
    for (const event of [rated, unrated]) await seedRegistration({ tournamentId: event, memberId: parent, paymentStatus: 'paid' })
    const byName = Object.fromEntries((await read(parent)).map((r) => [String(r.tournament_name), r.tournament_is_rated]))
    expect(byName).toEqual({ 'Made-up Rated': 1, 'Made-up Unrated': 0 })
  })

  it('never doubles an entry when it has more than one payment row, and takes the latest', async () => {
    const parent = await seedMember({ fullName: 'Pat Parent' })
    const event = await seedTournament({ name: 'Made-up Open' })
    const entry = await seedRegistration({ tournamentId: event, memberId: parent, paymentStatus: 'pending' })
    await pay(entry, parent, 25, 'pay-old', '2026-09-01 10:00:00')
    await pay(entry, parent, 30, 'pay-new', '2026-09-02 10:00:00')

    const rows = await read(parent)
    expect(rows).toHaveLength(1)
    expect(rows[0].payment_amount).toBe(30)
  })

  it('ignores a membership payment that names the same id, and changes nothing', async () => {
    const parent = await seedMember({ fullName: 'Pat Parent' })
    const event = await seedTournament({ name: 'Made-up Open' })
    const entry = await seedRegistration({ tournamentId: event, memberId: parent, paymentStatus: 'pending' })
    await env.DB.prepare(`INSERT INTO payments (id, member_id, amount, type, reference_id, status) VALUES ('pay-m', ?, 99, 'membership', ?, 'pending')`).bind(parent, entry).run()
    const before = await counts()

    const [row] = await read(parent)
    expect(row.payment_amount).toBeNull()
    expect(await counts()).toEqual(before)
  })
})
