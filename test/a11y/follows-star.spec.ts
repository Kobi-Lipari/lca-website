// test/a11y/follows-star.spec.ts
//
// The follow star (WS07, followerAlerts) in the browser, on the a11y-follows build, where followerAlerts is on and
// the event page and the club page draw it beside their title. Every other build skips these tests.
//
// - It is a toggle button named "Follow <name>" whose aria-pressed follows the follower's own list; pressing it with
//   the mouse, and Enter and Space from the keyboard, follows and leaves, and the word "Following" shows beside the
//   star when it is on.
// - Its target is 44 by 44 pixels or more, in the light and the dark look and at 390 and 1280 pixels, off and on.
// - axe with the WCAG A and AA tags finds nothing in the star and its words, in the light and the dark look, on the
//   white band of the event page and the navy band of the club page, followed or not.
// - A visitor who is signed out sees no star; and it asks only for the follower's own list.
//
// The follows endpoint is answered in the browser from a list the test holds (the sign-in is planted, so the server
// cannot check a token; test/a11y/signedIn.ts says why), so nothing is written to the local database. The server's
// own side is held by test/integration/me-follows.test.ts.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { navPersona } from '../unit/fixtures/navPersonas'
import { signInAs, waitForMemberAnswers } from './signedIn'
import { expect, test } from './support'

const BUILD = 'a11y-follows'
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const PLACES = [
  { path: '/tournaments/fx-t-open', title: 'Fixture Fall Open', kind: 'event', key: 'fx-t-open', band: 'white' },
  { path: '/clubs/fx-club-capital', title: 'Fixture Capital Chess Club', kind: 'club', key: 'fx-club-capital', band: 'navy' },
] as const

interface Held { kind: string; key: string; createdAt: string }

/** Answers /api/me/follows from a list held here, as the contract says, and records the verbs it saw. */
async function answerFollows(page: Page, held: Held[], seen: string[]): Promise<void> {
  await page.route('**/api/me/follows', async (route) => {
    const request = route.request()
    seen.push(request.method())
    const body = request.postData() ? JSON.parse(request.postData() as string) as { kind: string; key: string } : null
    if (request.method() === 'POST' && body && !held.some((f) => f.kind === body.kind && f.key === body.key)) {
      held.push({ kind: body.kind, key: body.key, createdAt: '2026-12-10 12:00:00' })
    }
    if (request.method() === 'DELETE' && body) {
      const at = held.findIndex((f) => f.kind === body.kind && f.key === body.key)
      if (at >= 0) held.splice(at, 1)
    }
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Cache-Control': 'private, no-store' }, body: JSON.stringify({ follows: held }) })
  })
}

async function openSignedIn(page: Page, baseURL: string, path: string, held: Held[], seen: string[]) {
  const visit = await signInAs(page, navPersona('active-member'), baseURL)
  await answerFollows(page, held, seen)
  await page.goto(path)
  await waitForMemberAnswers(visit)
}

for (const place of PLACES) {
  for (const scheme of ['light', 'dark'] as const) {
    for (const width of [1280, 390] as const) {
      test(`${place.kind} star on ${place.path}: a 44px toggle with no axe finding, ${scheme}, ${width}px, off then on`, async ({ page, baseURL }, testInfo) => {
        test.skip(testInfo.project.name !== BUILD, 'the follow star is read on the a11y-follows build only')
        await page.emulateMedia({ colorScheme: scheme })
        await page.setViewportSize({ width, height: 900 })
        const held: Held[] = []
        const seen: string[] = []
        await openSignedIn(page, baseURL!, place.path, held, seen)
        await expect(page.getByRole('heading', { level: 1, name: place.title })).toBeVisible()
        const star = page.getByRole('button', { name: `Follow ${place.title}` })
        await expect(star).toBeVisible()
        await expect(star).toHaveAttribute('aria-pressed', 'false')
        expect(seen, 'the star asks for the follower\'s own list, once').toEqual(['GET'])

        const box = (await star.boundingBox())!
        expect(box.width, 'target width').toBeGreaterThanOrEqual(44)
        expect(box.height, 'target height').toBeGreaterThanOrEqual(44)

        const scan = async (label: string) => {
          const results = await new AxeBuilder({ page }).include('[data-follow-star]').withTags(AXE_TAGS).analyze()
          const found = results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} (${v.impact}) ${n.target.map(String).join(' ')}`))
          expect(found, `${label}: axe findings in the star`).toEqual([])
        }
        await scan('off')

        await star.click()
        await expect(star).toHaveAttribute('aria-pressed', 'true')
        await expect(star).toContainText('Following')
        expect(held).toMatchObject([{ kind: place.kind, key: place.key }])
        const after = (await star.boundingBox())!
        expect(after.width, 'target width, on').toBeGreaterThanOrEqual(44)
        expect(after.height, 'target height, on').toBeGreaterThanOrEqual(44)
        await scan('on')
      })
    }
  }

  test(`${place.kind} star on ${place.path}: Enter and Space follow and leave, and the focus ring shows`, async ({ page, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== BUILD, 'the follow star is read on the a11y-follows build only')
    const held: Held[] = []
    await openSignedIn(page, baseURL!, place.path, held, [])
    const star = page.getByRole('button', { name: `Follow ${place.title}` })
    await star.focus()
    const ring = await star.evaluate((el) => getComputedStyle(el).boxShadow + getComputedStyle(el).outlineStyle)
    expect(ring.replace(/none|rgba\(0, 0, 0, 0\)|0px/g, '').trim(), 'a focus ring is drawn').not.toBe('')
    await page.keyboard.press('Enter')
    await expect(star).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.press('Space')
    await expect(star).toHaveAttribute('aria-pressed', 'false')
    expect(held).toEqual([])
  })

  test(`${place.kind} star on ${place.path}: a list the follower already holds shows pressed, and a refusal is said in words`, async ({ page, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== BUILD, 'the follow star is read on the a11y-follows build only')
    const held: Held[] = [{ kind: place.kind, key: place.key, createdAt: '2026-12-09 09:00:00' }]
    await openSignedIn(page, baseURL!, place.path, held, [])
    const star = page.getByRole('button', { name: `Follow ${place.title}` })
    await expect(star).toHaveAttribute('aria-pressed', 'true')
    await page.route('**/api/me/follows', (route) =>
      route.request().method() === 'DELETE'
        ? route.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ error: 'You are changing follows too fast. Try again later.' }) })
        : route.fallback())
    await star.click()
    await expect(page.getByRole('status').filter({ hasText: 'too fast' })).toBeVisible()
    await expect(star).toHaveAttribute('aria-pressed', 'true')
  })

  test(`${place.kind} star on ${place.path}: nothing is drawn for a visitor who is signed out`, async ({ page, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== BUILD, 'the follow star is read on the a11y-follows build only')
    const visit = await signInAs(page, navPersona('signed-out'), baseURL!)
    let asked = 0
    await page.route('**/api/me/follows', (route) => { asked += 1; return route.fulfill({ status: 401, body: '{"error":"no"}' }) })
    await page.goto(place.path)
    await expect(page.getByRole('heading', { level: 1, name: place.title })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Follow / })).toHaveCount(0)
    expect(asked).toBe(0)
    expect(visit.signInCalls).toEqual([])
  })
}
