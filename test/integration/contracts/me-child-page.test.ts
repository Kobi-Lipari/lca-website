// test/integration/contracts/me-child-page.test.ts
//
// GET /api/me/children/:id (decision 104) to its contract,
// childPageResponseSchema in domain/contracts/me.ts, on the database every
// integration test runs on: a parent's own child, with the child's entries,
// a waitlisted and a withdrawn entry among them; and the one 404 and the 401
// in the shared error body. Every answer carries no-store. FAMILY_VIEW_ON is
// read through a getter on the mocked module, set before every case. Every
// name here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts, errorBodySchema } from '../../../domain/contracts'
import { onRequestPost as childrenPost } from '../../../functions/api/me/children'
import { onRequestGet as childGet, onRequestOptions as childOptions } from '../../../functions/api/me/children/[id]'
import { seedMember, seedRegistration, seedTournament } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

const flags = vi.hoisted(() => ({ on: true }))
vi.mock('../../../functions/utils/familyView', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../functions/utils/familyView')>()
  return {
    ...real,
    get FAMILY_VIEW_ON() {
      return flags.on
    },
  }
})

const answer = contracts['me/children/[id]'].GET
const ask = (as: string | undefined, id: string) =>
  invoke(childGet, { method: 'GET', as, params: { id }, path: `/api/me/children/${id}` })

async function addChild(parent: string, fullName: string): Promise<string> {
  const res = await invoke(childrenPost, { method: 'POST', as: parent, body: { fullName } })
  expect(res.status).toBe(201)
  const { children } = await res.json<{ children: Array<{ id: string; full_name: string }> }>()
  return children.find((c) => c.full_name === fullName)!.id
}

beforeEach(() => {
  resetHarness()
  flags.on = true
})

describe('GET /api/me/children/:id, to its contract', () => {
  it('answers a parent with their child and the child\'s entries, waitlisted and withdrawn ones too', { timeout: 60_000 }, async () => {
    const parent = await seedMember({ fullName: 'Player One' })
    const kid = await addChild(parent, 'Child One')
    const winter = await seedTournament({ name: 'Sample Winter Open', date: '2026-12-12' })
    const spring = await seedTournament({ name: 'Sample Spring Open', date: '2027-03-13' })
    const waiting = await seedRegistration({ tournamentId: winter, memberId: kid, paymentStatus: 'pending' })
    const gone = await seedRegistration({ tournamentId: spring, memberId: kid })
    await env.DB.prepare(`UPDATE registrations SET waitlisted_at = datetime('now') WHERE id = ?`).bind(waiting).run()
    await env.DB.prepare('UPDATE registrations SET withdrawn_at = ? WHERE id = ?').bind('2026-11-30T18:00:00.000Z', gone).run()
    await env.DB.prepare('UPDATE tournaments SET end_date = ? WHERE id = ?').bind('2027-03-14', spring).run()

    const res = await ask(parent, kid)
    expect(res.status).toBe(200)
    const body = await expectContract(res, answer.response)
    expect(body.child.id).toBe(kid)
    expect(body.registrations.map((r) => r.id).sort()).toEqual([waiting, gone].sort())
    expect(body.registrations.map((r) => r.tournament_end_date).sort()).toEqual(['2027-03-14', null].sort())
    expect(res.response.headers.get('Cache-Control')).toBe('no-store')
    expect(res.response.headers.get('Content-Type')).toBe('application/json')
  })

  it('answers a child with no entries with an empty list', { timeout: 60_000 }, async () => {
    const parent = await seedMember({ fullName: 'Player One' })
    const kid = await addChild(parent, 'Child One')
    const body = await expectContract(await ask(parent, kid), answer.response)
    expect(body.registrations).toEqual([])
  })

  it('answers 404 and 401 in the shared error body, each with no-store', { timeout: 60_000 }, async () => {
    const parent = await seedMember({ fullName: 'Player One' })
    const stranger = await seedMember({ fullName: 'Player Two' })
    const kid = await addChild(parent, 'Child One')

    const notYours = await ask(stranger, kid)
    expect(notYours.status).toBe(404)
    expect(await expectContract(notYours, errorBodySchema)).toEqual({ error: 'Not found' })
    expect(notYours.response.headers.get('Cache-Control')).toBe('no-store')

    flags.on = false
    const off = await ask(parent, kid)
    expect(off.status).toBe(404)
    expect(await expectContract(off, errorBodySchema)).toEqual({ error: 'Not found' })

    flags.on = true
    const signedOut = await ask(undefined, kid)
    expect(signedOut.status).toBe(401)
    expect(await expectContract(signedOut, errorBodySchema)).toEqual({ error: 'Unauthorized' })
    expect(signedOut.response.headers.get('Cache-Control')).toBe('no-store')

    const options = await childOptions({ request: new Request(`https://lca-website.pages.dev/api/me/children/${kid}`, { method: 'OPTIONS' }) } as never)
    expect(options.status).toBe(204)
  })
})
