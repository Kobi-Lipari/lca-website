// test/a11y/home-events.spec.ts
//
// The homepage's event list and side panel (build spec 5.4) in a real browser, drawn from made-up data on the
// build's fixture pages /__fixtures/home-events-weekend, -free, -busy and -empty, at 390, 820, 1200 and 1440
// pixels, in light and in dark. Run by the a11y-on project.
// - axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules finds nothing, in each of the four situations;
// - one h1, no sideways scroll, and every link and button at least 44 pixels on a side;
// - the cards shown follow the width: 4 at 1440, 3 at 1200, 2 at 820 and 1 at 390, the panel beside the list from
//   1100 pixels and under it below;
// - the keyboard reaches the chips, the rows' links and the cards in page order, each with a visible focus ring;
// - the words follow the copy rules: no dashes in sentences, American spelling, no mention of a printed or
//   mailed card, and no monospace face.
// Reads only.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const WIDTHS = [390, 820, 1200, 1440] as const
const CARDS_AT: Record<number, number> = { 390: 1, 820: 2, 1200: 3, 1440: 4 }
const SCENARIOS = ['weekend', 'free', 'busy', 'empty'] as const
const SCHEMES = ['light', 'dark'] as const
const DASHES = new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`)

async function open(page: Page, scenario: string, width: number, scheme: 'light' | 'dark'): Promise<void> {
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
  await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
  await page.goto(`/__fixtures/home-events-${scenario}`)
  await expect(page.getByRole('heading', { level: 2, name: 'Coming up' })).toBeVisible({ timeout: 15_000 })
}

for (const scenario of SCENARIOS) {
  for (const width of WIDTHS) {
    for (const scheme of SCHEMES) {
      test(`/__fixtures/home-events-${scenario} at ${width}, ${scheme}: axe, one h1, no sideways scroll, targets of 44 pixels, the cards for the width`, async ({ page, external }, testInfo) => {
        test.skip(testInfo.project.name !== 'a11y-on', 'the fixture is read on the a11y-on build, which has dark mode')
        const errors: string[] = []
        page.on('pageerror', (e) => errors.push(e.message))
        await open(page, scenario, width, scheme)
        expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(scheme === 'dark')

        const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
        expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html.replace(/\s+/g, ' ').slice(0, 120)).join(' / ')}`)).toEqual([])
        expect(await page.getByRole('heading', { level: 1 }).count()).toBe(1)
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)

        const small = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-fixture] a[href], [data-fixture] button')]
          .map((el) => ({ name: (el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim(), box: el.getBoundingClientRect() }))
          .filter((t) => t.box.width > 0 && (t.box.height < 44 || t.box.width < 44))
          .map((t) => `${t.name}: ${Math.round(t.box.width)}x${Math.round(t.box.height)}`))
        expect(small, 'targets under 44 pixels').toEqual([])

        // Four cards at 1440, three at 1200, two at 820, one at 390; the empty calendar's own card stands in for one.
        // The empty calendar draws the calendar card in the list's place, so its count is not held to the width's.
        const cards = await page.locator('[data-side-card]').count()
        if (scenario !== 'empty') expect(cards).toBe(CARDS_AT[width])
        else expect(cards).toBeGreaterThanOrEqual(CARDS_AT[width] - 1)

        // The panel sits beside the list from 1100 pixels and under it below.
        const list = await page.locator('#events-heading').boundingBox()
        // The empty calendar's own card stands in the list's column, so its panel's cards are read from the last.
        const first = await (scenario === 'empty' ? page.locator('[data-side-card]').last() : page.locator('[data-side-card]').first()).boundingBox()
        if (list && first) {
          if (width >= 1100) expect(first.x).toBeGreaterThan(list.x + 400)
          else expect(first.y).toBeGreaterThan(list.y)
        }
        expect(errors).toEqual([])
        expect(external).toEqual([])
        await testInfo.attach(`home-events-${scenario}-${width}-${scheme}.png`, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })
      })
    }
  }
}

test.describe('what each situation says', () => {
  test.beforeEach(({ page }, testInfo) => { void page; test.skip(testInfo.project.name !== 'a11y-on', 'read on the a11y-on build') })

  test('a weekend with a tournament names it, its days and the other events that weekend', async ({ page }) => {
    await open(page, 'weekend', 1440, 'light')
    const card = page.getByRole('region', { name: 'Fixture Memorial Open' })
    await expect(card.getByText('Sat to Mon · New Orleans')).toBeVisible()
    await expect(card.getByText('Blitz at the Fixture Memorial')).toBeVisible()
    await expect(card.getByRole('link', { name: 'See the weekend →' })).toHaveAttribute('href', '/tournaments?when=weekend')
  })

  test('a weekend with no tournament says so, lists the clubs that meet and the next tournament', async ({ page }) => {
    await open(page, 'free', 1440, 'light')
    await expect(page.getByRole('heading', { level: 3, name: 'No tournaments on Dec 12 and 13, but clubs meet' })).toBeVisible()
    await expect(page.getByText('Tonight, 7:00 PM')).toBeVisible()
    await expect(page.getByText('Sat, 10:00 AM').first()).toBeVisible()
    await expect(page.getByText('Next tournament: Sat, Jan 16, 2027 in New Orleans')).toBeVisible()
  })

  test('a busy week puts Entries close soon second', async ({ page }) => {
    await open(page, 'busy', 1440, 'light')
    const labels = await page.locator('[data-side-card] > p:first-child').allTextContents()
    expect(labels.slice(0, 2)).toEqual(['This weekend', 'Entries close soon'])
    await expect(page.getByText('Entries close Thursday at midnight')).toBeVisible()
    await expect(page.getByRole('link', { name: /Enter now/ })).toHaveAttribute('href', '/tournaments/fx-winter')
  })

  test('an empty calendar says so and offers the calendar card once', async ({ page }) => {
    await open(page, 'empty', 1200, 'light')
    await expect(page.getByText('Nothing on the calendar right now.')).toBeVisible()
    await expect(page.getByText('Add the LCA calendar to your phone')).toHaveCount(1)
    await expect(page.getByRole('group', { name: 'Filter events' })).toHaveCount(0)
  })

  test('the chips filter the list in place and say which is on', async ({ page }) => {
    await open(page, 'weekend', 1200, 'light')
    const chips = page.getByRole('group', { name: 'Filter events' })
    await expect(chips.getByRole('button')).toHaveText(['All', 'Scholastic', 'LCA events', 'Partner events', 'Near me'])
    await chips.getByRole('button', { name: 'Partner events' }).click()
    await expect(chips.getByRole('button', { name: 'Partner events' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('heading', { level: 3, name: 'Fixture March Meet' })).toBeVisible()
    await expect(page.locator('li').getByRole('heading', { level: 3, name: 'Fixture Memorial Open' })).toHaveCount(0)
    await chips.getByRole('button', { name: 'All' }).click()
    await expect(page.locator('li').getByRole('heading', { level: 3, name: 'Fixture Memorial Open' })).toBeVisible()
  })

  test('tags show on a desktop and not on a phone', async ({ page }) => {
    await open(page, 'weekend', 1200, 'light')
    await expect(page.getByRole('list', { name: 'Tags' }).first()).toBeVisible()
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.getByRole('list', { name: 'Tags' }).first()).toBeHidden()
  })

  test('the words keep the copy rules and no face is monospace', async ({ page }) => {
    await open(page, 'free', 1440, 'light')
    const text = await page.locator('[data-fixture]').innerText()
    expect(text).not.toMatch(DASHES)
    expect(text).not.toMatch(/\b(printed|mailed)\b/i)
    expect(text).not.toMatch(/\bmembership card\b/i)
    expect(text).not.toMatch(/\b(colour|honour|neighbour)\b/i)
    const mono = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-fixture] *')].filter((el) => /mono/i.test(getComputedStyle(el).fontFamily)).length)
    expect(mono).toBe(0)
  })
})

test('the keyboard reaches the chips, the rows and the cards in page order, each with a focus ring', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'a11y-on', 'read on the a11y-on build')
  await open(page, 'free', 1440, 'light')
  const want = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-fixture] a[href], [data-fixture] button')].filter((e) => e.getBoundingClientRect().width > 0).length)
  expect(want).toBeGreaterThan(10)
  await page.locator('[data-fixture]').evaluate((el) => (el as HTMLElement).scrollIntoView())
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.getByRole('link', { name: /All tournaments/ }).focus()
  const seen: string[] = []
  const unringed: string[] = []
  for (let i = 0; i < want; i += 1) {
    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null
      if (!el || !el.closest('[data-fixture]')) return null
      const s = getComputedStyle(el)
      const ring = (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || (s.boxShadow !== 'none' && s.boxShadow !== '')
      return { name: (el.textContent ?? '').replace(/\s+/g, ' ').trim(), ring }
    })
    if (!info) break
    seen.push(info.name)
    if (!info.ring) unringed.push(info.name)
    await page.keyboard.press('Tab')
  }
  expect(unringed).toEqual([])
  // Page order: the heading row's link, then the five chips, then the rows, then the cards.
  expect(seen[0]).toMatch(/^All tournaments/)
  expect(seen.slice(1, 6)).toEqual(['All', 'Scholastic', 'LCA events', 'Partner events', 'Near me'])
  expect(seen.findIndex((n) => /^Details/.test(n))).toBeGreaterThan(5)
  expect(seen.findIndex((n) => n === 'Subscribe')).toBeGreaterThan(seen.findIndex((n) => /^Add to calendar/.test(n)))
})
