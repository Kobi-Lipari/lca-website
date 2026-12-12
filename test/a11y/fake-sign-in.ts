// test/a11y/fake-sign-in.ts
//
// The sign-in service the accessibility test servers check tokens with: a small local stand-in that signs nobody in.
// The servers' SUPABASE_URL (.dev.vars.a11y) points here; the browser builds still point at a closed port
// (FAKE_SUPABASE_URL in test/a11y/global-setup.ts), so the page itself never reaches any sign-in service.
//
// What it answers:
//
// - GET /auth/v1/user, with any token or none: 401, as the real service answers a token it did not sign. It never
//   answers a user, so no token sent to it, forged or planted, passes the server's check. The server then refuses
//   with 401 or 403, as the role safety tests of test/a11y/seeded-data.spec.ts expect.
// - the same call with a token whose claims carry SIGN_IN_OUTAGE_CLAIM set to "unreachable": the connection is
//   dropped with no answer, as when the service cannot be reached, so a test can show what the server and the page
//   do while the service is down (test/a11y/sign-in-outage.spec.ts). Only a test's own planted session carries it.
// - anything else: the connection is dropped with no answer, as the closed port did before.
//
// It listens on 127.0.0.1 only. playwright.config.ts and playwright.event.config.ts start it as their global setup,
// and stop it when the run ends.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'

/** Where it listens. No other test server uses this port. */
export const FAKE_SIGN_IN_PORT = 8890

/** The address the test servers' SUPABASE_URL holds (.dev.vars.a11y). */
export const FAKE_SIGN_IN_URL = `http://127.0.0.1:${FAKE_SIGN_IN_PORT}`

/** The claim a planted session carries when its test wants the sign-in service out of reach. */
export const SIGN_IN_OUTAGE_CLAIM = 'lca_test_sign_in'

/** What the real service answers a token it did not sign, in its own words and shape. */
export const REFUSAL = { code: 401, error_code: 'bad_jwt', msg: 'invalid JWT: unable to parse or verify signature, token is unverifiable' }

/** The claims in a token's middle part, or null when it has none that can be read. */
function claimsOf(token: string): Record<string, unknown> | null {
  const parts = token.split('.')
  if (parts.length !== 3) return null
  try {
    const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as unknown
    return claims && typeof claims === 'object' && !Array.isArray(claims) ? (claims as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/** Whether a request asks for the service to be out of reach. */
export function asksForOutage(authorization: string | undefined): boolean {
  if (!authorization?.startsWith('Bearer ')) return false
  return claimsOf(authorization.slice(7))?.[SIGN_IN_OUTAGE_CLAIM] === 'unreachable'
}

function answer(request: IncomingMessage, response: ServerResponse): void {
  const path = new URL(request.url ?? '/', FAKE_SIGN_IN_URL).pathname
  if (request.method !== 'GET' || path !== '/auth/v1/user' || asksForOutage(request.headers.authorization)) {
    // No answer at all, as from a service that cannot be reached.
    request.socket.destroy()
    return
  }
  const body = JSON.stringify(REFUSAL)
  response.writeHead(401, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) })
  response.end(body)
}

/** Starts the service on 127.0.0.1 at `port` (0 picks a free one) and returns it once it is listening. */
export function startFakeSignIn(port = FAKE_SIGN_IN_PORT): Promise<Server> {
  const server = createServer(answer)
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', () => {
      server.off('error', reject)
      resolve(server)
    })
  })
}

/** Playwright's global setup: starts the service, and returns the step that stops it when the run ends. */
export default async function globalSetup(): Promise<() => Promise<void>> {
  const server = await startFakeSignIn()
  return () => new Promise<void>((resolve) => {
    server.closeAllConnections()
    server.close(() => resolve())
  })
}
