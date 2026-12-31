// test/a11y/navy-header-no-champions.spec.ts
//
// The navy header's bar with the headerNoChampions switch on, read on the navy build (the a11y-navy project). The site ships the
// switch off, so the navy build names it only when someone turns it on in test/a11y/global-setup.ts; until then every test here
// skips. With it on:
// - the bar reads Tournaments, Clubs, Scholastic, News, Membership, About, then Search, Log in and Join, at 1024, 1280, 1440
//   and 1536, with no champions link, on inner pages and on the tall header of the home page;
// - the gap between the end of About and the start of Search is at least what the overlap fix left (21 pixels at 1280 and 1440),
//   and no two controls of the header overlap;
// - the champions page is still reached from the footer, the About pages' tabs and the phone's Menu sheet, and on its own
//   pages the bar marks About, the section it is in;
// - the 820 pixel bar and its drawer, and the phone's sheet, are as they were: the drawer and the sheet still list Champions.
// Reads only.
import type { Page } from '@playwright/test'
import { siteFooter } from './chrome'
import { expect, test } from './support'
import { A11Y_NAVY_VARIANT } from './global-setup'

const NO_CHAMPIONS = A11Y_NAVY_VARIANT.flags.split(',').includes('headerNoChampions')
const WIDTHS = [1024, 1280, 1440, 1536] as const
/** What W01 left between the end of About and the start of Search at 1280 and 1440. */
const W01_GAP = 21
const BAR = ['Tournaments', 'Clubs', 'Scholastic', 'News', 'Membership', 'About']

test.beforeEach(() => {
  test.skip(!NO_CHAMPIONS, 'the navy build has headerNoChampions off, as the site ships it')
})

const header = (page: Page) => page.locator('[data-slot="family-header"]')

async function settled(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready)
  let last = ''
  let same = 0
  await expect
    .poll(
      async () => {
        const now = await page.evaluate(() => [...document.querySelectorAll('[data-slot="family-header"] a, [data-slot="family-header"] button')].map((el) => Math.round(el.getBoundingClientRect().left * 10)).join(','))
        same = now === last ? same + 1 : 0
        last = now
        return same
      },
      { intervals: [100], timeout: 15_000 },
    )
    .toBeGreaterThanOrEqual(10)
}

for (const width of WIDTHS) {
  test(`at ${width} the bar is the six sections, Search, Log in and Join, with the same gap to Search or more`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/clubs')
    await expect(header(page).getByRole('button', { name: 'About' })).toBeVisible()
    await settled(page)
    const words = await header(page).getByRole('navigation', { name: 'Main' }).locator('a, button').allTextContents()
    expect(words.map((w) => w.trim())).toEqual(BAR)
    await expect(header(page).getByRole('link', { name: /champions/i })).toHaveCount(0)
    const read = await page.evaluate(() => {
      const bar = document.querySelector('[data-slot="family-header"]')!
      const box = (el: Element) => {
        const r = el.getBoundingClientRect()
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }
      }
      const about = [...bar.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'About')!
      const all = [...bar.querySelectorAll('a, button')].map((el) => ({ name: (el.getAttribute('aria-label') ?? el.textContent ?? '').trim(), ...box(el) })).filter((b) => b.right > b.left)
      const row = bar.querySelector('[data-slot="family-row"]') as HTMLElement
      return {
        about: box(about),
        search: box(bar.querySelector('[data-slot="search-button"]')!),
        all,
        scroll: { row: row.scrollWidth - row.clientWidth, page: document.documentElement.scrollWidth - document.documentElement.clientWidth },
        nameShown: !!bar.querySelector('[data-slot="family-name"]:not([hidden])'),
      }
    })
    const gap = read.search.left - read.about.right
    console.log(`headerNoChampions: gap from About to Search at ${width} is ${Math.round(gap)} px; the name is ${read.nameShown ? 'shown' : 'hidden'}`)
    expect(gap).toBeGreaterThanOrEqual(width === 1280 || width === 1440 ? W01_GAP : 12)
    for (let i = 0; i < read.all.length; i++) {
      for (let j = i + 1; j < read.all.length; j++) {
        const a = read.all[i]
        const b = read.all[j]
        const across = Math.min(a.right, b.right) - Math.max(a.left, b.left)
        const down = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
        expect(across > 0 && down > 0, `"${a.name}" and "${b.name}" overlap`).toBe(false)
      }
    }
    expect(read.scroll.row).toBeLessThanOrEqual(0)
    expect(read.scroll.page).toBeLessThanOrEqual(0)
  })
}

test('the home page\'s tall header leaves Champions out too', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')
  await expect(header(page)).toHaveAttribute('data-size', 'tall')
  const words = await header(page).getByRole('navigation', { name: 'Main' }).locator('a, button').allTextContents()
  expect(words.map((w) => w.trim())).toEqual(BAR)
})

test('the champions page is reached from the footer and the About pages\' tabs, and the bar marks About on it', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/clubs')
  const link = siteFooter(page).getByRole('link', { name: 'State champions' })
  await expect(link).toBeVisible()
  await link.click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/State champions/i)
  await expect(header(page).getByRole('button', { name: 'About' })).toHaveAttribute('aria-current', 'page')
  // The About pages' own tabs (the build has aboutChampions on) lead to it as well.
  await page.goto('/about')
  const tab = page.getByRole('navigation', { name: 'About', exact: true }).getByRole('link', { name: 'State champions' })
  await expect(tab).toBeVisible()
  await tab.click()
  await expect(page).toHaveURL(/champions$/)
})

test('at 820 the bar and its drawer are as they were, and the drawer lists Champions', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 900 })
  await page.goto('/clubs')
  await expect(header(page)).toHaveAttribute('data-form', 'tablet')
  const words = await header(page).getByRole('navigation', { name: 'Main' }).locator('a, button').allTextContents()
  expect(words.map((w) => w.trim())).toEqual(['Tournaments', 'Clubs'])
  await header(page).getByRole('button', { name: 'Menu' }).click()
  await expect(page.getByRole('dialog').getByRole('link', { name: 'State champions' })).toBeVisible()
})

test('on a phone the Menu sheet still lists Champions', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/clubs')
  await page.getByRole('button', { name: 'Menu' }).first().click()
  await expect(page.getByRole('dialog').getByRole('link', { name: 'State champions' })).toBeVisible()
})
