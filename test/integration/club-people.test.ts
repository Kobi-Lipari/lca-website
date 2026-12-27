// test/integration/club-people.test.ts
// The people who run a club (decision 19), through the officers endpoints,
// with CLUB_PAGES_ON set: GET /api/admin/clubs/[id]/officers lists them with
// no email to everyone requireClubView admits; ?find= looks members up by
// name for a keeper alone, each by id and full name; POST adds a member
// who need not be on the club's roster, the region's representative
// included, and refuses the same person twice; DELETE removes one, for the
// same keepers. CLUB_PAGES_ON is false in the tree and is set here through a
// getter on the mocked module, as functions/utils/clubs/pages.ts describes;
// the last cases hold that with it unset `find` is not read and the region's
// representative is refused as today. Then the new club page's answer, GET
// /api/clubs/[id]/page, which gives them by role and name alone, only with
// CLUB_PAGES_ON set, held to its contract. Every person and club here is made
// up.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { env } from 'cloudflare:test'
import { expectContract, invoke, resetHarness } from './harness'
import { seedAdmin, seedClub, seedMember } from './factories'
import { contracts } from '../../domain/contracts'
import { PAST_MEMBER_NAME } from '../../domain/members/pastMember'
import { onRequestGet as pageGet } from '../../functions/api/clubs/[id]/page'

import {
  FINDS_AN_HOUR_FROM_ONE_MEMBER, FIND_LIMIT, PEOPLE_WORDS, onRequestGet as officersGet, onRequestPost as officersPost,
} from '../../functions/api/admin/clubs/[id]/officers'
import { onRequestDelete as childDelete } from '../../functions/api/me/children/[id]'
import { PERSON_NOT_LISTED, onRequestDelete as officerDelete } from '../../functions/api/admin/clubs/[id]/officers/[officerId]'
import { ROSTER_KEPT_BACK } from '../../functions/utils/clubs/memberView'

const flags = vi.hoisted(() => ({ pagesOn: false }))
vi.mock('../../functions/utils/clubs/pages', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/clubs/pages')>()
  return {
    ...real,
    get CLUB_PAGES_ON() {
      return flags.pagesOn
    },
  }
})
beforeEach(() => {
  resetHarness()
  flags.pagesOn = true
})
afterEach(() => {
  flags.pagesOn = false
  vi.useRealTimers()
})

const REGION = 'Bayou Region'

/** A made-up signing secret for the rate limit the finds are counted by, which counts nothing without one. */
const LIMITER = { SIGNING_SECRET: 'example-made-up-signing-secret-for-the-finds-0001' }

/** A guardian and their child profile (guardian_id set), each made up. */
async function childProfile(clubId: string | null = null) {
  const guardian = await seedMember({ fullName: 'Example Parent One', email: 'example.parent.one@example.org' })
  const child = await seedMember({ fullName: 'Example Child One', email: 'example.child.one@example.org', clubId })
  await env.DB.prepare('UPDATE members SET guardian_id = ? WHERE id = ?').bind(guardian, child).run()
  return { guardian, child }
}

/** A regional seat covering the regions, held by the member, as the seat screens write one. */
async function regionalSeat(memberId: string, regions: string[] = [REGION]): Promise<void> {
  const id = `seat-${crypto.randomUUID().slice(0, 8)}`
  await env.DB.prepare(
    `INSERT INTO board_members (id, role, name, sort_order, slug, category, is_active)
     VALUES (?, 'Example Region Representative', '', 99, ?, 'regional_rep', 1)`,
  ).bind(id, id).run()
  for (const region of regions) {
    await env.DB.prepare('INSERT INTO seat_regions (seat_id, region) VALUES (?, ?)').bind(id, region).run()
  }
  await env.DB.prepare('INSERT INTO board_seat_assignments (seat_id, member_id) VALUES (?, ?)').bind(id, memberId).run()
}

/** A made up club in the region with its rep, the region's representative, an LCA admin and two members on no club. */
async function exampleClub() {
  const clubId = await seedClub({ name: 'Example Chess Club', city: 'Example City' })
  await env.DB.prepare('UPDATE clubs SET region = ? WHERE id = ?').bind(REGION, clubId).run()
  const rep = await seedMember({ role: 'club_rep', clubId, fullName: 'Club Rep One', email: 'club.rep.one@example.org' })
  const holder = await seedMember({ fullName: 'Region Holder One', email: 'region.holder.one@example.org' })
  await regionalSeat(holder)
  const admin = await seedAdmin()
  const one = await seedMember({ fullName: 'Player One', email: 'player.one@example.org' })
  const two = await seedMember({ fullName: 'Player Two', email: 'player.two@example.org' })
  return { clubId, rep, holder, admin, one, two }
}

/** Lists a person directly, as a keeper's POST would, with a stamp so the order is known. */
async function listed(clubId: string, memberId: string, role: string, createdAt: string): Promise<string> {
  const id = `officer-${crypto.randomUUID()}`
  await env.DB.prepare('INSERT INTO club_officers (id, club_id, member_id, role, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(id, clubId, memberId, role, createdAt).run()
  return id
}

const rows = async (clubId: string) =>
  (await env.DB.prepare('SELECT member_id, role FROM club_officers WHERE club_id = ? ORDER BY created_at, rowid').bind(clubId).all<{ member_id: string; role: string }>()).results

const findPath = (clubId: string, text: string) => `/api/admin/clubs/${clubId}/officers?find=${encodeURIComponent(text)}`

/** Holds that an answer names no email address. */
function holdsNoEmail(body: string) {
  expect(body).not.toContain('"email"')
  expect(body).not.toContain('@')
}

describe('GET: the people who run the club, with CLUB_PAGES_ON set', () => {
  it('lists them in the order they were added, by id, member id, role and full name, with no email, to everyone it admits', async () => {
    const { clubId, rep, holder, admin, one, two } = await exampleClub()
    const second = await listed(clubId, two, 'Club Coach', '2026-11-02 10:00:00')
    const first = await listed(clubId, one, 'Club President', '2026-11-01 10:00:00')
    const observer = await seedMember({ role: 'lca_observer' })
    for (const [who, aal] of [[admin, 'aal2'], [rep, 'aal2'], [holder, 'aal1'], [observer, 'aal1']] as const) {
      const res = await invoke(officersGet, { as: who, aal, params: { id: clubId } })
      expect(res.status, who).toBe(200)
      const body = await res.response.clone().text()
      expect(JSON.parse(body), who).toEqual({
        officers: [
          { id: first, member_id: one, role: 'Club President', full_name: 'Player One' },
          { id: second, member_id: two, role: 'Club Coach', full_name: 'Player Two' },
        ],
      })
      holdsNoEmail(body)
    }
  })

  it('reads no email at all', async () => {
    const { clubId, admin, one } = await exampleClub()
    await listed(clubId, one, 'Club President', '2026-11-01 10:00:00')
    const spy = vi.spyOn(env.DB, 'prepare')
    try {
      await invoke(officersGet, { as: admin, params: { id: clubId } })
      expect(spy.mock.calls.map((c) => String(c[0])).filter((sql) => /email/.test(sql))).toEqual([])
    } finally {
      spy.mockRestore()
    }
  })
})

describe('GET ?find=: members by name, for a keeper', () => {
  it('answers up to ten members whose full name holds the text, in any case, by full name, each as id and full name alone', async () => {
    const { clubId, rep, holder, admin } = await exampleClub()
    const names = Array.from({ length: 12 }, (_, i) => `Example Person ${String(i + 1).padStart(2, '0')}`)
    for (const name of [...names].reverse()) await seedMember({ fullName: name, email: `${name.replace(/ /g, '.').toLowerCase()}@example.org` })
    // A walk-in row is not a member to choose.
    await seedMember({ role: 'guest', fullName: 'Example Person Walk In' })

    for (const [who, aal] of [[admin, 'aal2'], [rep, 'aal2'], [holder, 'aal1']] as const) {
      const res = await invoke(officersGet, { as: who, aal, params: { id: clubId }, env: LIMITER, path: findPath(clubId, '  example PERSON ') })
      expect(res.status, who).toBe(200)
      expect(res.response.headers.get('Cache-Control'), who).toBe('no-store')
      const body = await res.response.clone().text()
      const { members } = JSON.parse(body) as { members: Array<Record<string, unknown>> }
      expect(members, who).toHaveLength(FIND_LIMIT)
      expect(members.map((m) => m.full_name), who).toEqual(names.slice(0, FIND_LIMIT))
      for (const member of members) expect(Object.keys(member), who).toEqual(['id', 'full_name'])
      holdsNoEmail(body)
    }

    const second = await seedMember({ fullName: 'Example Finder Two', email: 'example.finder.two@example.org' })
    const first = await seedMember({ fullName: 'Example Finder One', email: 'example.finder.one@example.org' })
    const finders = await (await invoke(officersGet, { as: admin, params: { id: clubId }, env: LIMITER, path: findPath(clubId, 'finder') })).json<{ members: unknown[] }>()
    expect(finders.members).toEqual([{ id: first, full_name: 'Example Finder One' }, { id: second, full_name: 'Example Finder Two' }])
    // Text that would be a pattern elsewhere is read as it is.
    const none = await (await invoke(officersGet, { as: admin, params: { id: clubId }, env: LIMITER, path: findPath(clubId, '%_') })).json<{ members: unknown[] }>()
    expect(none.members).toEqual([])
  })

  it('refuses fewer than two letters once the spaces are taken off, in words', async () => {
    const { clubId, admin } = await exampleClub()
    for (const text of ['', 'p', '  p  ']) {
      const res = await invoke(officersGet, { as: admin, params: { id: clubId }, env: LIMITER, path: findPath(clubId, text) })
      expect(res.status, text).toBe(400)
      expect(await res.json(), text).toEqual({ error: PEOPLE_WORDS.findTooShort })
    }
    expect(PEOPLE_WORDS.findTooShort).toBe('Type at least two letters of the person\'s name.')
  })

  it('orders the names without regard to case, and never offers a guardian\'s child profile', async () => {
    const { clubId, admin } = await exampleClub()
    const upper = await seedMember({ fullName: 'Example Zed Sorter' })
    const lower = await seedMember({ fullName: 'example abe sorter' })
    await childProfile()
    const sorted = await (await invoke(officersGet, { as: admin, params: { id: clubId }, env: LIMITER, path: findPath(clubId, 'sorter') })).json<{ members: unknown[] }>()
    expect(sorted.members).toEqual([{ id: lower, full_name: 'example abe sorter' }, { id: upper, full_name: 'Example Zed Sorter' }])
    const children = await (await invoke(officersGet, { as: admin, params: { id: clubId }, env: LIMITER, path: findPath(clubId, 'example child') })).json<{ members: unknown[] }>()
    expect(children.members).toEqual([])
  })

  it('gives a keeper who is not an LCA admin only the start of a twin\'s address', async () => {
    const { clubId, rep, holder } = await exampleClub()
    await seedMember({ fullName: 'Player Hinted', email: 'player.hinted.one@example.org' })
    await seedMember({ fullName: 'Player Hinted', email: 'player.hinted.two@example.org' })
    for (const [who, aal] of [[rep, 'aal2'], [holder, 'aal1']] as const) {
      const res = await invoke(officersGet, { as: who, aal, params: { id: clubId }, env: LIMITER, path: findPath(clubId, 'player hinted') })
      const body = await res.response.clone().text()
      expect(body, who).not.toContain('@')
      const { members } = JSON.parse(body) as { members: Array<{ email?: string }> }
      expect(members.map((m) => m.email).sort(), who).toEqual(['player.hinted.o•••', 'player.hinted.t•••'])
    }
  })

  it('gives the email only to members who share a full name exactly with another who may be chosen, across every member and not only the ten answered', async () => {
    const { clubId, admin } = await exampleClub()
    const first = await seedMember({ fullName: 'Player Same', email: 'player.same.one@example.org' })
    const second = await seedMember({ fullName: 'Player Same', email: 'player.same.two@example.org' })
    const unique = await seedMember({ fullName: 'Player Sameness', email: 'player.sameness@example.org' })
    const same = await (await invoke(officersGet, { as: admin, params: { id: clubId }, env: LIMITER, path: findPath(clubId, 'player same') })).json<{ members: unknown[] }>()
    // The twins come first, between themselves by id, then the longer name.
    const twins = [
      { id: first, full_name: 'Player Same', email: 'player.same.one@example.org' },
      { id: second, full_name: 'Player Same', email: 'player.same.two@example.org' },
    ].sort((a, b) => (a.id < b.id ? -1 : 1))
    expect(same.members).toEqual([...twins, { id: unique, full_name: 'Player Sameness' }])

    // A name whose only twin is a walk-in row or a child's profile is the member's own: no email.
    const lone = await seedMember({ fullName: 'Player Lone', email: 'player.lone@example.org' })
    await seedMember({ role: 'guest', fullName: 'Player Lone', email: 'player.lone.walkin@example.org' })
    const guardian = await seedMember({ fullName: 'Example Parent Two' })
    const child = await seedMember({ fullName: 'Player Lone', email: 'player.lone.child@example.org' })
    await env.DB.prepare('UPDATE members SET guardian_id = ? WHERE id = ?').bind(guardian, child).run()
    const alone = await (await invoke(officersGet, { as: admin, params: { id: clubId }, env: LIMITER, path: findPath(clubId, 'player lone') })).json<{ members: unknown[] }>()
    expect(alone.members).toEqual([{ id: lone, full_name: 'Player Lone' }])

    // Nine names before a pair of twins: the ten answered end with one twin, whose other falls outside, and still carries the email.
    for (let i = 1; i <= 9; i++) await seedMember({ fullName: `Example Cutter ${String(i).padStart(2, '0')}` })
    const twinA = await seedMember({ fullName: 'Example Cutter Zed', email: 'example.cutter.zed.a@example.org' })
    const twinB = await seedMember({ fullName: 'Example Cutter Zed', email: 'example.cutter.zed.b@example.org' })
    const cut = await (await invoke(officersGet, { as: admin, params: { id: clubId }, env: LIMITER, path: findPath(clubId, 'example cutter') })).json<{ members: Array<{ id: string; email?: string }> }>()
    expect(cut.members).toHaveLength(FIND_LIMIT)
    const last = cut.members.at(-1)
    const firstTwin = [twinA, twinB].sort()[0]
    expect(last).toEqual({ id: firstTwin, full_name: 'Example Cutter Zed', email: firstTwin === twinA ? 'example.cutter.zed.a@example.org' : 'example.cutter.zed.b@example.org' })
    for (const member of cut.members.slice(0, 9)) expect(member.email).toBeUndefined()

    // A keeper's own account is never counted as a twin: a keeper who takes another member's name reads no email.
    const named = await seedMember({ fullName: 'Player Other', email: 'player.other@example.org' })
    await env.DB.prepare('UPDATE members SET full_name = ? WHERE id = ?').bind('Player Other', admin).run()
    const renamed = await (await invoke(officersGet, { as: admin, params: { id: clubId }, env: LIMITER, path: findPath(clubId, 'player other') })).json<{ members: Array<{ id: string; email?: string }> }>()
    expect(renamed.members.find((m) => m.id === named)).toEqual({ id: named, full_name: 'Player Other' })
    expect(JSON.stringify(renamed.members)).not.toContain('@')
  })

  it('leaves out accounts made ahead by Add past members, which share the placeholder name, so no keeper reads their addresses (decision 103)', async () => {
    const { clubId, admin } = await exampleClub()
    await seedMember({ fullName: PAST_MEMBER_NAME, email: 'past.one@example.org' })
    await seedMember({ fullName: PAST_MEMBER_NAME, email: 'past.two@example.org' })
    const kept = await seedMember({ fullName: 'Player Pastime', email: 'player.pastime@example.org' })
    const found = await (await invoke(officersGet, { as: admin, params: { id: clubId }, env: LIMITER, path: findPath(clubId, 'past') })).json<{ members: unknown[] }>()
    expect(found.members).toEqual([{ id: kept, full_name: 'Player Pastime' }])
    expect(JSON.stringify(found.members)).not.toContain('@')
  })

  it('refuses more than 100 characters in words, and takes 100', async () => {
    const { clubId, admin } = await exampleClub()
    const long = await invoke(officersGet, { as: admin, params: { id: clubId }, env: LIMITER, path: findPath(clubId, 'a'.repeat(101)) })
    expect(long.status).toBe(400)
    expect(await long.json()).toEqual({ error: 'Type no more than 100 characters of the person\'s name.' })
    expect((await invoke(officersGet, { as: admin, params: { id: clubId }, env: LIMITER, path: findPath(clubId, ` ${'a'.repeat(100)} `) })).status).toBe(200)
  })

  it('counts each keeper\'s finds by the hour and refuses the one past the limit in words; with no key to count with it refuses in words', async () => {
    // The finds are counted by the hour on the clock (functions/utils/rateLimit.ts), so the case is held in the middle of
    // one, Thursday, December 3, at 12:30 PM Central: a run that crossed the top of an hour would start a new count partway.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-03T18:30:00Z'))
    const { clubId, admin, rep } = await exampleClub()
    for (let i = 0; i < FINDS_AN_HOUR_FROM_ONE_MEMBER; i++) {
      const res = await invoke(officersGet, { as: admin, params: { id: clubId }, env: LIMITER, path: findPath(clubId, 'player') })
      expect(res.status, String(i)).toBe(200)
    }
    const busy = await invoke(officersGet, { as: admin, params: { id: clubId }, env: LIMITER, path: findPath(clubId, 'player') })
    expect(busy.status).toBe(429)
    expect(await busy.json()).toEqual({ error: 'You have searched too many times this hour. Try again in an hour.' })
    // Another keeper has a count of their own.
    expect((await invoke(officersGet, { as: rep, params: { id: clubId }, env: LIMITER, path: findPath(clubId, 'player') })).status).toBe(200)
    const unkeyed = await invoke(officersGet, { as: rep, params: { id: clubId }, env: { SIGNING_SECRET: '' }, path: findPath(clubId, 'player') })
    expect(unkeyed.status).toBe(503)
    expect(await unkeyed.json()).toEqual({ error: 'The search cannot be made right now. Try again later.' })
  })

  it('role safety: an observer, who may read the list, a member, another club\'s rep and another region\'s representative get 403, and signed out 401', async () => {
    const { clubId } = await exampleClub()
    const otherClub = await seedClub({ name: 'Another Example Chess Club' })
    const elsewhere = await seedMember()
    await regionalSeat(elsewhere, ['North Louisiana'])
    const refused = [
      await seedMember({ role: 'lca_observer' }),
      await seedMember({ role: 'lca_officer' }),
      await seedMember(),
      await seedMember({ role: 'club_rep', clubId: otherClub }),
      elsewhere,
    ]
    for (const who of refused) {
      const res = await invoke(officersGet, { as: who, aal: 'aal1', params: { id: clubId }, env: LIMITER, path: findPath(clubId, 'player') })
      expect(res.status, who).toBe(403)
      expect(await res.json(), who).toEqual({ error: 'Forbidden' })
    }
    expect((await invoke(officersGet, { params: { id: clubId }, env: LIMITER, path: findPath(clubId, 'player') })).status).toBe(401)
  })
})

describe('POST: adding one of the people who run the club', () => {
  it('an LCA admin, the club\'s rep and the region\'s representative each add a member on no roster, answered the list with no email, and recorded', async () => {
    const { clubId, rep, holder, admin } = await exampleClub()
    const people = [
      [admin, 'aal2', 'Player Three', 'Club President'],
      [rep, 'aal2', 'Player Four', 'Club Treasurer'],
      [holder, 'aal1', 'Player Five', 'Club Coach'],
    ] as const
    for (const [who, aal, name, role] of people) {
      const member = await seedMember({ fullName: name, email: `${name.replace(/ /g, '.').toLowerCase()}@example.org` })
      const res = await invoke(officersPost, { method: 'POST', as: who, aal, params: { id: clubId }, body: { memberId: member, title: `  ${role}  ` } })
      expect(res.status, who).toBe(201)
      const body = await res.response.clone().text()
      holdsNoEmail(body)
      const { officers } = JSON.parse(body) as { officers: Array<Record<string, unknown>> }
      expect(officers.at(-1), who).toEqual({ id: expect.any(String), member_id: member, role, full_name: name })
      for (const row of officers) expect(Object.keys(row)).toEqual(['id', 'member_id', 'role', 'full_name'])
      const audit = await env.DB.prepare("SELECT actor_id, target_label, detail FROM admin_audit_log WHERE action = 'officer_add' AND target_member_id = ?")
        .bind(member).first<{ actor_id: string; target_label: string; detail: string }>()
      expect(audit, who).toMatchObject({ actor_id: who, target_label: name })
      expect(JSON.parse(audit?.detail ?? '{}'), who).toEqual({ club_id: clubId, title: role })
    }
    expect((await rows(clubId)).map((r) => r.role)).toEqual(['Club President', 'Club Treasurer', 'Club Coach'])
  })

  it('refuses the same person twice in one club, in words, and lets them run another club', async () => {
    const { clubId, admin, one } = await exampleClub()
    const otherClub = await seedClub({ name: 'Another Example Chess Club' })
    expect((await invoke(officersPost, { method: 'POST', as: admin, params: { id: clubId }, body: { memberId: one, title: 'Club President' } })).status).toBe(201)
    const twice = await invoke(officersPost, { method: 'POST', as: admin, params: { id: clubId }, body: { memberId: one, title: 'Club Coach' } })
    expect(twice.status).toBe(400)
    expect(await twice.json()).toEqual({ error: 'That person already runs this club. Remove them first to change their role.' })
    expect((await rows(clubId)).map((r) => r.role)).toEqual(['Club President'])
    expect((await invoke(officersPost, { method: 'POST', as: admin, params: { id: otherClub }, body: { memberId: one, title: 'Club Coach' } })).status).toBe(201)
  })

  it('takes a role of 60 characters and refuses 61, a missing person or role, and a member who does not exist, each in words, writing nothing', async () => {
    const { clubId, admin, one, two } = await exampleClub()
    const walkIn = await seedMember({ role: 'guest', fullName: 'Example Walk In' })
    const refusals: Array<[Record<string, unknown>, string]> = [
      [{ memberId: one, title: 'R'.repeat(61) }, 'The role must be 60 characters or fewer.'],
      [{ memberId: one, title: '   ' }, 'Choose a person and write their role.'],
      [{ title: 'Club President' }, 'Choose a person and write their role.'],
      [{}, 'Choose a person and write their role.'],
      [{ memberId: 'no-such-member', title: 'Club President' }, 'That person was not found. Search for them by name and choose them again.'],
      [{ memberId: walkIn, title: 'Club President' }, 'That person was not found. Search for them by name and choose them again.'],
    ]
    for (const [body, words] of refusals) {
      const res = await invoke(officersPost, { method: 'POST', as: admin, params: { id: clubId }, body })
      expect(res.status, words).toBe(400)
      expect(await res.json(), words).toEqual({ error: words })
    }
    expect(await rows(clubId)).toEqual([])
    const sixty = await invoke(officersPost, { method: 'POST', as: admin, params: { id: clubId }, body: { memberId: two, title: 'R'.repeat(60) } })
    expect(sixty.status).toBe(201)
  })

  it('refuses a guardian\'s child profile in words, writing nothing', async () => {
    const { clubId, admin } = await exampleClub()
    const { child } = await childProfile(clubId)
    const res = await invoke(officersPost, { method: 'POST', as: admin, params: { id: clubId }, body: { memberId: child, title: 'Club President' } })
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'That person was not found. Search for them by name and choose them again.' })
    expect(await rows(clubId)).toEqual([])
  })

  it('adds the same person once when two requests come at once, and answers the other in words', async () => {
    const { clubId, admin, rep, one } = await exampleClub()
    const both = await Promise.all([
      invoke(officersPost, { method: 'POST', as: admin, params: { id: clubId }, body: { memberId: one, title: 'Club President' } }),
      invoke(officersPost, { method: 'POST', as: rep, params: { id: clubId }, body: { memberId: one, title: 'Club Coach' } }),
    ])
    expect(both.map((r) => r.status).sort()).toEqual([201, 400])
    const refused = both.find((r) => r.status === 400)
    expect(await refused?.json()).toEqual({ error: PEOPLE_WORDS.twice })
    expect(await rows(clubId)).toHaveLength(1)
  })

  it('answers 404 in words for a club that does not exist, writing nothing', async () => {
    const { admin, one } = await exampleClub()
    const res = await invoke(officersPost, { method: 'POST', as: admin, params: { id: 'no-such-club' }, body: { memberId: one, title: 'Club President' } })
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'Club not found' })
    expect(await rows('no-such-club')).toEqual([])
  })

  it('role safety: a member, an observer, another club\'s rep and another region\'s representative get 403, and signed out 401, with nothing written', async () => {
    const { clubId, one } = await exampleClub()
    const otherClub = await seedClub({ name: 'Another Example Chess Club' })
    const elsewhere = await seedMember()
    await regionalSeat(elsewhere, ['North Louisiana'])
    const refused = [await seedMember(), await seedMember({ role: 'lca_observer' }), await seedMember({ role: 'club_rep', clubId: otherClub }), elsewhere]
    for (const who of refused) {
      const res = await invoke(officersPost, { method: 'POST', as: who, aal: 'aal1', params: { id: clubId }, body: { memberId: one, title: 'Club President' } })
      expect(res.status, who).toBe(403)
    }
    expect((await invoke(officersPost, { method: 'POST', params: { id: clubId }, body: { memberId: one, title: 'Club President' } })).status).toBe(401)
    expect(await rows(clubId)).toEqual([])
  })
})

describe('DELETE: removing one of the people who run the club', () => {
  it('an LCA admin, the club\'s rep and the region\'s representative each remove one, which is recorded', async () => {
    const { clubId, rep, holder, admin, one, two } = await exampleClub()
    const three = await seedMember({ fullName: 'Player Three' })
    const ids = [
      await listed(clubId, one, 'Club President', '2026-11-01 10:00:00'),
      await listed(clubId, two, 'Club Coach', '2026-11-02 10:00:00'),
      await listed(clubId, three, 'Club Treasurer', '2026-11-03 10:00:00'),
    ]
    for (const [i, [who, aal]] of ([[admin, 'aal2'], [rep, 'aal2'], [holder, 'aal1']] as const).entries()) {
      const res = await invoke(officerDelete, { method: 'DELETE', as: who, aal, params: { id: clubId, officerId: ids[i] } })
      expect(res.status, who).toBe(200)
      expect(await res.json(), who).toEqual({ success: true })
      const audit = await env.DB.prepare("SELECT actor_id FROM admin_audit_log WHERE action = 'officer_remove' AND actor_id = ?").bind(who).first()
      expect(audit, who).toBeTruthy()
    }
    expect(await rows(clubId)).toEqual([])
  })

  it('answers 404 in words for another club\'s entry, through a club its keeper keeps, and removes nothing', async () => {
    const { clubId, admin, one } = await exampleClub()
    const otherClub = await seedClub({ name: 'Another Example Chess Club' })
    const otherRep = await seedMember({ role: 'club_rep', clubId: otherClub })
    const entry = await listed(clubId, one, 'Club President', '2026-11-01 10:00:00')
    for (const who of [otherRep, admin]) {
      const res = await invoke(officerDelete, { method: 'DELETE', as: who, params: { id: otherClub, officerId: entry } })
      expect(res.status, who).toBe(404)
      expect(await res.json(), who).toEqual({ error: PERSON_NOT_LISTED })
    }
    expect(PERSON_NOT_LISTED).toBe('That person is not listed for this club. Reload the page.')
    expect(await rows(clubId)).toEqual([{ member_id: one, role: 'Club President' }])
  })

  it('role safety: a member, an observer, another club\'s rep and another region\'s representative get 403, and signed out 401, with nothing removed', async () => {
    const { clubId, one } = await exampleClub()
    const entry = await listed(clubId, one, 'Club President', '2026-11-01 10:00:00')
    const otherClub = await seedClub({ name: 'Another Example Chess Club' })
    const elsewhere = await seedMember()
    await regionalSeat(elsewhere, ['North Louisiana'])
    const refused = [await seedMember(), await seedMember({ role: 'lca_observer' }), await seedMember({ role: 'club_rep', clubId: otherClub }), elsewhere]
    for (const who of refused) {
      const res = await invoke(officerDelete, { method: 'DELETE', as: who, aal: 'aal1', params: { id: clubId, officerId: entry } })
      expect(res.status, who).toBe(403)
    }
    expect((await invoke(officerDelete, { method: 'DELETE', params: { id: clubId, officerId: entry } })).status).toBe(401)
    expect(await rows(clubId)).toHaveLength(1)
  })
})

describe('with CLUB_PAGES_ON unset, as today', () => {
  it('`find` is not read: the list is today\'s answer, with the emails, for an LCA admin', async () => {
    flags.pagesOn = false
    const { clubId, admin, one } = await exampleClub()
    await listed(clubId, one, 'Club President', '2026-11-01 10:00:00')
    const res = await invoke(officersGet, { as: admin, params: { id: clubId }, env: LIMITER, path: findPath(clubId, 'player') })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ officers: [{ id: expect.any(String), member_id: one, role: 'Club President', full_name: 'Player One', email: 'player.one@example.org' }] })
  })

  it('the region\'s representative adds and removes no one, in today\'s words, and a member on no roster is refused', async () => {
    flags.pagesOn = false
    const { clubId, holder, admin, one } = await exampleClub()
    const entry = await listed(clubId, one, 'Club President', '2026-11-01 10:00:00')
    const add = await invoke(officersPost, { method: 'POST', as: holder, aal: 'aal1', params: { id: clubId }, body: { memberId: one, title: 'Club Coach' } })
    expect([add.status, await add.json()]).toEqual([403, { error: ROSTER_KEPT_BACK }])
    const remove = await invoke(officerDelete, { method: 'DELETE', as: holder, aal: 'aal1', params: { id: clubId, officerId: entry } })
    expect([remove.status, await remove.json()]).toEqual([403, { error: ROSTER_KEPT_BACK }])
    const offRoster = await invoke(officersPost, { method: 'POST', as: admin, params: { id: clubId }, body: { memberId: one, title: 'Club Coach' } })
    expect([offRoster.status, await offRoster.json()]).toEqual([400, { error: 'That member is not on this club\'s roster' }])
    const missing = await invoke(officerDelete, { method: 'DELETE', as: admin, params: { id: clubId, officerId: 'no-such-entry' } })
    expect([missing.status, await missing.json()]).toEqual([404, { error: 'Officer not found' }])
  })
})

describe('the new club page\'s answer', () => {
  const contract = contracts['clubs/[id]/page'].GET

  it('gives the people who run the club by role and name, in the order they were added, only with CLUB_PAGES_ON set (decision 19)', async () => {
    const id = await seedClub({ id: 'example-people-page-club', name: 'Example People Club', city: 'Example City' })
    const two = await seedMember({ fullName: 'Player Two', email: 'player.two.page@example.org' })
    const one = await seedMember({ fullName: 'Player One', email: 'player.one.page@example.org' })
    await listed(id, two, 'Club Coach', '2026-11-02 10:00:00')
    await listed(id, one, 'Club President', '2026-11-01 10:00:00')
    // Rows added from a roster before the club pages were on, for a child's profile and a walk-in row: never on the public page.
    const { child } = await childProfile(id)
    const walkIn = await seedMember({ role: 'guest', fullName: 'Example Walk In' })
    await listed(id, child, 'Club Helper', '2026-11-03 10:00:00')
    await listed(id, walkIn, 'Club Greeter', '2026-11-04 10:00:00')
    const result = await invoke(pageGet, { params: { id } })
    const text = await result.response.clone().text()
    const body = await expectContract(result, contract.response)
    expect(body.people).toEqual([{ role: 'Club President', name: 'Player One' }, { role: 'Club Coach', name: 'Player Two' }])
    expect(text).not.toMatch(/@|officer-|member_id|Example Child One|Example Walk In|Club Helper|Club Greeter/)
    // The keepers' list still shows both rows, so a keeper can remove them.
    const keepers = await (await invoke(officersGet, { as: await seedAdmin(), params: { id } })).json<{ officers: Array<{ member_id: string }> }>()
    expect(keepers.officers.map((o) => o.member_id)).toEqual([one, two, child, walkIn])
    // The keepers' preview, with CLUB_PAGES_ON unset and CLUB_KEEPERS_ON as the tree has it, names no one and reads no one.
    flags.pagesOn = false
    const spy = vi.spyOn(env.DB, 'prepare')
    try {
      const preview = await expectContract(await invoke(pageGet, { as: await seedAdmin(), params: { id } }), contract.response)
      expect(Object.keys(preview)).not.toContain('people')
      expect(spy.mock.calls.filter((c) => /club_officers/.test(String(c[0])))).toEqual([])
    } finally {
      spy.mockRestore()
    }
  })

  it('gives an empty list for a club with no one listed', async () => {
    const id = await seedClub({ id: 'example-empty-people-club', name: 'Example Empty Club', city: 'Example City' })
    const body = await expectContract(await invoke(pageGet, { params: { id } }), contract.response)
    expect(body.people).toEqual([])
  })
})

describe('a guardian removing a child profile', () => {
  it('also removes the profile\'s rows among the people who run a club, which today\'s POST can add from the roster', async () => {
    const { clubId } = await exampleClub()
    const { guardian, child } = await childProfile(clubId)
    // Written directly, as today's POST writes it, without the audit row that POST also writes.
    await listed(clubId, child, 'Club Secretary', '2026-11-01 10:00:00')
    const res = await invoke(childDelete, { method: 'DELETE', as: guardian, params: { id: child } })
    expect(res.status).toBe(200)
    expect(await env.DB.prepare('SELECT id FROM members WHERE id = ?').bind(child).first()).toBeNull()
    expect(await rows(clubId)).toEqual([])
  })
})
