// test/a11y/dashboard-tabs.spec.ts
//
// My LCA in tabs (dashboardTabs, shipped on), at most four since decision
// 112, on a computer's width and a phone's, in both test builds: axe finds
// nothing at WCAG 2.2 AA on the page; the row is a tab list named "My LCA"
// whose tabs each control their panel; one tab is in the Tab order, the
// arrow keys, Home and End move along the row and open the tab with a focus
// ring showing; every tab is at least 44 pixels each way; the open tab is in
// the address; the roles tab holds a part for each role, each under its own
// heading, and an old role tab's address (?tab=admin) lands on its part; and
// at 390 pixels the open tab is in view while the page never scrolls
// sideways. An old anchor (#profile) opens its tab.
//
// The person is the made-up "everything" account of
// test/unit/fixtures/navPersonas.ts (an LCA admin with a seat and children),
// whose row is the longest, and a plain member; their answers are given in
// the browser, and nothing reaches a database or another host.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { signInAs, waitForMemberAnswers } from './signedIn'
import { expect, test } from './support'
import { navPersona } from '../unit/fixtures/navPersonas'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

/** Checks that the build's switches file holds dashboardTabs on, once, and serves it with dashboardRail turned off, so the tabs page is the one drawn. */
async function switchOn(page: Page) {
  await page.route((url) => /\/assets\/features-[^/]+\.js$/.test(url.pathname), async (route) => {
    const response = await route.fetch()
    const text = await response.text()
    const found = text.match(/dashboardTabs:!0/g) ?? []
    if (found.length !== 1) throw new Error(`expected dashboardTabs:!0 once in the switches file, found it ${found.length} times`)
    const rail = text.match(/dashboardRail:!0/g) ?? []
    if (rail.length !== 1) throw new Error(`expected dashboardRail:!0 once in the switches file, found it ${rail.length} times`)
    await route.fulfill({ response, body: text.replace('dashboardRail:!0', 'dashboardRail:!1') })
  })
}

async function open(page: Page, baseURL: string, key: 'everything' | 'active-member', address = '/dashboard') {
  await switchOn(page)
  // The family card's list of children, as the server answers it for this person; the test server cannot read the planted session.
  const person = navPersona(key)
  await page.route((url) => url.pathname === '/api/me/children', (route) => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ children: person.answers?.me.children ?? [] }),
  }))
  const visit = await signInAs(page, person, baseURL)
  await page.goto(address)
  await waitForMemberAnswers(visit)
  const list = page.getByRole('tablist', { name: 'My LCA' })
  await expect(list).toBeVisible({ timeout: 15_000 })
  return { visit, list }
}

/** The tabs' boxes, each at least 44 pixels each way. */
async function sizes(page: Page) {
  return page.getByRole('tab').evaluateAll((els) => els.map((el) => {
    const box = el.getBoundingClientRect()
    return { name: el.textContent ?? '', width: box.width, height: box.height }
  }))
}

const axeFaults = async (page: Page) => {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  return results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} at ${n.target.map(String).join(' ')}: ${n.html.slice(0, 160)}`))
}

for (const width of [1280, 390]) {
  test.describe(`My LCA's tabs at ${width} pixels`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width, height: width > 800 ? 900 : 844 })
    })

    test('is clean under axe, a named tab list tied to its panel, with 44 pixel tabs and no sideways page scroll', async ({ page, baseURL }) => {
      const { visit, list } = await open(page, baseURL!, 'everything')
      const tabs = list.getByRole('tab')
      await expect(tabs.first()).toHaveAccessibleName('Overview')
      expect(await tabs.evaluateAll((els) => els.map((el) => el.firstChild?.textContent))).toEqual(['Overview', 'My roles', 'Profile', 'Security & support'])
      await expect(tabs.first()).toHaveAttribute('aria-selected', 'true')
      const panelId = await tabs.first().getAttribute('aria-controls')
      await expect(page.locator(`[role="tabpanel"]#${panelId}`)).toBeVisible()
      await expect(page.getByRole('tabpanel', { name: 'Overview' })).toBeVisible()
      await expect(page.getByRole('heading', { level: 2, name: 'Needs your attention' })).toBeVisible()
      await expect(page.getByRole('heading', { level: 2, name: 'LCA membership' })).toBeVisible()
      await expect(page.getByRole('heading', { level: 2, name: 'Upcoming registrations' })).toBeVisible()

      for (const box of await sizes(page)) {
        expect(box.height, box.name).toBeGreaterThanOrEqual(44)
        expect(box.width, box.name).toBeGreaterThanOrEqual(44)
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
      expect(await axeFaults(page)).toEqual([])
      expect(visit.signInCalls).toEqual([])
    })

    test('moves along the row with the arrow keys, Home and End, opening each tab with a focus ring, the tab in the address', async ({ page, baseURL }) => {
      const { list } = await open(page, baseURL!, 'everything')
      const tabs = list.getByRole('tab')
      // One stop in the Tab order: only the open tab can take the focus by Tab.
      expect(await tabs.evaluateAll((els) => els.map((el) => el.getAttribute('tabindex')))).toEqual(
        ['0', ...Array.from({ length: (await tabs.count()) - 1 }, () => '-1')],
      )
      await tabs.first().focus()
      await page.keyboard.press('ArrowRight')
      const second = tabs.nth(1)
      await expect(second).toBeFocused()
      await expect(second).toHaveAttribute('aria-selected', 'true')
      await expect(page).toHaveURL(/\/dashboard\?tab=roles$/)
      // The focus ring shows for a key press.
      expect(await second.evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe('none')

      await page.keyboard.press('End')
      const last = tabs.last()
      await expect(last).toBeFocused()
      await expect(last).toHaveAccessibleName(/^Security & support/)
      await expect(page).toHaveURL(/\?tab=security$/)
      await expect(page.getByRole('heading', { level: 2, name: 'My Support Tickets' })).toBeVisible()
      // The open tab is in view, on a phone too, where the row scrolls sideways inside itself.
      const inView = await last.evaluate((el) => {
        const box = el.getBoundingClientRect()
        return box.left >= 0 && box.right <= window.innerWidth + 0.5
      })
      expect(inView).toBe(true)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

      await page.keyboard.press('ArrowRight')
      await expect(tabs.first()).toBeFocused()
      await page.keyboard.press('ArrowLeft')
      await expect(last).toBeFocused()
      await page.keyboard.press('Home')
      await expect(tabs.first()).toBeFocused()
      await expect(page).toHaveURL(/\/dashboard$/)

      // Back after a click returns to the tab before it.
      await page.getByRole('tab', { name: /^Profile/ }).click()
      await expect(page).toHaveURL(/\?tab=profile$/)
      await page.goBack()
      await expect(tabs.first()).toHaveAttribute('aria-selected', 'true')
    })

    test('opens a refreshed or shared tab, and the old #profile anchor opens Profile, clean under axe', async ({ page, baseURL }) => {
      await open(page, baseURL!, 'active-member', '/dashboard?tab=security')
      await expect(page.getByRole('tab', { name: /^Security & support/ })).toHaveAttribute('aria-selected', 'true')
      await expect(page.getByRole('heading', { level: 2, name: 'My Support Tickets' })).toBeVisible()
      await page.reload()
      await expect(page.getByRole('tab', { name: /^Security & support/ })).toHaveAttribute('aria-selected', 'true', { timeout: 15_000 })

      await page.goto('/dashboard#profile')
      await expect(page.getByRole('tab', { name: 'Profile' })).toHaveAttribute('aria-selected', 'true', { timeout: 15_000 })
      await expect(page.locator('#profile')).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
      expect(await axeFaults(page)).toEqual([])
    })

    test('opens an old role tab\'s address on the roles tab at that role, each part under its heading, clean under axe', async ({ page, baseURL }) => {
      const { list } = await open(page, baseURL!, 'everything', '/dashboard?tab=board')
      await expect(list.getByRole('tab', { name: /^My roles/ })).toHaveAttribute('aria-selected', 'true')
      const panel = page.getByRole('tabpanel', { name: /^My roles/ })
      await expect(panel.getByRole('heading', { level: 2 })).toHaveText(['Admin', 'Board'])
      await expect(page.locator('#role-board')).toBeInViewport()
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
      expect(await axeFaults(page)).toEqual([])
    })

    if (width === 390) {
      test('keeps the row inside itself on a phone, never scrolling the page sideways', async ({ page, baseURL }) => {
        const { list } = await open(page, baseURL!, 'everything')
        // The row scrolls inside its own box, the tab list's parent, under the edge fades (decision 119).
        const row = page.locator('[data-slot="dashboard-tabs"]')
        expect(await list.evaluate((el) => getComputedStyle(el.parentElement!).overflowX)).toBe('auto')
        expect(await row.locator('[data-slot="tabs-fade-after"]').count()).toBe(1)
        await list.getByRole('tab').last().click()
        await expect(list.getByRole('tab').last()).toHaveAttribute('aria-selected', 'true')
        const inView = await list.getByRole('tab').last().evaluate((el) => {
          const box = el.getBoundingClientRect()
          return box.left >= 0 && box.right <= window.innerWidth + 0.5
        })
        expect(inView).toBe(true)
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
      })
    }
  })
}
