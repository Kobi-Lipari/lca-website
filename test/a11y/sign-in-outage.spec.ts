// test/a11y/sign-in-outage.spec.ts
//
// While the sign-in service cannot be reached, the server cannot tell a good token from a bad one, so it answers 503
// with Retry-After and never 401, and the page keeps the member signed in rather than dropping a session that may be
// good (functions/utils/auth.ts, src/contexts/AuthContext.tsx).
//
// The test servers check tokens with the fake sign-in service (test/a11y/fake-sign-in.ts). signInAs plants a session
// whose token asks that service for an outage, and the service drops the connection with no answer, as a service
// that cannot be reached does. The member's own calls, which the helper otherwise answers in the browser, go on to
// the server here, so the page meets the server's real answer.
//
// It runs on both builds. Reads only: every call here is refused, so nothing is written to either local database.
import { TODAYS_NAMES, ifNew, ifToday, myLcaControl, siteHeader, widthOf } from './chrome'
import { sessionInPage, signInAs } from './signedIn'
import { expect, test } from './support'
import { navPersona } from '../unit/fixtures/navPersonas'

/** The member's own calls, sent on to the server instead of answered in the browser. */
const TO_SERVER = new Set(['/api/me', '/api/board/my-seats'])

test('an unreachable sign-in service is a 503, and the page keeps the member signed in', async ({ page, external, baseURL }, testInfo) => {
  const origin = new URL(baseURL!).origin
  const visit = await signInAs(page, navPersona('everything'), baseURL!, { signInService: 'unreachable' })
  // Added after the helper's own routes, so Playwright tries it first.
  await page.route((url) => url.origin === origin && TO_SERVER.has(url.pathname), (route) => route.continue())
  const fromServer = (url: string) => new URL(url).origin === origin && TO_SERVER.has(new URL(url).pathname)

  const firstAnswer = page.waitForResponse((res) => fromServer(res.url()))
  await page.goto('/')
  const first = await firstAnswer
  expect(first.status(), `${first.request().method()} ${new URL(first.url()).pathname}`).toBe(503)

  // The server's answer, asked straight with the page's own token.
  const token = (await sessionInPage(page))!.access_token
  const res = await page.request.get('/api/me', { headers: { Authorization: `Bearer ${token}` } })
  expect(res.status()).toBe(503)
  expect(res.headers()['retry-after']).toBe('5')
  expect(res.headers()['content-type']).toMatch(/application\/json/)
  const text = await res.text()
  expect(JSON.parse(text)).toMatchObject({ retryable: true })
  expect(text).not.toMatch(/example\.org|Fixture|fx-|access_token/)

  // Time for the page to act on its 503, then a new page: had it signed the member out, the session would be gone,
  // since the helper plants it only once in a tab, and the sign-in service would have been asked to end it.
  await page.waitForTimeout(1_000)
  const againAnswer = page.waitForResponse((r) => fromServer(r.url()))
  await page.reload()
  expect((await againAnswer).status()).toBe(503)
  expect((await sessionInPage(page))?.access_token).toBe(token)
  await ifToday(testInfo, 'header', widthOf(page), 'Profile in today\'s header, still signed in', async () => {
    await expect(siteHeader(page).getByRole('link', { name: TODAYS_NAMES.profile }), visit.notRead).toBeVisible()
  })
  await ifNew(testInfo, 'header', widthOf(page), 'My LCA in the new header, still signed in', async () => {
    await expect(myLcaControl(page), visit.notRead).toBeVisible()
  })

  // Every refused call was a 503, none a 401 that would end the session; nothing asked the sign-in service anything.
  expect(visit.apiErrors.length).toBeGreaterThan(0)
  expect(visit.apiErrors.filter((call) => !call.startsWith('503 '))).toEqual([])
  expect(visit.signInCalls).toEqual([])
  expect(external).toEqual([])
})
