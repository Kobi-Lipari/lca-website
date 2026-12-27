// test/integration/contracts/club-rep-asked.test.ts
// When a signed-in member asked to be a club's rep, GET /api/clubs/[id]/rep-requests,
// and the club's reps a keeper's answer names beside the people who run it.
// Every club and person is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts } from '../../../domain/contracts'
import { onRequestGet as meGet } from '../../../functions/api/me'
import { onRequestGet as askedGet, onRequestPost as askPost } from '../../../functions/api/clubs/[id]/rep-requests'
import { onRequestGet as clubGet } from '../../../functions/api/admin/clubs/[id]'
import { seedClub, seedMember } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

const flags = vi.hoisted(() => ({ pagesOn: false, keepersOn: false }))
vi.mock('../../../functions/utils/clubs/pages', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../functions/utils/clubs/pages')>()
  return {
    ...real,
    get CLUB_PAGES_ON() {
      return flags.pagesOn
    },
    get CLUB_KEEPERS_ON() {
      return flags.keepersOn
    },
  }
})
vi.mock('../../../functions/utils/mail/switches', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../functions/utils/mail/switches')>()
  return {
    ...real,
    get MAIL_LISTS_ON() {
      return false
    },
    get MAIL_SENDER() {
      return 'resend' as const
    },
  }
})
beforeEach(async () => {
  resetHarness()
  await env.DB.prepare('DELETE FROM rate_limits').run()
})
afterEach(() => {
  flags.pagesOn = false
  flags.keepersOn = false
})

const asked = contracts['clubs/[id]/rep-requests'].GET
const club = contracts['admin/clubs/[id]'].GET
const KEYED = { SIGNING_SECRET: 'example-made-up-signing-key-for-the-contract-31' }

async function onlyAdmin(): Promise<string> {
  await env.DB.prepare(`UPDATE members SET role = 'member' WHERE role = 'lca_admin'`).run()
  return seedMember({ role: 'lca_admin', email: `admin-contract-${crypto.randomUUID().slice(0, 6)}@example.org`, fullName: 'Player Two' })
}

async function exampleClub(): Promise<string> {
  const id = await seedClub({ name: `Example Knights Club ${crypto.randomUUID().slice(0, 4)}` })
  await env.DB.prepare(`UPDATE clubs SET region = 'North Louisiana' WHERE id = ?`).bind(id).run()
  return id
}

const send = (clubId: string, body: unknown, as?: string) =>
  invoke(askPost, { method: 'POST', params: { id: clubId }, body, env: KEYED, as, aal: 'aal1', path: `/api/clubs/${clubId}/rep-requests` })

describe('GET /api/clubs/[id]/rep-requests keeps its contract', () => {
  const read = (clubId: string, as?: string) =>
    invoke(askedGet, { params: { id: clubId }, env: KEYED, as, aal: 'aal1', path: `/api/clubs/${clubId}/rep-requests` })

  it('says the day the member asked while their request is open, and nothing of another member\'s', async () => {
    flags.pagesOn = true
    await onlyAdmin()
    const clubId = await exampleClub()
    const member = await seedMember({ fullName: 'Player One', email: 'player.one@example.org' })
    const other = await seedMember({ fullName: 'Player Three', email: 'player.three@example.org' })
    expect(await expectContract(await read(clubId, member), asked.response)).toEqual({ askedOn: null })
    expect((await send(clubId, { connection: 'runs_it' }, member)).status).toBe(200)
    await env.DB.prepare(`UPDATE club_rep_requests SET created_at = '2026-12-24 18:00:00' WHERE club_id = ?`).bind(clubId).run()
    expect(await expectContract(await read(clubId, member), asked.response)).toEqual({ askedOn: 'Thu, Dec 24, 2026' })
    expect(await expectContract(await read(clubId, other), asked.response)).toEqual({ askedOn: null })
    expect((await read(clubId)).status).toBe(401)
    flags.pagesOn = false
    expect((await read(clubId, member)).status).toBe(403)
  })

  it('names the club\'s reps beside the people who run it, to a keeper, by name alone', async () => {
    flags.pagesOn = true
    flags.keepersOn = true
    const admin = await onlyAdmin()
    const clubId = await exampleClub()
    const before = await expectContract(await invoke(clubGet, { params: { id: clubId }, as: admin }), club.response)
    expect(before).not.toHaveProperty('reps')
    const rep = await seedMember({ role: 'club_rep', fullName: 'Player One', email: 'player.one@example.org' })
    await env.DB.prepare('UPDATE members SET club_id = ? WHERE id = ?').bind(clubId, rep).run()
    const after = await expectContract(await invoke(clubGet, { params: { id: clubId }, as: admin }), club.response)
    expect((after as { reps?: unknown }).reps).toEqual([{ member_id: rep, full_name: 'Player One' }])
  })
})

describe('GET /api/me and a member\'s own open rep requests', () => {
  const mine = async (as: string) => (await invoke(meGet, { as, path: '/api/me' })).json<{ repRequests?: Array<{ clubName: string; askedOn: string }> }>()

  it('names the club and the day while a request waits, for that member alone, and nothing once it is answered', async () => {
    flags.pagesOn = true
    const club = await exampleClub()
    const asker = await seedMember({ email: `asker-${crypto.randomUUID().slice(0, 6)}@example.org`, fullName: 'Player Three' })
    const other = await seedMember({ email: `other-${crypto.randomUUID().slice(0, 6)}@example.org`, fullName: 'Player Four' })
    expect((await mine(asker)).repRequests).toBeUndefined()
    await env.DB.prepare(`INSERT INTO club_rep_requests (club_id, member_id, connection, note, status, created_at) VALUES (?, ?, 'runs_it', '', 'open', '2026-10-20 15:00:00')`)
      .bind(club, asker)
      .run()
    expect((await mine(asker)).repRequests).toEqual([{ clubName: expect.stringMatching(/^Example Knights Club/), askedOn: expect.stringContaining('2026') }])
    expect((await mine(other)).repRequests).toBeUndefined()
    await env.DB.prepare(`UPDATE club_rep_requests SET status = 'declined' WHERE member_id = ?`).bind(asker).run()
    expect((await mine(asker)).repRequests).toBeUndefined()
  })
})
