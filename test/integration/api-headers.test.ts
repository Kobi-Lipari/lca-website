// test/integration/api-headers.test.ts
// functions/api/_middleware.ts is the one place the protective headers are put on /api answers.
import { describe, expect, it } from 'vitest'
import { onRequest } from '../../functions/api/_middleware'

async function through(request: Request, answer: Response): Promise<Response> {
  const context = { request, next: async () => answer } as unknown as Parameters<typeof onRequest>[0]
  return onRequest(context) as Promise<Response>
}

const signedIn = () => new Request('https://example.org/api/me', { headers: { Authorization: 'Bearer x' } })
const visitor = () => new Request('https://example.org/api/home')

describe('the headers on every /api answer', () => {
  it('adds the protective headers and keeps the status and body', async () => {
    const out = await through(visitor(), new Response('{"a":1}', { status: 201 }))
    expect(out.status).toBe(201)
    expect(await out.text()).toBe('{"a":1}')
    expect(out.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(out.headers.get('X-Frame-Options')).toBe('SAMEORIGIN')
    expect(out.headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin')
    expect(out.headers.get('Strict-Transport-Security')).toBe('max-age=31536000')
  })

  it('leaves a header the handler set', async () => {
    const out = await through(signedIn(), new Response(null, { headers: { 'Cache-Control': 'public, max-age=60', 'Referrer-Policy': 'no-referrer' } }))
    expect(out.headers.get('Cache-Control')).toBe('public, max-age=60')
    expect(out.headers.get('Referrer-Policy')).toBe('no-referrer')
  })

  it('marks an answer to a signed-in request private, and says nothing about a visitor\'s', async () => {
    expect((await through(signedIn(), new Response('{}'))).headers.get('Cache-Control')).toBe('private, no-store')
    expect((await through(visitor(), new Response('{}'))).headers.get('Cache-Control')).toBeNull()
  })

  it('passes a 204 and a 304 through', async () => {
    for (const status of [204, 304]) expect((await through(visitor(), new Response(null, { status }))).status).toBe(status)
  })
})
