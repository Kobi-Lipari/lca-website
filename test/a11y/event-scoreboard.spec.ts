// test/a11y/event-scoreboard.spec.ts
//
// The event page with one clear way to register, and the pairings page as a
// scoreboard (switches eventRegister and scoreboard, look and feel review
// changes 12 and 13), read in the browser before either is turned on. Both
// ship off, so the spec serves the build's own switches file with the two
// turned on, as holdTodaysHome in support.ts turns one off; no build of its
// own is needed. At 1280, 390 and 320 pixels, light and dark: axe (WCAG 2.2
// A and AA), one h1, no sideways scroll, 44 pixel targets. Then the phone's
// bar (over the tab bar, one gold button on screen, and to the card), the
// table's header held in view under the site's header, and the find box.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, openDrawn, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const EVENT = '/tournaments/fx-t-open'
const DONE = '/tournaments/fx-t-done/pairings'

/** Serves the switches file with the two switches on; each is declared off, once. */
async function turnOn(page: Page) {
  await page.route((url) => /\/assets\/features-[^/]+\.js$/.test(url.pathname), async (route) => {
    const response = await route.fetch()
    let text = await response.text()
    for (const name of ['eventRegister', 'scoreboard']) {
      const found = text.match(new RegExp(`${name}:!1`, 'g')) ?? []
      if (found.length !== 1) throw new Error(`expected ${name}:!1 once in the switches file, found it ${found.length} times`)
      text = text.replace(`${name}:!1`, `${name}:!0`)
    }
    await route.fulfill({ response, body: text })
  })
}

const PAGES = [
  { name: 'the event page', route: EVENT, title: 'Fixture Fall Open' },
  { name: 'the pairings', route: `${DONE}?view=pairings`, title: /^Round 3 results$/ },
  { name: 'the standings', route: DONE, title: 'Final standings' },
  { name: 'the crosstable', route: `${DONE}?view=crosstable`, title: 'Crosstable' },
] as const

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'a11y-on', 'read on the a11y-on build, which draws the new look')
  await turnOn(page)
})
test.use({ reducedMotion: 'reduce' })

/** Every control in main under 44 pixels; links inside a sentence (WCAG 2.5.8) and the shared page header's trail are left out. */
const smallTargets = (page: Page) => page.evaluate(() => {
  const out: string[] = []
  for (const el of document.querySelectorAll<HTMLElement>('main a[href], main button, main input, main select, [data-slot=register-bar] a')) {
    const r = el.getBoundingClientRect()
    const cs = getComputedStyle(el)
    if (r.width === 0 || r.height === 0 || cs.visibility === 'hidden' || el.closest('[aria-hidden=true]') || el.matches('.sr-only, .sr-only *') || el.closest('nav[aria-label=Breadcrumb]')) continue
    if (el.matches('a') && cs.display === 'inline' && [...(el.parentElement?.childNodes ?? [])].some((n) => n.nodeType === 3 && (n.textContent ?? '').trim())) continue
    // A filter chip's box is the target its toggle fills.
    const box = el.closest('[data-slot=filter-chip]')?.getBoundingClientRect() ?? r
    if (Math.round(box.width) < 44 || Math.round(box.height) < 44) out.push(`${el.tagName.toLowerCase()} "${(el.textContent ?? '').trim().slice(0, 40)}" ${Math.round(box.width)}x${Math.round(box.height)}`)
  }
  return out
})

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [1280, 390, 320] as const) {
    test.describe(`${scheme}, ${width}`, () => {
      test.use({ colorScheme: scheme, viewport: { width, height: 844 } })
      for (const p of PAGES) {
        test(`${p.name}: axe, one h1, no sideways scroll, 44 pixel targets`, async ({ page, external }) => {
          await openDrawn(page, p.route, [page.getByRole('heading', { level: 1, name: p.title })])
          const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
          expect(results.violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.map(String).join(' ')}`))).toEqual([])
          await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
          expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 'sideways scroll').toBeLessThanOrEqual(0)
          expect(await smallTargets(page)).toEqual([])
          expect(await page.locator('main').innerText()).not.toMatch(/[–—]|undefined|NaN/)
          expect(external).toEqual([])
        })
      }
    })
  }
}

test.describe('the phone\'s register bar', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('sits on the tab bar, goes to the card, and steps aside while the card is on screen', async ({ page }) => {
    await openDrawn(page, EVENT, [page.getByRole('heading', { level: 1, name: 'Fixture Fall Open' })])
    const bar = page.locator('[data-slot="register-bar"]')
    await expect(bar).toBeVisible()
    await expect(bar).toContainText('From $15')
    await expect(bar).toContainText('of 120 spots filled')
    const box = (await bar.boundingBox())!
    const tabs = (await page.locator('[data-slot="tab-bar"]').boundingBox())!
    expect(Math.abs(box.y + box.height - tabs.y)).toBeLessThanOrEqual(1)
    // The sections come before the register card on a phone, and the card before who is coming.
    const top = (selector: string) => page.locator(selector).evaluate((el) => el.getBoundingClientRect().top + window.scrollY)
    expect(await top('#sections')).toBeLessThan(await top('#register'))
    expect(await top('#register')).toBeLessThan(await top('#whos-coming'))
    await bar.getByRole('link', { name: 'Register' }).click()
    await expect(page.locator('#register-title')).toBeFocused()
    await expect(page.locator('#register-title')).toBeInViewport()
    await expect(bar).toHaveCount(0)
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
})

test.describe('the wide event page', () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test('keeps the register card beside the sections, clear of the sticky menu, with no bar', async ({ page }) => {
    await openDrawn(page, EVENT, [page.getByRole('heading', { level: 1, name: 'Fixture Fall Open' })])
    await expect(page.locator('[data-slot="register-bar"]')).toHaveCount(0)
    const card = page.locator('#register')
    const sections = (await page.locator('#sections').boundingBox())!
    expect((await card.boundingBox())!.x).toBeGreaterThan(sections.x + sections.width - 1)
    // The card is held under the menu while the page scrolls; how far depends on the event's length, so its resting place is read, not a scroll.
    await page.evaluate(() => window.scrollTo(0, 700))
    const menu = (await page.getByRole('navigation', { name: 'On this page' }).boundingBox())!
    const held = await card.evaluate((el) => {
      const cs = getComputedStyle(el.parentElement!)
      return { position: cs.position, top: Number.parseFloat(cs.top) }
    })
    expect(held.position).toBe('sticky')
    expect(held.top).toBeGreaterThanOrEqual(menu.y + menu.height)
  })
})

test.describe('the scoreboard on a phone', () => {
  // Short enough that the table is taller than what is left of the screen.
  test.use({ viewport: { width: 390, height: 520 } })

  test('holds the table\'s header under the site\'s header, and finds a player', async ({ page }) => {
    await openDrawn(page, DONE, [page.getByRole('heading', { level: 1, name: 'Final standings' })])
    const row = page.getByRole('rowheader').nth(2)
    await row.evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 140))
    const header = await page.evaluate(() => Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-h')) || 0)
    const head = (await page.getByRole('columnheader', { name: 'Player' }).boundingBox())!
    expect(Math.abs(head.y - header)).toBeLessThanOrEqual(1)

    const name = (await row.innerText()).split('\n')[0]
    await page.getByLabel('Find your name').fill(name)
    await expect(page.locator('[data-slot="place-card"]')).toHaveCount(1)
    await expect(page.locator('[data-slot="place-card"]')).toContainText(name)
    await expect(page.locator('tr[data-own="true"]')).toHaveCount(1)
  })
})
