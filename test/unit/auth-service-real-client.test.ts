// functions/utils/auth.ts with the real sign-in library: only the network edge is stood in for (fetch), so the
// library's own error shapes are what the server reads.
//
// - the service answering 401 or 403 is a real no: 401 Unauthorized
// - the service answering 500 or 503, or the fetch failing outright, is unknown: 503 with Retry-After
//
// Every address and token here is made up; nothing leaves the test.
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Env } from '../../functions/types'
import { requireUser } from '../../functions/utils/auth'

const env = { DB: {} as D1Database, SUPABASE_URL: 'https://example.invalid', SUPABASE_SERVICE_ROLE_KEY: 'example' } as unknown as Env
const request = () => new Request('https://example.org/api/me', { headers: { Authorization: 'Bearer example.token.here' } })

afterEach(() => vi.unstubAllGlobals())

function serviceAnswers(answer: () => Response | Promise<Response>) {
  vi.stubGlobal('fetch', vi.fn(async () => answer()))
}
const body = (status: number) => new Response(JSON.stringify({ message: 'x', code: status }), { status, headers: { 'Content-Type': 'application/json' } })

describe('the real library against a stand-in service', () => {
  it.each([401, 403])('an answer of %i is a 401 Unauthorized', async (status) => {
    serviceAnswers(() => body(status))
    const res = (await requireUser(request(), env)) as Response
    expect(res.status).toBe(401)
    expect(res.headers.get('Retry-After')).toBeNull()
  })

  it.each([
    ['an answer of 500', () => body(500)],
    ['an answer of 503', () => body(503)],
    ['a failed fetch', () => Promise.reject(new TypeError('fetch failed'))],
  ] as const)('%s is a 503 with Retry-After', async (_label, answer) => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    serviceAnswers(answer)
    const res = (await requireUser(request(), env)) as Response
    expect(res.status).toBe(503)
    expect(res.headers.get('Retry-After')).toBe('5')
    expect(await res.json()).toMatchObject({ retryable: true })
  })
})
