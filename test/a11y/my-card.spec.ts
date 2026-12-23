// test/a11y/my-card.spec.ts
//
// /dashboard/card with eventDayCard on (WS13), at a phone's width (390) and a
// computer's (1280), in light and in dark, in both test builds: the digital
// membership card (name, status word, end date, and the US Chess number under
// the label "US Chess ID") and today's events for a player and for a parent.
// Axe finds nothing at WCAG 2.2 AA, there is one h1, the card is the same
// brand navy with white type in both schemes, every link is 44 pixels tall,
// nothing scrolls sideways, and nothing moves when the events answer late:
// the card and the heading under it hold their places from the first frame.
// Offline, the last answer stays with its time in words.
//
// eventDayCard ships off, so the switches file the build serves is rewritten
// in the browser to turn it on, checked to hold it off exactly once. The
// people are those of test/unit/fixtures/navPersonas.ts (made up); the
// events are made up here; nothing reaches a database.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { signInAs, waitForMemberAnswers } from './signedIn'
import { expect, test } from './support'
import { navPersona } from '../unit/fixtures/navPersonas'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const NOW = new Date('2026-12-09T15:00:00Z')

async function switchOn(page: Page) {
  await page.route((url) => /\/assets\/features-[^/]+\.js$/.test(url.pathname), async (route) => {
    const response = await route.fetch()
    const text = await response.text()
    const found = text.match(/eventDayCard:!1/g) ?? []
    if (found.length !== 1) throw new Error(`expected eventDayCard:!1 once in the switches file, found it ${found.length} times`)
    await route.fulfill({ response, body: text.replace('eventDayCard:!1', 'eventDayCard:!0') })
  })
}

const player = (over: Record<string, unknown> = {}) => ({ memberId: 'fx-m-1', firstName: 'Maya', section: 'Open', paid: true, ...over })
const eventItem = (viewer: 'player' | 'guardian', players: unknown[]) => ({
  tournamentId: 'fx-t-1', name: 'Baton Rouge Classic', href: '/tournaments/fx-t-1', viewer, phase: 'roundInProgress', round: 2, roundsTotal: 4,
  updatedAt: '2026-12-09T09:30:00-06:00', startDate: '2026-12-09', endDate: null, venue: 'Perkins Rowe', status: 'active', resultsComplete: false,
  players, playersSee: 'Round 2 in progress', key: 'fx-t-1:roundInProgress:2',
})

/** Answered by the page's route while `down.offline` is false, and refused as a lost connection while it is true (a routed answer would still arrive with the browser offline). */
async function open(page: Page, baseURL: string, who: 'active-member' | 'parent', gate?: Promise<void>, down = { offline: false }, path = '/dashboard/card') {
  await switchOn(page)
  await page.clock.setFixedTime(NOW)
  const base = navPersona(who, NOW)
  const answers = base.answers!
  const member = { ...answers.me.member, uscf_id: '30188264', full_name: 'Maya Fontenot' }
  const person = { ...base, answers: { ...answers, synced: { member }, me: { ...answers.me, member } } } as typeof base
  const visit = await signInAs(page, person, baseURL)
  // Later routes win: the events, made up, optionally held back until the test lets them go.
  const items = who === 'parent'
    ? [eventItem('guardian', [player(), player({ memberId: 'fx-m-2', firstName: 'Theo', section: 'U800', board: 7, color: 'white', opponent: 'Lena Broussard', opponentRating: 812 })])]
    : [eventItem('player', [player({ board: 12, color: 'black', opponent: 'Remy Guidry', opponentRating: 1450 })])]
  await page.route((url) => url.pathname === '/api/me/event-mode', async (route) => {
    if (gate) await gate
    if (down.offline) return route.abort('internetdisconnected')
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items, pollSeconds: 20 }) })
  })
  await page.goto(path)
  await waitForMemberAnswers(visit)
  return visit
}

const axeFaults = async (page: Page) => {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  return results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} at ${n.target.map(String).join(' ')}: ${n.html.slice(0, 160)}`))
}

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [390, 1280]) {
    test.describe(`My card at ${width} pixels, ${scheme}`, () => {
      test.use({ colorScheme: scheme, reducedMotion: 'reduce' })
      test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
      })

      for (const who of ['active-member', 'parent'] as const) {
        test(`${who}: clean under axe, one h1, the card and the day's lines, 44 pixel links, no sideways scroll`, async ({ page, baseURL }) => {
          const visit = await open(page, baseURL!, who)
          const card = page.locator('[data-slot="member-card"]')
          await expect(card).toBeVisible({ timeout: 15_000 })
          await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
          await expect(page.getByRole('region', { name: 'Membership card' })).toHaveCount(1)
          await expect(card).toContainText('Maya Fontenot')
          await expect(card.getByText('US Chess ID', { exact: true })).toBeVisible()
          await expect(card).toContainText('30188264')
          await expect(card).toContainText('Valid through')
          await expect(page.getByRole('heading', { level: 3, name: 'Baton Rouge Classic' })).toBeVisible()
          await expect(page.getByText(/^Updated \d{1,2}:\d{2} [AP]M$/)).toBeVisible()
          if (who === 'parent') {
            await expect(page.getByText('Maya · Open')).toBeVisible()
            await expect(page.getByText('Theo · U800')).toBeVisible()
            await expect(page.getByText(/Board 7, White · vs Lena Broussard \(812\)/)).toBeVisible()
          } else {
            await expect(page.getByText(/Board 12, Black · vs Remy Guidry \(1450\)/)).toBeVisible()
          }
          // The plate is the brand navy with white type, in light and dark alike.
          const colours = await card.evaluate((el) => ({ bg: getComputedStyle(el).backgroundColor, fg: getComputedStyle(el).color }))
          expect(colours).toEqual({ bg: 'rgb(26, 39, 68)', fg: 'rgb(255, 255, 255)' })
          const small = await page.locator('[data-slot="member-card"] a, #my-day-heading ~ * a').evaluateAll((els) =>
            els.filter((el) => (el as HTMLElement).offsetParent !== null && el.getBoundingClientRect().height < 43.5).map((el) => `${el.textContent?.trim()} ${el.getBoundingClientRect().height}`))
          expect(small).toEqual([])
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
          expect(await axeFaults(page)).toEqual([])
          expect(visit.signInCalls).toEqual([])
        })
      }

      test('My LCA opens the card: the first control under the title, 44 pixels tall or more, from the keyboard, clean under axe', async ({ page, baseURL }) => {
        await open(page, baseURL!, 'active-member', undefined, undefined, '/dashboard')
        const button = page.locator('main').getByRole('link', { name: 'Show my card' })
        await expect(button).toBeVisible({ timeout: 15_000 })
        const box = (await button.boundingBox())!
        expect(box.height).toBeGreaterThanOrEqual(width === 390 ? 47.5 : 43.5)
        if (width === 390) expect(box.width).toBeGreaterThan(300)
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
        expect(await axeFaults(page)).toEqual([])
        await button.focus()
        await page.keyboard.press('Enter')
        await expect(page).toHaveURL(/\/dashboard\/card$/)
        await expect(page.locator('[data-slot="member-card"]')).toBeVisible()
      })

      test('nothing moves when the events answer late', async ({ page, baseURL }) => {
        let release: () => void = () => {}
        const gate = new Promise<void>((resolve) => { release = resolve })
        await open(page, baseURL!, 'active-member', gate)
        const card = page.locator('[data-slot="member-card"]')
        await expect(card).toBeVisible({ timeout: 15_000 })
        await expect(page.getByText('Checking today’s events…')).toBeVisible()
        const before = { card: await card.boundingBox(), cardHeading: await page.locator('#my-card-heading').boundingBox(), dayHeading: await page.locator('#my-day-heading').boundingBox() }
        release()
        await expect(page.getByRole('heading', { level: 3, name: 'Baton Rouge Classic' })).toBeVisible()
        const after = { card: await card.boundingBox(), cardHeading: await page.locator('#my-card-heading').boundingBox(), dayHeading: await page.locator('#my-day-heading').boundingBox() }
        expect(after).toEqual(before)
      })
    })
  }
}

test.describe('My card, offline', () => {
  test('keeps the last answer and says when it is from, in words', async ({ page, baseURL }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const down = { offline: false }
    await open(page, baseURL!, 'active-member', undefined, down)
    await expect(page.getByRole('heading', { level: 3, name: 'Baton Rouge Classic' })).toBeVisible({ timeout: 15_000 })
    down.offline = true
    await page.evaluate(() => window.dispatchEvent(new Event('online')))
    await expect(page.getByText(/^No connection\. Showing what we had at \d{1,2}:\d{2} [AP]M\.$/)).toBeVisible()
    await expect(page.getByRole('heading', { level: 3, name: 'Baton Rouge Classic' })).toBeVisible()
    await expect(page.locator('[data-slot="member-card"]')).toContainText('30188264')
  })
})
