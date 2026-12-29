// test/integration/first-sign-in-checks.test.ts — what a first sign-in keeps from the sign-up's record. Every person
// here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { resetHarness } from './harness'
import { MAX_NAME_LENGTH, upsertMemberFromAuth } from '../../functions/utils/admin/members'

beforeEach(resetHarness)

const signIn = (id: string, user_metadata: Record<string, unknown>) =>
  upsertMemberFromAuth(env.DB, { id, email: `${id}@test.lca`, user_metadata })

describe('a first sign-in', () => {
  it('keeps a US Chess ID only when it is 8 digits', async () => {
    expect((await signIn('first-a', { uscf_id: '1234' })).uscf_id).toBeNull()
    expect((await signIn('first-b', { uscf_id: 'not a number' })).uscf_id).toBeNull()
    expect((await signIn('first-c', { uscf_id: ' 87654321 ' })).uscf_id).toBe('87654321')
  })

  it('holds the name to the profile\'s rules', async () => {
    const long = 'A'.repeat(MAX_NAME_LENGTH + 1)
    expect((await signIn('first-d', { full_name: long })).full_name).toBe('first-d')
    expect((await signIn('first-e', { first_name: long, last_name: 'Sample', full_name: 'Ava Sample' })).full_name).toBe('Ava Sample')
    expect((await signIn('first-f', { full_name: 'Ava\u0007 Sample' })).full_name).toBe('first-f')
  })
})
