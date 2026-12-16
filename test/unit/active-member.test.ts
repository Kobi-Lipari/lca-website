// test/unit/active-member.test.ts
//
// requireActiveMember (functions/utils/auth.ts, WS15): requireAuthedMember,
// then a membership active on today's Louisiana date read from the caller's
// own profile. Active with no end, active and ending today, active and
// ending later pass; expired, pending, none, and active but ended yesterday
// get 403 with code 'membership_required' in plain words; a profile covered
// by a Family membership passes, as syncFamilyCoverage writes the family
// membership onto the child's own row; signed out gets 401. The sign-in
// service and the member read are stood in for; every person is made up.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Env, MemberRow } from '../../functions/types'

const state = vi.hoisted(() => ({ member: null as MemberRow | null, signedIn: true }))

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: {
      getUser: async () => (state.signedIn
        ? { data: { user: { id: state.member?.id ?? 'nobody' } }, error: null }
        : { data: { user: null }, error: { message: 'invalid token' } }),
    },
  }),
}))

vi.mock('../../functions/utils/admin/members', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/admin/members')>()
  return { ...real, getMemberById: async () => state.member }
})

const { requireActiveMember } = await import('../../functions/utils/auth')

const env = { DB: {} as D1Database, SUPABASE_URL: 'https://example.invalid', SUPABASE_SERVICE_ROLE_KEY: 'example' } as unknown as Env
const request = () => new Request('https://example.org/api/scan/jobs', { method: 'POST', headers: { Authorization: 'Bearer example.token.here' } })

function profile(fields: Partial<MemberRow>): MemberRow {
  return {
    id: 'player-one',
    email: 'player.one@example.org',
    full_name: 'Player One',
    uscf_id: null,
    membership_status: 'active',
    membership_expiry: null,
    role: 'member',
    club_id: null,
    created_at: '2026-01-01 00:00:00',
    ...fields,
  }
}

const TODAY = '2026-12-10'

beforeEach(() => {
  state.signedIn = true
  state.member = null
})

describe('requireActiveMember', () => {
  it.each([
    ['active with no end on record', { membership_status: 'active', membership_expiry: null }],
    ['active and ending today', { membership_status: 'active', membership_expiry: TODAY }],
    ['active and ending next year', { membership_status: 'active', membership_expiry: '2027-12-31' }],
    ['covered by a Family membership, on a child profile with its own login', {
      membership_status: 'active', membership_expiry: '2027-08-31', membership_type: 'family', guardian_id: 'parent-one',
    }],
  ])('admits a profile %s', async (_label, fields) => {
    state.member = profile(fields as Partial<MemberRow>)
    const answer = await requireActiveMember(request(), env, TODAY)
    expect(answer).not.toBeInstanceOf(Response)
    expect((answer as { member: MemberRow }).member.id).toBe('player-one')
  })

  it.each([
    ['expired', { membership_status: 'expired', membership_expiry: '2026-06-30' }],
    ['pending', { membership_status: 'pending', membership_expiry: null }],
    ['none', { membership_status: 'none', membership_expiry: null }],
    ['marked active but ended yesterday', { membership_status: 'active', membership_expiry: '2026-12-09' }],
  ])('refuses a profile whose membership is %s, with 403 and membership_required in plain words', async (_label, fields) => {
    state.member = profile(fields as Partial<MemberRow>)
    const answer = await requireActiveMember(request(), env, TODAY)
    expect(answer).toBeInstanceOf(Response)
    const response = answer as Response
    expect(response.status).toBe(403)
    expect(await response.json()).toEqual({
      error: 'The scanner is for LCA members. Join LCA, or renew your membership, to scan a scoresheet.',
      code: 'membership_required',
    })
  })

  it('reads the profile of the login alone: a parent\'s family membership does not pass for a parent whose own row has none', async () => {
    state.member = profile({ membership_status: 'none', membership_type: null } as Partial<MemberRow>)
    expect(((await requireActiveMember(request(), env, TODAY)) as Response).status).toBe(403)
  })

  it('answers 401 signed out', async () => {
    state.signedIn = false
    const answer = await requireActiveMember(new Request('https://example.org/api/scan/jobs', { method: 'POST' }), env, TODAY)
    expect((answer as Response).status).toBe(401)
  })

  it('reads today as the Louisiana date when no day is given', async () => {
    vi.useFakeTimers()
    try {
      // 11:30 PM on Wed, Dec 9 in Louisiana is already Dec 10 in UTC.
      vi.setSystemTime(new Date('2026-12-10T05:30:00Z'))
      state.member = profile({ membership_status: 'active', membership_expiry: '2026-12-09' })
      expect(await requireActiveMember(request(), env)).not.toBeInstanceOf(Response)
      vi.setSystemTime(new Date('2026-12-10T06:30:00Z'))
      expect(((await requireActiveMember(request(), env)) as Response).status).toBe(403)
    } finally {
      vi.useRealTimers()
    }
  })
})
