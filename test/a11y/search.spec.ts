// test/a11y/search.spec.ts
//
// WS02 step 10, the search UI in a real browser, on the a11y-on build
// (newNav, newLook and siteSearch on; the a11y-off build has no search, so
// every test skips there):
//
// - the header's Search button and Ctrl K / ⌘K open a panel named Search with
//   the input focused; the results are a listbox the arrow keys walk by
//   aria-activedescendant, Enter follows a row, Escape closes the panel and
//   puts the focus back on the control that opened it; "/" opens nothing;
// - every control of the panel, the header's Search button, the phone's
//   Search link, the page's field, button and chips is at least 44 by 44;
// - axe, with the WCAG A and AA tags, finds nothing on the open panel with
//   results and on /search, in light and in dark, at 1280 and 390 pixels;
// - the phone's Search link goes to /search?q= and the page shows its
//   field and its chips.
// The home box (homeSearch) is held in jsdom, test/unit/search-combobox.test.tsx,
// since no a11y build turns that switch on.
import AxeBuilder from '@axe-core/playwright'
import type { Locator, Page } from '@playwright/test'
import { expect, openDrawn, test } from './support'
import { siteHeader } from './chrome'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const ON = 'a11y-on'
const SCHEMES = ['light', 'dark'] as const
const WIDTHS = [1280, 390] as const

const panel = (page: Page) => page.getByRole('dialog', { name: 'Search', exact: true })
const input = (page: Page) => panel(page).getByRole('combobox')

async function size(locator: Locator) {
  const box = await locator.boundingBox()
  return box ? { w: Math.round(box.width), h: Math.round(box.height) } : null
}

async function expectTarget(locator: Locator, what: string) {
  const s = await size(locator)
  expect(s, `${what} is drawn`).not.toBeNull()
  expect(s!.w, `${what} is at least 44 wide`).toBeGreaterThanOrEqual(44)
  expect(s!.h, `${what} is at least 44 high`).toBeGreaterThanOrEqual(44)
}

async function axe(page: Page, include: string) {
  const results = await new AxeBuilder({ page }).include(include).withTags(AXE_TAGS).analyze()
  return results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} (${v.impact}) at ${n.target.map(String).join(' ')}`))
}

// Playwright reads the first argument's pattern, so it stays an (empty) destructuring.
// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== ON, 'search comes with siteSearch, on a11y-on')
})

for (const scheme of SCHEMES) {
  test.describe(`${scheme} device`, () => {
    test.use({ colorScheme: scheme })

    test(`1280 px, ${scheme}: the button and Ctrl K open the panel, the keys walk the results, Escape gives the focus back`, async ({ page, external }) => {
      await page.setViewportSize({ width: 1280, height: 800 })
      await openDrawn(page, '/', [siteHeader(page).getByRole('link', { name: 'Search' })])
      const button = siteHeader(page).getByRole('link', { name: 'Search' })
      await expectTarget(button, 'the header Search button')
      await expect(button).toHaveAttribute('aria-haspopup', 'dialog')

      await button.click()
      await expect(panel(page)).toBeVisible()
      await expect(input(page)).toBeFocused()
      await expectTarget(panel(page).getByRole('button', { name: 'Close search' }), 'Close')
      await input(page).fill('fixture')
      await expect(page.getByRole('listbox')).toBeVisible()
      // The answer is in: until then See all is the only row, and an arrow pressed early stays with it as results land above.
      await expect(panel(page).getByRole('status').filter({ hasText: /\bresults?\b/ })).toHaveCount(1)
      await expect(page.getByRole('option').first()).toBeVisible()
      for (const option of await page.getByRole('option').all()) await expectTarget(option, 'a result row')
      expect(await axe(page, '[data-slot="search-panel"]'), 'axe on the open panel').toEqual([])

      await page.keyboard.press('ArrowDown')
      const first = page.getByRole('option').first()
      await expect(input(page)).toHaveAttribute('aria-activedescendant', (await first.getAttribute('id'))!)
      await expect(first).toHaveAttribute('aria-selected', 'true')
      await expect(input(page)).toBeFocused()

      await page.keyboard.press('Escape')
      await expect(panel(page)).toBeHidden()
      await expect(button).toBeFocused()

      await page.keyboard.press('Control+k')
      await expect(panel(page)).toBeVisible()
      await expect(input(page)).toBeFocused()
      await page.keyboard.press('Escape')
      await expect(panel(page)).toBeHidden()

      await page.keyboard.press('/')
      await expect(panel(page)).toBeHidden()
      expect(external).toEqual([])
    })

    test(`1280 px, ${scheme}: Enter on a chosen row opens it, and Enter with none goes to /search with the text`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 })
      await openDrawn(page, '/', [siteHeader(page).getByRole('link', { name: 'Search' })])
      await page.keyboard.press('Control+k')
      await input(page).fill('fixture')
      await expect(page.getByRole('option').filter({ hasNotText: 'See all results' }).first()).toBeVisible()
      await page.keyboard.press('ArrowDown')
      await page.keyboard.press('Enter')
      await expect(panel(page)).toBeHidden()
      await expect(page).not.toHaveURL(/\/search/)
      await page.goto('/')
      await expect(siteHeader(page).getByRole('link', { name: 'Search' })).toBeVisible()
      await page.keyboard.press('Control+k')
      await input(page).fill('fixture')
      await page.keyboard.press('Enter')
      await expect(page).toHaveURL(/\/search\?q=fixture/)
    })

    for (const width of WIDTHS) {
      test(`${width} px, ${scheme}: /search has its field, chips and links, with no axe finding and 44 px targets`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 })
        await openDrawn(page, '/search?q=fixture', [page.getByRole('heading', { level: 1, name: 'Search' }), page.locator('main').getByRole('link', { name: /Fixture Fall Open/ }).first()])
        await expectTarget(page.getByRole('searchbox', { name: 'Search the site' }), 'the field')
        await expectTarget(page.locator('main').getByRole('button', { name: 'Search', exact: true }), 'the Search button')
        for (const chip of await page.getByRole('group', { name: 'Show' }).getByRole('button').all()) await expectTarget(chip, 'a chip')
        await page.getByRole('group', { name: 'Show' }).getByRole('button', { name: 'Tournaments' }).click()
        await expect(page).toHaveURL(/type=tournaments/)
        expect(await axe(page, 'main'), 'axe on the page').toEqual([])
        // The whole page, header and footer included, as every look of AC1 reads it.
        const whole = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
        expect(whole.violations.flatMap((v) => v.nodes.map((n) => `${v.id} at ${n.target.map(String).join(' ')}`))).toEqual([])
      })

      test(`${width} px, ${scheme}: /search with no text and with no result offers the five places, each a 44 px link, with no axe finding`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 })
        const places = ['This weekend', 'Scholastic tournaments', 'Find a club', 'Join or renew', 'Contact']
        for (const [url, region] of [['/search', 'Popular places'], ['/search?q=zzzzqx', 'Try one of these instead']] as const) {
          await openDrawn(page, url, [page.getByRole('heading', { level: 1, name: 'Search' }), page.getByRole('region', { name: region })])
          await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
          const links = page.getByRole('region', { name: region }).getByRole('link')
          expect(await links.allTextContents()).toEqual(places)
          for (const link of await links.all()) await expectTarget(link, 'a place')
          await expect(page.getByText('Type at least two letters')).toHaveCount(0)
          expect(await axe(page, 'main'), `axe on ${url}`).toEqual([])
        }
      })
    }
  })
}

test('390 px: the app bar has a 44 px Search link to /search?q=, and no panel opens', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto('/')
  const link = page.locator('[data-slot="app-bar"]').getByRole('link', { name: 'Search' })
  await expect(link).toBeVisible()
  await expectTarget(link, 'the app bar Search link')
  await link.click()
  await expect(page).toHaveURL(/\/search\?q=$/)
  await expect(panel(page)).toHaveCount(0)
})
