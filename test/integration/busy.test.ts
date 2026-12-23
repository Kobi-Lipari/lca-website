// test/integration/busy.test.ts
// The hourly cap on the doors that cost something: it refuses past the count, and never for want of the limiter.
import { beforeEach, describe, expect, it } from 'vitest'
import { env } from 'cloudflare:test'
import { tooBusy } from '../../functions/utils/busy'
import { resetHarness } from './harness'
import type { Env } from '../../functions/types'

beforeEach(() => resetHarness())

const request = () => new Request('https://example.org/api/x', { headers: { 'CF-Connecting-IP': '192.0.2.1' } })

describe('the cap', () => {
  it('lets the hour\'s count through and refuses the next with 429', async () => {
    const withKey = { ...env, SIGNING_SECRET: 'x'.repeat(40) } as unknown as Env
    expect(await tooBusy(withKey, request(), 'x', 2)).toBeNull()
    expect(await tooBusy(withKey, request(), 'x', 2)).toBeNull()
    expect((await tooBusy(withKey, request(), 'x', 2))?.status).toBe(429)
  })

  it('does not close the door when the limiter has no key', async () => {
    expect(await tooBusy({ ...env, SIGNING_SECRET: '' } as unknown as Env, request(), 'x', 0)).toBeNull()
  })
})
