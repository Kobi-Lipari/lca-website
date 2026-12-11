// test/a11y/my-card-qr.spec.ts
//
// The member card's signed QR (memberCardQr), at a phone's width (390) and a computer's (1280), in
// light and in dark, in both test builds. /dashboard/card: the QR on its white plate under the card,
// "Show my card" opening the full-screen view (a 240 pixel code on white, black on white in both
// schemes) with focus moved into it, Escape closing it and focus coming back to the button; the
// last good copy drawn with no connection. The console's check-in stage: "Scan a member card", a
// labelled field 44 pixels tall with its status line read aloud, taking a token and Enter and
// answering in plain words. Axe finds nothing at WCAG 2.2 AA, and nothing scrolls sideways.
//
// eventDayCard and memberCardQr ship off, so the switches file the build serves is rewritten in the
// browser to turn them on, each checked to hold it off exactly once. The cards, the tokens and the
// scan answers are made up here and routed in the browser; nothing reaches a database, a key or an
// outside service.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { signInAs, waitForMemberAnswers } from './signedIn'
import { expect, test } from './support'
import { navPersona } from '../unit/fixtures/navPersonas'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const NOW = new Date('2026-12-09T15:00:00Z')
/** Shaped like a real token and signed by nothing: the routes below answer for it. */
const TOKEN = 'v1.s.eyJwIjoibWVtYmVyLWNhcmQiLCJjIjp7Im0iOiJmeC1tLTEifSwiZSI6MTc4MTAwMDAwMH0.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'

async function switchOn(page: Page, names: string[]) {
  await page.route((url) => /\/assets\/features-[^/]+\.js$/.test(url.pathname), async (route) => {
    const response = await route.fetch()
    let text = await response.text()
    for (const name of names) {
      const found = text.match(new RegExp(`${name}:!1`, 'g')) ?? []
      if (found.length !== 1) throw new Error(`expected ${name}:!1 once in the switches file, found it ${found.length} times`)
      text = text.replace(`${name}:!1`, `${name}:!0`)
    }
    await route.fulfill({ response, body: text })
  })
}

/** The card the server answers for the signed-in persona: its own id, as the real endpoint gives, since the page ignores a card made for another member. */
const cardFor = (memberId: string) => ({
  memberId, name: 'Maya Fontenot', tier: 'Individual', status: 'active', validThrough: '2027-03-14', token: TOKEN, expiresAt: '2026-12-10T15:00:00.000Z',
})

async function openCard(page: Page, baseURL: string, down = { offline: false }) {
  await switchOn(page, ['eventDayCard', 'memberCardQr'])
  await page.clock.setFixedTime(NOW)
  const base = navPersona('active-member', NOW)
  const answers = base.answers!
  const member = { ...answers.me.member, uscf_id: '30188264', full_name: 'Maya Fontenot' }
  const person = { ...base, answers: { ...answers, synced: { member }, me: { ...answers.me, member } } } as typeof base
  const visit = await signInAs(page, person, baseURL)
  await page.route((url) => url.pathname === '/api/me/event-mode', (route) => route.fulfill({ status: 204 }))
  await page.route((url) => url.pathname === '/api/me/card', async (route) => {
    if (down.offline) return route.abort('internetdisconnected')
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(cardFor(member.id)) })
  })
  await page.goto('/dashboard/card')
  await waitForMemberAnswers(visit)
  return visit
}

const axeFaults = async (page: Page) => {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  return results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} at ${n.target.map(String).join(' ')}: ${n.html.slice(0, 160)}`))
}

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [390, 1280]) {
    test.describe(`Member card QR at ${width} pixels, ${scheme}`, () => {
      test.use({ colorScheme: scheme, reducedMotion: 'reduce' })
      test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
      })

      test('the code sits on a white plate, and Show my card opens it full screen with focus inside, Escape closing it', async ({ page, baseURL }) => {
        await openCard(page, baseURL!)
        const qr = page.locator('[data-slot="member-card-qr"]')
        await expect(qr.getByRole('img', { name: 'Check-in code for Maya Fontenot' })).toBeVisible({ timeout: 15_000 })
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
        expect(await axeFaults(page)).toEqual([])

        const show = page.getByRole('button', { name: 'Show my card' })
        expect((await show.boundingBox())!.height).toBeGreaterThanOrEqual(43.5)
        await show.click()
        const dialog = page.getByRole('dialog')
        await expect(dialog).toBeVisible()
        // Focus has moved into the screen, and the code there is 240 pixels, black on white.
        expect(await page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]')))).toBe(true)
        // The dialog's own zoom-in settles first, so the size read is the finished one.
        await page.waitForFunction(() => document.getAnimations().every((a) => a.playState === 'finished'))
        const big = dialog.getByRole('img', { name: 'Check-in code for Maya Fontenot' })
        const box = (await big.boundingBox())!
        expect(Math.round(box.width)).toBe(240)
        expect(Math.round(box.height)).toBe(240)
        const colours = await dialog.evaluate((el) => ({ bg: getComputedStyle(el).backgroundColor, fg: getComputedStyle(el).color }))
        expect(colours).toEqual({ bg: 'rgb(255, 255, 255)', fg: 'rgb(0, 0, 0)' })
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
        expect(await axeFaults(page)).toEqual([])
        expect((await dialog.getByRole('button', { name: 'Close' }).boundingBox())!.height).toBeGreaterThanOrEqual(43.5)

        await page.keyboard.press('Escape')
        await expect(dialog).toHaveCount(0)
        await expect(show).toBeFocused()
      })

      test('with no connection the last good copy is still drawn, with its time in words', async ({ page, baseURL }) => {
        const down = { offline: false }
        await openCard(page, baseURL!, down)
        const qr = page.locator('[data-slot="member-card-qr"]')
        await expect(qr.getByRole('img', { name: 'Check-in code for Maya Fontenot' })).toBeVisible({ timeout: 15_000 })
        down.offline = true
        await page.evaluate(() => window.dispatchEvent(new Event('online')))
        await expect(qr.getByText(/^No connection\. Showing the code from \d{1,2}:\d{2} [AP]M\.$/)).toBeVisible()
        await expect(qr.getByRole('img', { name: 'Check-in code for Maya Fontenot' })).toBeVisible()
      })

      test('the console\'s scan field is labelled, 44 pixels tall, and answers in plain words', async ({ page }) => {
        await switchOn(page, ['memberCardQr'])
        const asked: Array<{ url: string; body: unknown }> = []
        await page.route((url) => /\/checkin-card$/.test(url.pathname), async (route) => {
          asked.push({ url: new URL(route.request().url()).pathname, body: route.request().postDataJSON() })
          await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ name: 'Maya Fontenot', membership: 'active', alreadyHere: false }) })
        })
        await page.goto('/__fixtures/console')
        const field = page.getByLabel('Scan a member card')
        await expect(field).toBeVisible({ timeout: 15_000 })
        expect((await field.boundingBox())!.height).toBeGreaterThanOrEqual(43.5)
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
        expect(await axeFaults(page)).toEqual([])
        await field.fill(TOKEN)
        await field.press('Enter')
        await expect(page.getByRole('status').filter({ hasText: 'Checked in Maya Fontenot, membership active.' })).toBeVisible()
        expect(asked).toHaveLength(1)
        expect(asked[0].body).toEqual({ token: TOKEN })
        await expect(field).toHaveValue('')
        expect(await axeFaults(page)).toEqual([])
      })
    })
  }
}
