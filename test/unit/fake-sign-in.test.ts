// test/a11y/fake-sign-in.ts: the sign-in service the accessibility test servers check tokens with.
//
// - it refuses every token with the real service's 401, a forged service-role token and a planted session's included,
//   and never answers a user
// - a token whose claims ask for an outage, and any other request, get no answer at all
// - it listens on 127.0.0.1 only, and the servers' SUPABASE_URL is its address
//
// The service runs on a free local port here; nothing calls out.
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { FAKE_SIGN_IN_PORT, FAKE_SIGN_IN_URL, REFUSAL, SIGN_IN_OUTAGE_CLAIM, asksForOutage, startFakeSignIn } from '../a11y/fake-sign-in'
import { plantedSession } from '../a11y/signedIn'
import { navPersona } from './fixtures/navPersonas'

const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
const FORGED = `${part({ alg: 'HS256' })}.${part({ role: 'service_role', sub: 'fx-m-p1', app_metadata: { role: 'lca_admin' } })}.sig`

let server: Server
let base: string
beforeAll(async () => {
  server = await startFakeSignIn(0)
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(async () => {
  server.closeAllConnections()
  await new Promise<void>((resolve) => server.close(() => resolve()))
})

const askUser = (authorization?: string) => fetch(`${base}/auth/v1/user`, { headers: authorization ? { Authorization: authorization, apikey: 'fake' } : { apikey: 'fake' } })

describe('the fake sign-in service', () => {
  it('listens on 127.0.0.1 at the address the servers are given', () => {
    expect((server.address() as AddressInfo).address).toBe('127.0.0.1')
    expect(FAKE_SIGN_IN_URL).toBe(`http://127.0.0.1:${FAKE_SIGN_IN_PORT}`)
  })

  it.each([
    ['no token', undefined],
    ['a forged service-role token', `Bearer ${FORGED}`],
    ['a token of three made-up parts', 'Bearer not.a.token'],
    ['the servers\' own service key', 'Bearer fake-service-role-key-for-a11y-tests'],
    ['a planted session\'s token', `Bearer ${plantedSession(navPersona('everything')).access_token}`],
  ])('refuses %s with a 401 and no user', async (_label, authorization) => {
    const res = await askUser(authorization)
    expect(res.status).toBe(401)
    expect(res.headers.get('content-type')).toBe('application/json')
    const body = await res.json() as Record<string, unknown>
    expect(body).toEqual(REFUSAL)
    expect(JSON.stringify(body)).not.toMatch(/example\.org|fx-|"id"|"email"/)
  })

  it('gives no answer at all for a token that asks for an outage', async () => {
    const token = plantedSession(navPersona('everything'), Date.now(), { signInService: 'unreachable' }).access_token
    expect(asksForOutage(`Bearer ${token}`)).toBe(true)
    await expect(askUser(`Bearer ${token}`)).rejects.toThrow()
  })

  it('an ordinary planted session does not ask for an outage, and only the exact value does', () => {
    expect(asksForOutage(`Bearer ${plantedSession(navPersona('everything')).access_token}`)).toBe(false)
    expect(asksForOutage(`Bearer ${part({})}.${part({ [SIGN_IN_OUTAGE_CLAIM]: 'down' })}.x`)).toBe(false)
    expect(asksForOutage(`Basic ${part({})}.${part({ [SIGN_IN_OUTAGE_CLAIM]: 'unreachable' })}.x`)).toBe(false)
    expect(asksForOutage(undefined)).toBe(false)
  })

  it.each([
    ['POST', '/auth/v1/token?grant_type=password'],
    ['POST', '/auth/v1/admin/users'],
    ['GET', '/auth/v1/admin/users'],
    ['POST', '/auth/v1/logout'],
    ['GET', '/rest/v1/members'],
  ])('gives no answer at all to %s %s', async (method, path) => {
    await expect(fetch(`${base}${path}`, { method, headers: { Authorization: `Bearer ${FORGED}` } })).rejects.toThrow()
  })
})
