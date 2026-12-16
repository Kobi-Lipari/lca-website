// test/integration/finish-profile-first.test.ts
//
// An account made ahead by Admin's "Add past members" carries the
// placeholder name until its owner finishes their profile (decision 103).
// An event's page is public, so the handlers behind its Register and Notify
// buttons refuse such a person while MEMBER_IMPORT_ON is set, by the same
// rule as the pages' route guard: the placeholder name, role member, no
// guardian. With the switch off, or with a real name, nothing changes.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestPost as registerPost } from '../../functions/api/registrations'
import { onRequestPost as batchPost } from '../../functions/api/registrations/batch'
import { onRequestDelete as remindDelete, onRequestPost as remindPost } from '../../functions/api/tournaments/[id]/remind'
import { FINISH_PROFILE_FIRST } from '../../functions/utils/finishProfile'
import { PAST_MEMBER_NAME } from '../../domain/members/pastMember'
import { seedMember, seedTournament } from './factories'
import { invoke, resetHarness } from './harness'

const flags = vi.hoisted(() => ({ importOn: true }))
vi.mock('../../functions/utils/admin/switches', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/admin/switches')>()
  return {
    ...real,
    get MEMBER_IMPORT_ON() {
      return flags.importOn
    },
  }
})

beforeEach(() => {
  resetHarness()
  flags.importOn = true
})
afterEach(() => {
  flags.importOn = false
})

/** A member made ahead: the placeholder name, expired, role member. */
const pastMember = () => seedMember({ fullName: PAST_MEMBER_NAME, membershipStatus: 'expired' })

const entries = (tournamentId: string, as: string) => env.DB.prepare('SELECT id FROM registrations WHERE tournament_id = ? AND member_id = ?').bind(tournamentId, as).all()
const reminders = (tournamentId: string, as: string) => env.DB.prepare('SELECT id FROM tournament_reminders WHERE tournament_id = ? AND member_id = ?').bind(tournamentId, as).all()

/** The refusal every handler here answers: 403, words that point to the profile, and the mark the page reads. */
async function expectRefused(res: { status: number; json: <T>() => Promise<T> }) {
  expect(res.status).toBe(403)
  const body = await res.json<{ error: string; finishProfile: boolean }>()
  expect(body).toEqual({ error: FINISH_PROFILE_FIRST, finishProfile: true })
  expect(body.error).toMatch(/profile/)
  expect(body.error).not.toContain(PAST_MEMBER_NAME)
}

describe('an account with no name yet, with the switch on', () => {
  it('cannot enter an event alone, and no entry is written', async () => {
    const tournamentId = await seedTournament()
    const who = await pastMember()
    await expectRefused(await invoke(registerPost, { method: 'POST', as: who, body: { tournamentId, section: 'U1200' } }))
    expect((await entries(tournamentId, who)).results).toHaveLength(0)
  })

  it('cannot enter an event with others in one checkout, and no entry is written', async () => {
    const tournamentId = await seedTournament()
    const who = await pastMember()
    await expectRefused(await invoke(batchPost, { method: 'POST', as: who, body: { tournamentId, entries: [{ section: 'U1200' }] } }))
    expect((await entries(tournamentId, who)).results).toHaveLength(0)
  })

  it('cannot ask to be told when registration opens, and can still turn a notice off', async () => {
    const tournamentId = await seedTournament({ registrationStatus: 'draft' })
    const who = await pastMember()
    await expectRefused(await invoke(remindPost, { method: 'POST', as: who, params: { id: tournamentId } }))
    expect((await reminders(tournamentId, who)).results).toHaveLength(0)
    expect((await invoke(remindDelete, { method: 'DELETE', as: who, params: { id: tournamentId } })).status).toBe(200)
  })

  it('enters and asks for notices once a real name is saved', async () => {
    const tournamentId = await seedTournament()
    const who = await pastMember()
    await env.DB.prepare('UPDATE members SET full_name = ? WHERE id = ?').bind('Player One', who).run()
    expect((await invoke(registerPost, { method: 'POST', as: who, body: { tournamentId, section: 'U1200' } })).status).toBe(201)
    expect((await invoke(remindPost, { method: 'POST', as: who, params: { id: tournamentId } })).status).toBe(200)
  })
})

describe('a parent entering only a child, in one checkout', () => {
  /** A child of the parent given, with a name of its own. */
  async function childOf(parent: string) {
    const kid = await seedMember({ fullName: 'Player Kid' })
    await env.DB.prepare('UPDATE members SET guardian_id = ? WHERE id = ?').bind(parent, kid).run()
    return kid
  }

  it('is allowed for a parent who has a name', async () => {
    const tournamentId = await seedTournament()
    const parent = await seedMember({ fullName: 'Player Parent' })
    const kid = await childOf(parent)
    const res = await invoke(batchPost, { method: 'POST', as: parent, body: { tournamentId, entries: [{ memberId: kid, section: 'U1200' }] } })
    expect(res.status).toBe(201)
    expect((await entries(tournamentId, kid)).results).toHaveLength(1)
  })

  it('is refused for a parent with no name yet, who would pay under the placeholder, and no entry is written', async () => {
    const tournamentId = await seedTournament()
    const parent = await pastMember()
    const kid = await childOf(parent)
    await expectRefused(await invoke(batchPost, { method: 'POST', as: parent, body: { tournamentId, entries: [{ memberId: kid, section: 'U1200' }] } }))
    expect((await entries(tournamentId, kid)).results).toHaveLength(0)
  })
})

describe('the rule is the route guard\'s, and narrow', () => {
  it('leaves a person with a real name alone', async () => {
    const tournamentId = await seedTournament()
    const who = await seedMember({ fullName: 'Player Two' })
    expect((await invoke(registerPost, { method: 'POST', as: who, body: { tournamentId, section: 'U1200' } })).status).toBe(201)
    expect((await invoke(remindPost, { method: 'POST', as: who, params: { id: tournamentId } })).status).toBe(200)
  })

  it('leaves another role alone, as the guard does', async () => {
    const tournamentId = await seedTournament()
    const who = await seedMember({ fullName: PAST_MEMBER_NAME, role: 'tournament_director' })
    expect((await invoke(registerPost, { method: 'POST', as: who, body: { tournamentId, section: 'U1200' } })).status).toBe(201)
  })

  it('does nothing with the switch off', async () => {
    flags.importOn = false
    const tournamentId = await seedTournament()
    const who = await pastMember()
    expect((await invoke(registerPost, { method: 'POST', as: who, body: { tournamentId, section: 'U1200' } })).status).toBe(201)
    expect((await invoke(remindPost, { method: 'POST', as: who, params: { id: tournamentId } })).status).toBe(200)
    const other = await seedTournament()
    expect((await invoke(batchPost, { method: 'POST', as: who, body: { tournamentId: other, entries: [{ section: 'U1200' }] } })).status).toBe(201)
  })
})
