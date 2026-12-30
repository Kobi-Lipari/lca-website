// test/integration/member-name-lookup.test.ts
// The auditor, a club's rep and the tournament_director role are not sent the member list. They look one person up by
// name: three letters or more, a few people, no address, no child, within an hourly limit. Every name is made up.
import { beforeAll, describe, expect, it } from 'vitest'
import { env } from 'cloudflare:test'
import { contracts } from '../../domain/contracts'
import { MEMBERS_FIND_CAP } from '../../domain/contracts/members'
import { PAST_MEMBER_NAME } from '../../domain/members/pastMember'
import { FIND_WORDS, onRequestGet as membersGet } from '../../functions/api/admin/members'
import { seedAdmin, seedClub, seedMember } from './factories'
import { expectContract, invoke } from './harness'

const ROLES = ['lca_auditor', 'club_rep', 'tournament_director'] as const
const as: Record<string, string> = {}

beforeAll(async () => {
  const clubId = await seedClub()
  for (const role of ROLES) as[role] = await seedMember({ role, ...(role === 'club_rep' ? { clubId } : {}) })
  as.member = await seedMember()
  as.observer = await seedMember({ role: 'lca_observer' })
  as.admin = await seedAdmin()
  const parent = await seedMember({ fullName: 'Lookup Parent', email: 'lookup-parent@example.org' })
  const child = await seedMember({ fullName: 'Lookup Child', email: 'lookup-child@example.org' })
  await env.DB.prepare('UPDATE members SET guardian_id = ? WHERE id = ?').bind(parent, child).run()
  await seedMember({ role: 'guest', fullName: 'Lookup Walkin' })
  await seedMember({ fullName: PAST_MEMBER_NAME })
  for (let i = 0; i < 12; i++) await seedMember({ fullName: `Crowd Player ${String(i).padStart(2, '0')}` })
})

const read = (who: string, query: string) => invoke(membersGet, { as: as[who], path: `/api/admin/members${query}` })
const find = (who: string, words: string) => read(who, `?find=${encodeURIComponent(words)}`)

describe('the name lookup', () => {
  it('is what these three roles have in place of the list, the pages and the lookup by email', async () => {
    for (const role of ROLES) {
      for (const query of ['', '?filter=all', '?q=lookup', '?emails=lookup-parent@example.org']) {
        expect((await read(role, query)).status, `${role} ${query}`).toBe(403)
      }
      expect((await find(role, 'lookup')).status, role).toBe(200)
    }
  })

  it('answers names, US Chess ID and membership, with no address, child, walk-in or unnamed account', async () => {
    for (const role of ROLES) {
      const answer = await expectContract(await find(role, 'LOOKUP'), contracts['admin/members'].GET.response) as { members: Array<Record<string, unknown>>; more: boolean }
      expect(answer.members.map((m) => m.full_name), role).toEqual(['Lookup Parent'])
      expect(Object.keys(answer.members[0]).sort()).toEqual(['full_name', 'id', 'membership_expiry', 'membership_status', 'uscf_id'])
      expect(JSON.stringify(answer)).not.toContain('@')
    }
  })

  it('takes no address, and fewer than three letters or more than a hundred characters are refused', async () => {
    expect(((await (await find('club_rep', 'example.org')).json()) as { members: unknown[] }).members).toEqual([])
    for (const [words, error] of [['', FIND_WORDS.tooShort], ['  Lo  ', FIND_WORDS.tooShort], ['x'.repeat(101), FIND_WORDS.tooLong]]) {
      const res = await find('club_rep', words)
      expect(res.status).toBe(400)
      expect(await res.json()).toEqual({ error })
    }
  })

  it('answers a few, and says when more match', async () => {
    const answer = (await (await find('lca_auditor', 'crowd player')).json()) as { members: unknown[]; more: boolean }
    expect(answer.members).toHaveLength(MEMBERS_FIND_CAP)
    expect(answer.more).toBe(true)
  })

  it('is open to whoever may read the list, and to no one else', async () => {
    expect((await find('observer', 'lookup')).status).toBe(200)
    expect((await find('admin', 'lookup')).status).toBe(200)
    expect((await find('member', 'lookup')).status).toBe(403)
  })
})
