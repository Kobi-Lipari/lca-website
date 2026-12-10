// test/a11y/tournaments-new.spec.ts
//
// The new Tournaments page (WS04), run through the browser with newTournaments on: the four views, the preview and
// the filter line, at 1280 and 390 pixels, on a light and a dark device. Each state is read for axe (WCAG 2.0, 2.1
// and 2.2 A and AA; every finding fails), one h1, no sideways scroll of the page, a picked row that says so in words
// (aria-current) and not by colour alone, the filter line's remove button on each filter in force, the keyboard (J and
// K move through the rows, Esc closes the preview and gives the focus back to the row), and the Calendar's grid with
// one cell in the tab order that the arrow keys move.
//
// Only the a11y-tournaments build runs this file (playwright.config.ts). The pages' own axe readings in every look
// are in scopes.spec.ts, which names this build for them.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, openDrawn, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const WIDTHS = [1280, 390] as const
const SCHEMES = ['light', 'dark'] as const

const STATES = [
  { name: 'the list', route: '/tournaments' },
  { name: 'the list with a preview', route: '/tournaments?event=fx-t-open' },
  { name: 'the table', route: '/tournaments?view=table' },
  { name: 'the calendar', route: '/tournaments?view=calendar' },
  { name: 'the map', route: '/tournaments?view=map' },
  { name: 'the list with filters in force', route: '/tournaments?when=3-months&type=classical' },
] as const

const FIXTURE_ROW = 'Fixture Fall Open'

const PARTNER = { name: 'the partner page', route: '/tournaments/p/fx-partner-1' } as const

async function open(page: Page, route: string) {
  await openDrawn(page, route, [page.getByRole('main').getByRole('heading', { level: 1, name: 'Tournaments' }), page.getByRole('main').getByText(FIXTURE_ROW).first()])
  await page.evaluate(() => document.fonts.ready)
}

test.use({ reducedMotion: 'reduce' })

for (const scheme of SCHEMES) {
  for (const width of WIDTHS) {
    for (const state of STATES) {
      test(`${state.name} reads clean on a ${scheme} device at ${width} pixels`, async ({ page, external }) => {
        const errors: string[] = []
        page.on('pageerror', (e) => errors.push(e.message))
        await page.emulateMedia({ colorScheme: scheme })
        await page.setViewportSize({ width, height: 900 })
        await open(page, state.route)
        expect(await page.getByRole('main').getByRole('heading', { level: 1 }).count()).toBe(1)
        const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
        expect(results.violations.map((v) => `${v.id} at ${v.nodes.map((n) => n.target.map(String).join(' ')).join('; ')}`)).toEqual([])
        // The page itself never scrolls sideways; the table scrolls inside its own box.
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true)
        expect(errors, 'script errors on the page').toEqual([])
        expect(external, 'requests to hosts other than the local server').toEqual([])
      })
    }
  }
}

for (const scheme of SCHEMES) {
  for (const width of WIDTHS) {
    test(`${PARTNER.name} reads clean on a ${scheme} device at ${width} pixels, with the organizer's site opening in a new tab`, async ({ page, external }) => {
      await page.emulateMedia({ colorScheme: scheme })
      await page.setViewportSize({ width, height: 900 })
      await openDrawn(page, PARTNER.route, [page.getByRole('main').getByRole('heading', { level: 1, name: 'Fixture Gulf Coast Open' }), page.getByRole('region', { name: 'Facts' })])
      const site = page.getByRole('link', { name: /Registers on the organizer's site/ })
      await expect(site).toHaveAttribute('target', '_blank')
      await expect(site).toHaveAttribute('rel', /noopener/)
      const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
      expect(results.violations.map((v) => `${v.id} at ${v.nodes.map((n) => n.target.map(String).join(' ')).join('; ')}`)).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true)
      expect(external, 'requests to hosts other than the local server').toEqual([])
    })
  }
}

test('a picked row says so with aria-current, the address holds it, Esc closes the preview and the focus returns to the row', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, '/tournaments')
  const row = page.getByRole('main').getByRole('button', { name: new RegExp(FIXTURE_ROW) }).first()
  await row.click()
  await expect(page).toHaveURL(/event=fx-t-open/)
  await expect(row).toHaveAttribute('aria-current', 'true')
  const pane = page.getByRole('complementary', { name: new RegExp(`${FIXTURE_ROW}, preview`) })
  await expect(pane).toBeVisible()
  await expect(pane.getByRole('link', { name: /^Register/ })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page).not.toHaveURL(/event=/)
  await expect(pane).toHaveCount(0)
  await expect(row).toBeFocused()
})

test('J and K move through the rows and the address follows', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, '/tournaments')
  await page.locator('main').click({ position: { x: 5, y: 5 } })
  const eventOf = () => new URL(page.url()).searchParams.get('event')
  await page.keyboard.press('j')
  await expect.poll(eventOf).not.toBeNull()
  const first = eventOf()
  await page.keyboard.press('j')
  await expect.poll(eventOf).not.toBe(first)
  await page.keyboard.press('k')
  await expect.poll(eventOf).toBe(first)
})

test('a filter in force shows its own remove button, and taking it off updates the address and the list', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, '/tournaments?when=3-months&type=classical')
  await expect(page.getByRole('button', { name: 'Remove When filter: Next 3 months' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Clear all' })).toBeVisible()
  await page.getByRole('button', { name: 'Remove When filter: Next 3 months' }).click()
  await expect(page).toHaveURL(/\/tournaments\?type=classical$/)
  await expect(page.getByRole('button', { name: 'Clear all' })).toHaveCount(0)
})

test('the calendar is a grid with one cell in the tab order that the arrow keys move', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await open(page, '/tournaments?view=calendar')
  const grid = page.getByRole('grid')
  await expect(grid.locator('button[tabindex="0"]')).toHaveCount(1)
  const cell = grid.locator('button[tabindex="0"]')
  await cell.focus()
  const from = await cell.getAttribute('data-day')
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute('data-day'))).not.toBe(from)
})

test('the table keeps Date and Event in view when it scrolls sideways, and has no bell column', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 })
  await open(page, '/tournaments?view=table')
  const table = page.getByRole('main').getByRole('table')
  await expect(table.getByRole('columnheader')).toHaveCount(7)
  await expect(table.getByRole('button', { name: /remind/i })).toHaveCount(0)
  const box = page.getByRole('region', { name: 'Tournaments' })
  await box.evaluate((el) => { el.scrollLeft = 200 })
  const header = table.getByRole('rowheader', { name: FIXTURE_ROW })
  const left = await header.evaluate((el) => el.getBoundingClientRect().left)
  expect(left).toBeLessThan(400)
  await expect(header).toBeInViewport()
})
