// test/unit/admin-holders-second-step.test.ts
//
// How the control room asks the sign-in service whether a person has the second sign-in step
// (functions/utils/admin/adminHolders.ts): one read of that person, with the site's key in the headers only, answered
// true for a verified step, false for none or an unverified one, and "not known" (null) for anything that cannot be
// read. Nothing here reaches a network: fetch is a stand-in, and the key and addresses are made up.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { secondStepReader } from '../../functions/utils/admin/adminHolders'

const KEYS = { SUPABASE_URL: 'https://sign-in.sample.test', SUPABASE_SERVICE_ROLE_KEY: 'made-up-key' }
const calls: { url: string; headers: Record<string, string>; method: string }[] = []

function answer(body: unknown, status = 200) {
  vi.stubGlobal('fetch', vi.fn(async (url: URL | string, init?: RequestInit) => {
    calls.push({ url: String(url), headers: init?.headers as Record<string, string>, method: init?.method ?? 'GET' })
    return new Response(JSON.stringify(body), { status })
  }))
}

afterEach(() => {
  vi.unstubAllGlobals()
  calls.length = 0
})

describe('the second sign-in step, as the sign-in service says', () => {
  it('reads the one person, with the key in the headers and never in the address', async () => {
    answer({ id: 'mem-1', factors: [{ status: 'verified' }] })
    expect(await secondStepReader(KEYS)('mem-1')).toBe(true)
    expect(calls).toEqual([{ url: 'https://sign-in.sample.test/auth/v1/admin/users/mem-1', method: 'GET', headers: { apikey: 'made-up-key', Authorization: 'Bearer made-up-key' } }])
  })

  it.each([
    ['no list of steps', { id: 'mem-1' }, false],
    ['an empty list', { id: 'mem-1', factors: [] }, false],
    ['a step begun and never verified', { id: 'mem-1', factors: [{ status: 'unverified' }] }, false],
    ['one verified among others', { id: 'mem-1', factors: [{ status: 'unverified' }, { status: 'verified' }] }, true],
    ['another person in the answer', { id: 'someone-else', factors: [{ status: 'verified' }] }, null],
    ['an answer with no person', {}, null],
  ])('%s', async (_what, body, expected) => {
    answer(body)
    expect(await secondStepReader(KEYS)('mem-1')).toBe(expected)
  })

  it('is not known when the service refuses or cannot be reached', async () => {
    answer({ message: 'no' }, 500)
    expect(await secondStepReader(KEYS)('mem-1')).toBeNull()
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('made-up outage') }))
    expect(await secondStepReader(KEYS)('mem-1')).toBeNull()
  })

  it('keeps an odd id inside the one address', async () => {
    answer({ id: 'a/b?c' })
    await secondStepReader(KEYS)('a/b?c')
    expect(calls[0].url).toBe('https://sign-in.sample.test/auth/v1/admin/users/a%2Fb%3Fc')
  })
})
