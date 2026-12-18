// test/a11y/navy-tab-bar.spec.ts
//
// The phone's tab bar with Home and Scholastic (tabBarHome, W07), in a browser, on the
// a11y-navy build: signed out the tabs are Home, Tournaments, Clubs, Scholastic and Menu; signed in the fourth is
// My LCA. At 320, 360 and 390 wide:
//
// - five tabs, each a fifth of the width, at least 44 pixels tall and wide;
// - each label on one line and no two labels' words overlap, with the current tab's bold words too;
// - Home goes to the front page and is the current tab there; Scholastic is the current tab on its page;
// - Log in is no tab: it is the top button of the Menu sheet, which keeps its words in the sheet.
//
// Reads only; the person signed in is test/a11y/signedIn.ts's.
import { navPersona } from '../unit/fixtures/navPersonas'
import { signInAs, waitForMemberAnswers } from './signedIn'
import { expect, test } from './support'

const PHONES = [320, 360, 390] as const
const HEIGHT = 780
const TABS = '[data-slot="tab-bar"]'

interface TabBox {
  name: string
  cell: { left: number; right: number; width: number; height: number }
  words: { left: number; right: number; height: number; lineHeight: number }
}

async function tabs(page: import('@playwright/test').Page): Promise<TabBox[]> {
  return page.locator(`${TABS} li > *`).evaluateAll((els) =>
    els.map((el) => {
      const cell = el.getBoundingClientRect()
      const words = el.querySelector('span:not([data-slot])') as HTMLElement
      const w = words.getBoundingClientRect()
      return {
        name: (words.textContent ?? '').trim(),
        cell: { left: cell.left, right: cell.right, width: cell.width, height: cell.height },
        words: { left: w.left, right: w.right, height: w.height, lineHeight: parseFloat(getComputedStyle(words).lineHeight) },
      }
    }),
  )
}

for (const width of PHONES) {
  for (const path of ['/', '/tournaments', '/scholastic', '/clubs']) {
    test(`five tabs in fifths, one line each, nothing overlapping, at ${width} on ${path}`, async ({ page }) => {
      await page.setViewportSize({ width, height: HEIGHT })
      await page.goto(path)
      await expect(page.locator(TABS)).toBeVisible()
      const all = await tabs(page)
      expect(all.map((t) => t.name)).toEqual(['Home', 'Tournaments', 'Clubs', 'Scholastic', 'Menu'])
      for (const tab of all) {
        expect(Math.abs(tab.cell.width - width / 5), `${tab.name} is a fifth`).toBeLessThan(1.5)
        expect(tab.cell.height, `${tab.name} is tall enough`).toBeGreaterThanOrEqual(44)
        expect(tab.cell.width, `${tab.name} is wide enough`).toBeGreaterThanOrEqual(44)
        expect(tab.words.height / tab.words.lineHeight, `${tab.name} is on one line`).toBeLessThan(1.5)
        // Its words stay inside the window.
        expect(tab.words.left).toBeGreaterThanOrEqual(0)
        expect(tab.words.right).toBeLessThanOrEqual(width)
      }
      for (let i = 1; i < all.length; i++) expect(all[i].words.left - all[i - 1].words.right, `${all[i - 1].name} and ${all[i].name}`).toBeGreaterThanOrEqual(4)
    })
  }
}

test('Log in is not a tab; it is the top button of the Menu sheet, and Home is the front page', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: HEIGHT })
  await page.goto('/clubs')
  const bar = page.locator(TABS)
  await expect(bar.getByText('Log in')).toHaveCount(0)
  await bar.locator('[data-slot="menu-tab"]').click()
  const sheet = page.getByRole('dialog', { name: 'Menu' })
  await expect(sheet.getByRole('link', { name: 'Log in' }).first()).toBeVisible()
  await page.keyboard.press('Escape')
  await bar.getByRole('link', { name: 'Home' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(bar.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page')
})

test('Scholastic is the current tab on its page, and only one tab is current', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: HEIGHT })
  await page.goto('/scholastic')
  const current = page.locator(`${TABS} [aria-current="page"]`)
  await expect(current).toHaveCount(1)
  await expect(current).toHaveText('Scholastic')
})

test('signed in, My LCA takes the fourth place and Scholastic leaves the bar', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 390, height: HEIGHT })
  const visit = await signInAs(page, navPersona('active-member'), baseURL!)
  await page.goto('/clubs')
  await waitForMemberAnswers(visit)
  const all = await tabs(page)
  expect(all.map((t) => t.name)).toEqual(['Home', 'Tournaments', 'Clubs', 'My LCA', 'Menu'])
  for (const tab of all) expect(tab.cell.height).toBeGreaterThanOrEqual(44)
  await expect(page.locator(TABS).getByRole('link', { name: 'My LCA' })).toHaveAttribute('href', '/dashboard')
})
