// test/integration/family-view.test.ts
//
// A parent switches to a child's page (decision 104): the one new read,
// GET /api/me/children/:id. With FAMILY_VIEW_ON unset it answers 404 before
// it reads anything, signed in or not. With it set, a parent reads their own
// child's details and entries, and nothing else: another parent's child, an
// unknown id, an adult member's id, the caller's own id, a child caller and a
// guest all get the same 404. Every answer carries no-store, no email address
// and no entry of the parent's or of another child's. An entry made for the
// child through the family path shows on the child's read and not as the
// parent's own entry, and Withdraw and Pay now on it still check the
// guardian. The switch is read through a getter on the mocked module, set
// before every case. The clock is pinned before the events, since the family
// path prices an entry by today's date. Every name here is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestGet as meGet } from '../../functions/api/me'
import { onRequestPost as childrenPost } from '../../functions/api/me/children'
import { onRequestGet as childGet } from '../../functions/api/me/children/[id]'
import { onRequestPost as batchPost } from '../../functions/api/registrations/batch'
import { onRequestPatch as registrationPatch } from '../../functions/api/registrations/[id]'
import { onRequestPost as payPost } from '../../functions/api/registrations/[id]/pay'
import { seedMember, seedRegistration, seedTournament } from './factories'
import { fetchCount, invoke, resetHarness } from './harness'

const flags = vi.hoisted(() => ({ on: true }))
vi.mock('../../functions/utils/familyView', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/familyView')>()
  return {
    ...real,
    get FAMILY_VIEW_ON() {
      return flags.on
    },
  }
})

type Child = { id: string; full_name: string }
type Entry = { id: string; tournament_id: string; section: string; payment_status: string; withdrawn_at: string | null }
type ChildPage = { child: { id: string; full_name: string }; registrations: Entry[] }

const LONG = 60_000

async function addChild(parent: string, fullName: string, uscfId?: string): Promise<Child> {
  const res = await invoke(childrenPost, { method: 'POST', as: parent, body: { fullName, uscfId } })
  expect(res.status).toBe(201)
  const { children } = await res.json<{ children: Child[] }>()
  return children.find((c) => c.full_name === fullName)!
}

const read = (as: string | undefined, id: string) =>
  invoke(childGet, { method: 'GET', as, params: { id }, path: `/api/me/children/${id}` })

/** A database that fails on any statement, to show a call read nothing. */
const throwingDb = {
  prepare() {
    throw new Error('read the database')
  },
  batch() {
    throw new Error('read the database')
  },
  exec() {
    throw new Error('read the database')
  },
} as unknown as D1Database

beforeEach(() => {
  resetHarness()
  flags.on = true
  // Tuesday, September 1, 2026, 10:00 AM Central: before every event below.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-09-01T15:00:00Z'))
})
afterEach(() => {
  vi.useRealTimers()
})

describe('GET /api/me/children/:id with the switch off', () => {
  it('answers 404 before any read, signed in or not', async () => {
    flags.on = false
    const parent = await seedMember({ fullName: 'Player One' })
    const kid = await addChild(parent, 'Child One')
    const calledBefore = fetchCount
    for (const as of [parent, undefined]) {
      const res = await invoke(childGet, { method: 'GET', as, params: { id: kid.id }, path: `/api/me/children/${kid.id}`, env: { DB: throwingDb } })
      expect(res.status, String(as)).toBe(404)
      expect(await res.json()).toEqual({ error: 'Not found' })
      expect(res.response.headers.get('Cache-Control')).toBe('no-store')
    }
    expect(fetchCount).toBe(calledBefore)
  }, LONG)
})

describe('GET /api/me/children/:id with the switch on', () => {
  it('gives a parent their child\'s details and entries only', async () => {
    const parent = await seedMember({ fullName: 'Player One', email: 'player-one@example.org' })
    const one = await addChild(parent, 'Child One', '12340001')
    const two = await addChild(parent, 'Child Two')
    const otherParent = await seedMember({ fullName: 'Player Two' })
    const otherKid = await addChild(otherParent, 'Child Three')
    const winter = await seedTournament({ name: 'Sample Winter Open', date: '2026-12-12', sections: [{ name: 'Open', entryFee: 0 }] })
    const spring = await seedTournament({ name: 'Sample Spring Open', date: '2026-03-14', status: 'completed' })

    const oneWinter = await seedRegistration({ tournamentId: winter, memberId: one.id, section: 'Open', paymentStatus: 'paid' })
    const oneSpring = await seedRegistration({ tournamentId: spring, memberId: one.id, section: 'Open', paymentStatus: 'pending' })
    await seedRegistration({ tournamentId: winter, memberId: parent })
    await seedRegistration({ tournamentId: winter, memberId: two.id })
    await seedRegistration({ tournamentId: winter, memberId: otherKid.id })

    const res = await read(parent, one.id)
    expect(res.status).toBe(200)
    const page = await res.json<ChildPage & { child: Record<string, unknown>; registrations: Array<Record<string, unknown>> }>()
    expect(page.child).toEqual({
      id: one.id,
      full_name: 'Child One',
      uscf_id: '12340001',
      uscf_rating: null,
      uscf_expiration: null,
      membership_status: 'none',
      membership_expiry: null,
      membership_type: null,
      // The name in two parts, as the one line added was split.
      first_name: 'Child',
      last_name: 'One',
    })
    expect(page.registrations.map((r) => r.id).sort()).toEqual([oneWinter, oneSpring].sort())
    const winterEntry = page.registrations.find((r) => r.id === oneWinter)!
    expect(winterEntry).toMatchObject({
      tournament_id: winter,
      section: 'Open',
      payment_status: 'paid',
      withdrawn_at: null,
      waitlisted_at: null,
      tournament_name: 'Sample Winter Open',
      tournament_date: '2026-12-12',
      tournament_end_date: null,
      tournament_location: 'Kenner, LA',
      tournament_status: 'upcoming',
    })
    expect(Object.keys(winterEntry).sort()).toEqual([
      'id', 'payment_status', 'registered_at', 'section', 'tournament_date', 'tournament_end_date', 'tournament_id', 'tournament_location',
      'tournament_name', 'tournament_status', 'waitlisted_at', 'withdrawn_at',
    ])
  }, LONG)

  it('gives each event\'s last day when it has one, and null when it has none', async () => {
    const parent = await seedMember({ fullName: 'Player One' })
    const kid = await addChild(parent, 'Child One')
    const weekend = await seedTournament({ name: 'Sample Weekend Open', date: '2026-12-12' })
    const oneDay = await seedTournament({ name: 'Sample Winter Open', date: '2026-12-19' })
    await env.DB.prepare('UPDATE tournaments SET end_date = ? WHERE id = ?').bind('2026-12-13', weekend).run()
    const weekendEntry = await seedRegistration({ tournamentId: weekend, memberId: kid.id })
    const oneDayEntry = await seedRegistration({ tournamentId: oneDay, memberId: kid.id })

    const page = await (await read(parent, kid.id)).json<{ registrations: Array<Record<string, unknown>> }>()
    expect(page.registrations.find((r) => r.id === weekendEntry)).toMatchObject({ tournament_date: '2026-12-12', tournament_end_date: '2026-12-13' })
    expect(page.registrations.find((r) => r.id === oneDayEntry)).toMatchObject({ tournament_date: '2026-12-19', tournament_end_date: null })
  }, LONG)

  it('answers the same 404 to another parent, an unknown id, an adult member\'s id, the caller\'s own id, a child caller and a guest', async () => {
    const parent = await seedMember({ fullName: 'Player One' })
    const kid = await addChild(parent, 'Child One')
    const sibling = await addChild(parent, 'Child Two')
    const otherParent = await seedMember({ fullName: 'Player Two' })
    const adult = await seedMember({ fullName: 'Player Three' })
    const guest = await seedMember({ fullName: 'Player Four', role: 'guest' })

    const asks: Array<[string, string, string]> = [
      ['another parent', otherParent, kid.id],
      ['an unknown id', parent, 'child-00000000-0000-4000-8000-000000000000'],
      ['an adult member\'s id', parent, adult],
      ['the caller\'s own id', parent, parent],
      ['a child asking for itself', kid.id, kid.id],
      ['a child asking for a sibling', kid.id, sibling.id],
      ['a guest', guest, kid.id],
    ]
    for (const [who, as, id] of asks) {
      const res = await read(as, id)
      expect(res.status, who).toBe(404)
      expect(await res.json(), who).toEqual({ error: 'Not found' })
      expect(res.response.headers.get('Cache-Control'), who).toBe('no-store')
    }
  }, LONG)

  it('carries no-store, no email address, and no entry of the parent\'s or another child\'s', async () => {
    const parent = await seedMember({ fullName: 'Player One', email: 'player-one@example.org' })
    const kid = await addChild(parent, 'Child One')
    const sibling = await addChild(parent, 'Child Two')
    const event = await seedTournament({ name: 'Sample Winter Open', date: '2026-12-12' })
    const own = await seedRegistration({ tournamentId: event, memberId: parent })
    const theirs = await seedRegistration({ tournamentId: event, memberId: sibling.id })
    const mine = await seedRegistration({ tournamentId: event, memberId: kid.id })

    const res = await read(parent, kid.id)
    expect(res.status).toBe(200)
    expect(res.response.headers.get('Cache-Control')).toBe('no-store')
    const text = await res.response.clone().text()
    expect(text).not.toContain('@')
    expect(text).not.toContain(own)
    expect(text).not.toContain(theirs)
    expect(text).toContain(mine)
    expect(text).not.toContain('guardian_id')
    expect(text).not.toContain('email')

    const signedOut = await read(undefined, kid.id)
    expect(signedOut.status).toBe(401)
    expect(signedOut.response.headers.get('Cache-Control')).toBe('no-store')
  }, LONG)

  it('shows an entry made through the family path on the child\'s read, not as the parent\'s own, and Withdraw and Pay now still check the guardian', async () => {
    const parent = await seedMember({ fullName: 'Player One' })
    const outsider = await seedMember({ fullName: 'Player Two' })
    const kid = await addChild(parent, 'Child One')
    const free = await seedTournament({ name: 'Sample Winter Open', date: '2026-12-12', sections: [{ name: 'Scholastic', entryFee: 0 }] })
    const paid = await seedTournament({ name: 'Sample Spring Open', date: '2027-03-13', sections: [{ name: 'Open', entryFee: 20 }] })

    for (const [tournamentId, section] of [[free, 'Scholastic'], [paid, 'Open']] as const) {
      const made = await invoke(batchPost, { method: 'POST', as: parent, body: { tournamentId, entries: [{ memberId: kid.id, section }] } })
      expect(made.status, tournamentId).toBe(201)
    }

    const page = await (await read(parent, kid.id)).json<ChildPage>()
    expect(page.registrations.map((r) => r.tournament_id).sort()).toEqual([free, paid].sort())
    const freeEntry = page.registrations.find((r) => r.tournament_id === free)!
    const paidEntry = page.registrations.find((r) => r.tournament_id === paid)!
    expect(freeEntry.payment_status).toBe('paid')
    expect(paidEntry.payment_status).toBe('pending')

    // On the parent's own answer, both are marked as a child's entry.
    const me = await (await invoke(meGet, { as: parent })).json<{ registrations: Array<{ id: string; member_id: string; is_child_entry: number }> }>()
    for (const entry of [freeEntry, paidEntry]) {
      const listed = me.registrations.find((r) => r.id === entry.id)!
      expect(listed.member_id).toBe(kid.id)
      expect(listed.is_child_entry).toBe(1)
    }

    // An outsider can neither pay for nor withdraw the child's entries.
    const outsiderPays = await invoke(payPost, { method: 'POST', as: outsider, params: { id: paidEntry.id } })
    expect([403, 404]).toContain(outsiderPays.status)
    const outsiderWithdraws = await invoke(registrationPatch, { method: 'PATCH', as: outsider, params: { id: freeEntry.id }, body: { withdrawn: true } })
    expect([403, 404]).toContain(outsiderWithdraws.status)
    expect((await read(parent, kid.id)).status).toBe(200)

    // The parent can, with the child's entry id, through the existing endpoints.
    const pays = await invoke(payPost, { method: 'POST', as: parent, params: { id: paidEntry.id } })
    expect(pays.status).toBe(200)
    expect((await pays.json<{ paymentUrl: string }>()).paymentUrl).toBeTruthy()
    const withdraws = await invoke(registrationPatch, { method: 'PATCH', as: parent, params: { id: freeEntry.id }, body: { withdrawn: true } })
    expect(withdraws.status).toBe(200)

    const after = await (await read(parent, kid.id)).json<ChildPage>()
    expect(after.registrations.find((r) => r.id === freeEntry.id)!.withdrawn_at).toBeTruthy()
    const row = await env.DB.prepare('SELECT withdrawn_at FROM registrations WHERE id = ?').bind(freeEntry.id).first<{ withdrawn_at: string | null }>()
    expect(row?.withdrawn_at).toBeTruthy()
  }, LONG)
})
