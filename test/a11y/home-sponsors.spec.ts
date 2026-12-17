// test/a11y/home-sponsors.spec.ts
//
// The home page's "Next up" panel with sponsors (sponsors), read in the browser on the fixture at
// /__fixtures/home-sponsors (two made-up sponsors with a drawn placeholder logo) and /__fixtures/home-sponsors-one, which
// draw HomeTopV2 on a fixed day, so the page needs no switch (sponsors stays off in the app). Time is held with
// page.clock, so the 10 and 6 seconds are read exactly.
//
// - axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules finds nothing on the event card, on a sponsor card and in reduced
//   motion, at 1280 and 390 pixels, in light and in dark
// - every button, tab and link in the panel is at least 44 pixels each way
// - the panel is the same height on every card and the cards change only by a fade, so nothing around it moves
// - the keyboard reaches Pause and the tabs in order, only the showing card's controls are in the tab order, arrow keys
//   pick a card, and focus inside the panel holds the rotation
// - reduced motion opens on one sponsor (the fixture fixes the random pick), has no Pause or Play button, keeps the tabs so the
//   event card can be chosen by hand, and nothing changes after a minute
// - the sponsor card says Sponsor, shows the logo on a white tile and its link opens in a new tab with the right rel
// Set SPONSOR_SHOTS to a folder to also write the review pictures there (see the last test).
//
// Reads only.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const SIZES = [{ width: 1280, height: 800 }, { width: 390, height: 844 }] as const
const SCHEMES = ['light', 'dark'] as const
const PANEL = '[data-slot="glass-panel"]'

async function open(page: Page, size: { width: number; height: number }, scheme: 'light' | 'dark', options: { reduced?: boolean; fixture?: string; random?: boolean } = {}): Promise<void> {
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: options.reduced ? 'reduce' : 'no-preference' })
  await page.setViewportSize(size)
  await page.clock.install({ time: new Date('2026-12-11T18:00:00Z') })
  await page.goto(`/__fixtures/${options.fixture ?? 'home-sponsors'}${options.random ? '?order=random' : ''}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Your next game is closer than you think.' })).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
}

/** Moves the page's clock on, then lets the fade (real time) finish. */
async function runFor(page: Page, ms: number): Promise<void> {
  await page.clock.runFor(ms)
  await page.waitForTimeout(450)
}

const showing = (page: Page) => page.locator(`${PANEL} [data-showing="true"]`).getAttribute('data-card')

async function axe(page: Page): Promise<unknown[]> {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  return results.violations.map((v) => ({ rule: v.id, nodes: v.nodes.map((n) => `${n.target.map(String).join(' ')} :: ${n.html.replace(/\s+/g, ' ').slice(0, 120)}`) }))
}

/** The panel's controls that a visitor can reach, with their sizes. */
async function targets(page: Page) {
  return page.evaluate((panel) => {
    const root = document.querySelector(panel)!
    return Array.from(root.querySelectorAll<HTMLElement>('a[href], button, [role="tab"]'))
      .filter((el) => !el.closest('[inert]') && getComputedStyle(el).visibility !== 'hidden')
      .map((el) => {
        const b = el.getBoundingClientRect()
        return { text: (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40), width: Math.round(b.width), height: Math.round(b.height) }
      })
  }, PANEL)
}

test.describe('the Next up panel with sponsors', () => {
  for (const size of SIZES) for (const scheme of SCHEMES) {
    test(`${size.width} wide, ${scheme}: axe on the event card and the sponsor card, 44 pixel targets, one height`, async ({ page }, testInfo) => {
      await open(page, size, scheme)
      expect(await showing(page)).toBe('event')
      const eventAxe = await axe(page)
      await testInfo.attach(`axe-event-${size.width}-${scheme}.json`, { body: JSON.stringify(eventAxe, null, 2), contentType: 'application/json' })
      expect(eventAxe).toEqual([])
      const small = (await targets(page)).filter((t) => t.height < 44 || t.width < 44)
      expect(small, `controls under 44 pixels: ${JSON.stringify(small)}`).toEqual([])
      const eventHeight = (await page.locator(PANEL).boundingBox())!.height
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)

      await runFor(page, 10_100)
      expect(await showing(page)).toBe('sponsor')
      const sponsorAxe = await axe(page)
      await testInfo.attach(`axe-sponsor-${size.width}-${scheme}.json`, { body: JSON.stringify(sponsorAxe, null, 2), contentType: 'application/json' })
      expect(sponsorAxe).toEqual([])
      const smallSponsor = (await targets(page)).filter((t) => t.height < 44 || t.width < 44)
      expect(smallSponsor, `controls under 44 pixels: ${JSON.stringify(smallSponsor)}`).toEqual([])
      expect((await page.locator(PANEL).boundingBox())!.height).toBe(eventHeight)
    })
  }

  test('keeps one height and lets nothing move while the cards change', async ({ page }) => {
    await open(page, SIZES[1], 'light')
    const box = async () => page.evaluate(() => {
      const top = document.querySelector('[data-slot="home-top"]')!.getBoundingClientRect()
      const panel = document.querySelector('[data-slot="glass-panel"]')!.getBoundingClientRect()
      return { top: Math.round(top.top), height: Math.round(top.height), panelTop: Math.round(panel.top), panelHeight: Math.round(panel.height) }
    })
    const first = await box()
    await runFor(page, 10_100)
    expect(await box()).toEqual(first)
    await runFor(page, 6_100)
    expect(await showing(page)).toBe('sponsor')
    expect(await box()).toEqual(first)
    await runFor(page, 6_100)
    expect(await showing(page)).toBe('event')
    expect(await box()).toEqual(first)
    // The change is a fade: the cards' transition names opacity and visibility only.
    const transitions = await page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('[data-slot="panel-cards"] > div')).map((c) => getComputedStyle(c).transitionProperty))
    for (const t of transitions) expect(t.split(',').map((p) => p.trim()).sort()).toEqual(['opacity', 'visibility'].slice(0, t.split(',').length))
  })

  test('times the cards: the event 10 seconds, the sponsor 6 seconds, the event again', async ({ page }) => {
    await open(page, SIZES[0], 'light', { fixture: 'home-sponsors-one' })
    // The page's clock also moves with the real time the page took to load, so each check keeps a margin of about a second on that side.
    await page.clock.runFor(8_800)
    expect(await showing(page)).toBe('event')
    await page.clock.runFor(1_800)
    expect(await showing(page)).toBe('sponsor')
    await page.clock.runFor(4_400)
    expect(await showing(page)).toBe('sponsor')
    await page.clock.runFor(2_000)
    expect(await showing(page)).toBe('event')
  })

  test('says Sponsor, shows the logo on a white tile, and opens the link in a new tab with rel sponsored', async ({ page }) => {
    await open(page, SIZES[0], 'dark')
    await runFor(page, 10_100)
    const card = page.locator(`${PANEL} [data-slot="sponsor-card"]:visible`)
    await expect(card.locator('[data-slot="sponsor-label"]')).toHaveText('Official sponsor')
    await expect(card.getByText('Sample Sponsor One', { exact: true })).toBeVisible()
    const tile = await card.locator('[data-slot="sponsor-logo"]').evaluate((el) => getComputedStyle(el).backgroundColor)
    expect(tile).toBe('rgb(255, 255, 255)')
    expect(await card.locator('img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true)
    const link = card.getByRole('link', { name: 'Visit Sample Sponsor One (opens in a new tab)' })
    await expect(link).toHaveAttribute('href', 'https://example.org/sponsor-one')
    await expect(link).toHaveAttribute('target', '_blank')
    await expect(link).toHaveAttribute('rel', 'sponsored noopener noreferrer')
  })

  for (const size of SIZES) test(`${size.width} wide: the logo tile hugs the logo up to a cap, so it is never an empty white strip`, async ({ page }) => {
    await open(page, size, 'light')
    const cap = size.width >= 640 ? 280 : 220
    const read = async () => page.evaluate(() => {
      const card = document.querySelector<HTMLElement>('[data-slot="panel-cards"] [data-showing="true"] [data-slot="sponsor-card"]')!
      const tile = card.querySelector<HTMLElement>('[data-slot="sponsor-logo"]')!
      const img = tile.querySelector('img')!
      const t = tile.getBoundingClientRect()
      const i = img.getBoundingClientRect()
      const panel = card.getBoundingClientRect()
      return { tileW: t.width, tileH: t.height, imgW: i.width, imgH: i.height, natW: img.naturalWidth, natH: img.naturalHeight, inside: i.left >= t.left + 15 && i.right <= t.right - 15 && i.top >= t.top + 15 && i.bottom <= t.bottom - 15, cardW: panel.width }
    })
    await runFor(page, 10_100)
    const wide = await read()
    expect(wide.natW / wide.natH).toBeCloseTo(4, 1)
    expect(wide.tileW).toBeLessThanOrEqual(cap + 1)
    expect(wide.tileW).toBeGreaterThan(wide.tileH) // a wide logo gets a wide tile ...
    expect(wide.tileW).toBeLessThan(wide.cardW) // ... that is not the width of the card
    expect(wide.inside).toBe(true)
    expect(wide.imgW / wide.imgH).toBeCloseTo(4, 1) // contained: the logo's own shape
    await runFor(page, 6_100)
    const square = await read()
    expect(square.tileW).toBeLessThanOrEqual(cap + 1)
    expect(Math.abs(square.tileW - square.tileH)).toBeLessThanOrEqual(4) // a square logo gets a squarish tile
    expect(square.inside).toBe(true)
    expect(square.imgW / square.imgH).toBeCloseTo(1, 1)
    expect(square.tileH).toBe(wide.tileH) // the same height for both: nothing moves between cards
  })

  test('the whole sponsor card is one link: a click anywhere on it opens the sponsor', async ({ page, context }) => {
    await open(page, SIZES[0], 'light')
    await runFor(page, 10_100)
    const box = (await page.locator(`${PANEL} [data-slot="sponsor-card"]:visible`).boundingBox())!
    // The page refuses every outside address, so the new tab's request is read, not its page.
    const asked = context.waitForEvent('request', (r) => r.url().includes('example.org/sponsor-one'))
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2 - 20)
    expect((await asked).url()).toBe('https://example.org/sponsor-one')
  })

  test('the keyboard: Pause and the tabs in order, arrow keys pick a card, focus holds the rotation, only the showing card is reachable', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    const region = page.getByRole('region', { name: 'Next event and sponsors' })
    await expect(region).toHaveAttribute('aria-roledescription', 'carousel')
    const live = () => page.locator('[data-slot="panel-cards"]').getAttribute('aria-live')
    expect(await live()).toBe('off')

    // Walk the tab order from the panel's first control to its last, noting each stop.
    await page.locator(`${PANEL} a`).first().focus()
    const stops: string[] = []
    for (let i = 0; i < 6; i++) {
      stops.push(await page.evaluate(() => (document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? '').trim().replace(/\s+/g, ' ')))
      await page.keyboard.press('Tab')
      if (!(await page.evaluate((panel) => !!document.activeElement?.closest(panel), PANEL))) break
    }
    expect(stops.slice(0, 2).join('|')).toMatch(/^See the event.*\|All \d+ events/)
    expect(stops).toContain('Pause')
    expect(stops.filter((s) => s.startsWith('1 of 3'))).toHaveLength(1)
    expect(stops.some((s) => s.startsWith('2 of 3'))).toBe(false) // a tab that is not showing is not a tab stop
    expect(stops.some((s) => s.startsWith('Visit Sample'))).toBe(false) // nor is the hidden sponsor card's link

    // Focus in the panel holds the rotation, and the region is announced politely.
    await page.getByRole('button', { name: 'Pause' }).focus()
    await runFor(page, 30_000)
    expect(await showing(page)).toBe('event')
    expect(await live()).toBe('polite')

    // Arrow keys pick a card; the pick stops the rotation and Play starts it again.
    await page.getByRole('tab', { name: /^1 of 3/ }).focus()
    await page.keyboard.press('ArrowRight')
    expect(await showing(page)).toBe('sponsor')
    await expect(page.getByRole('tab', { name: /^2 of 3/ })).toBeFocused()
    await page.keyboard.press('End')
    await expect(page.getByRole('tab', { name: /^3 of 3/ })).toHaveAttribute('aria-selected', 'true')
    await page.keyboard.press('Home')
    expect(await showing(page)).toBe('event')
    await expect(page.getByRole('button', { name: 'Play' })).toBeVisible()
    await runFor(page, 60_000)
    expect(await showing(page)).toBe('event')

    // On a sponsor card the sponsor's link is reachable.
    await page.keyboard.press('ArrowRight')
    await expect(page.getByRole('link', { name: /^Visit Sample Sponsor One/ })).toBeVisible()
    await page.getByRole('link', { name: /^Visit Sample Sponsor One/ }).focus()
    await expect(page.getByRole('link', { name: /^Visit Sample Sponsor One/ })).toBeFocused()
  })

  test('holds while the pointer is over the panel', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    await page.locator(PANEL).hover()
    await runFor(page, 40_000)
    expect(await showing(page)).toBe('event')
    await page.mouse.move(5, 5)
    await runFor(page, 10_100)
    expect(await showing(page)).toBe('sponsor')
  })

  for (const size of SIZES) for (const scheme of SCHEMES) {
    test(`${size.width} wide, ${scheme}, less motion: a still sponsor card, tabs, no Pause, nothing moves, axe`, async ({ page }, testInfo) => {
      await open(page, size, scheme, { reduced: true })
      expect(await showing(page)).toBe('sponsor')
      await expect(page.locator(`${PANEL} [data-slot="sponsor-card"]:visible`).getByText('Sample Sponsor One', { exact: true })).toBeVisible()
      await expect(page.getByRole('tablist')).toHaveCount(1)
      await expect(page.locator(`${PANEL} button`).filter({ hasText: /^(Pause|Play)$/ })).toHaveCount(0)
      await expect(page.locator('[data-slot="sponsor-thanks"]')).toHaveCount(0)
      const link = page.getByRole('link', { name: 'Visit Sample Sponsor One (opens in a new tab)' })
      await expect(link).toHaveAttribute('target', '_blank')
      await expect(link).toHaveAttribute('rel', 'sponsored noopener noreferrer')
      const before = await page.locator(PANEL).innerHTML()
      await runFor(page, 60_000)
      expect(await page.locator(PANEL).innerHTML()).toBe(before)
      const found = await axe(page)
      await testInfo.attach(`axe-reduced-${size.width}-${scheme}.json`, { body: JSON.stringify(found, null, 2), contentType: 'application/json' })
      expect(found).toEqual([])
      const small = (await targets(page)).filter((t) => t.height < 44 || t.width < 44)
      expect(small, `controls under 44 pixels: ${JSON.stringify(small)}`).toEqual([])
      // The event card can still be chosen by hand, and then nothing else moves it.
      await page.getByRole('tab', { name: /^1 of 3/ }).click()
      expect(await showing(page)).toBe('event')
      await runFor(page, 60_000)
      expect(await showing(page)).toBe('event')
    })
  }

  test('random order on: the visitor sees the shuffled order (the fixture draws with 0, which turns [One, Two] into [Two, One]), each sponsor once, event first', async ({ page }) => {
    await open(page, SIZES[0], 'light', { random: true })
    const names = async () => page.getByRole('tab').evaluateAll((tabs) => tabs.map((t) => t.getAttribute('aria-label')))
    expect(await names()).toEqual(['1 of 3: the next event', '2 of 3: sponsor Sample Sponsor Two', '3 of 3: official sponsor Sample Sponsor One'])
    expect(await showing(page)).toBe('event')
    await runFor(page, 10_100)
    await expect(page.locator(`${PANEL} [data-slot="sponsor-card"]:visible`).getByText('Sample Sponsor Two', { exact: true })).toBeVisible()
    await runFor(page, 6_100)
    await expect(page.locator(`${PANEL} [data-slot="sponsor-card"]:visible`).getByText('Sample Sponsor One', { exact: true })).toBeVisible()
    await runFor(page, 6_100)
    expect(await showing(page)).toBe('event')
    // A re-draw (a resize) does not shuffle again.
    await page.setViewportSize(SIZES[1])
    expect(await names()).toEqual(['1 of 3: the next event', '2 of 3: sponsor Sample Sponsor Two', '3 of 3: official sponsor Sample Sponsor One'])
  })

  test('random order off: the ranked order', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    expect(await page.getByRole('tab').evaluateAll((tabs) => tabs.map((t) => t.getAttribute('aria-label')))).toEqual(['1 of 3: the next event', '2 of 3: official sponsor Sample Sponsor One', '3 of 3: sponsor Sample Sponsor Two'])
  })

  test('random order on with less motion: still, one sponsor of the shuffled list, the tabs in the shuffled order, axe', async ({ page }) => {
    await open(page, SIZES[0], 'light', { reduced: true, random: true })
    expect(await showing(page)).toBe('sponsor')
    await expect(page.locator(`${PANEL} [data-slot="sponsor-card"]:visible`).getByText('Sample Sponsor Two', { exact: true })).toBeVisible()
    await runFor(page, 60_000)
    await expect(page.locator(`${PANEL} [data-slot="sponsor-card"]:visible`).getByText('Sample Sponsor Two', { exact: true })).toBeVisible()
    expect(await axe(page)).toEqual([])
  })

  test('the panel with no sponsor is the panel as it was: no region, no controls', async ({ page }) => {
    await open(page, SIZES[0], 'light', { fixture: 'home-top' })
    await expect(page.getByRole('region', { name: 'Next event and sponsors' })).toHaveCount(0)
    await expect(page.getByRole('tablist')).toHaveCount(0)
    await expect(page.locator('[data-slot="sponsor-thanks"]')).toHaveCount(0)
  })

  test('pictures for review (only when SPONSOR_SHOTS names a folder)', async ({ page }) => {
    const dir = process.env.SPONSOR_SHOTS
    test.skip(!dir, 'set SPONSOR_SHOTS to a folder to write the pictures')
    // A taller window than the usual 844, so the phone's fixed bottom bar sits below the section and covers none of it.
    for (const size of SIZES.map((s) => ({ width: s.width, height: 1100 }))) {
      const shot = (name: string) => page.locator('[data-slot="home-top"]').screenshot({ path: `${dir}/home-top-${size.width}-light-${name}.png` })
      await open(page, size, 'light')
      await shot('1-event')
      await runFor(page, 10_100)
      await shot('2-sponsor-wide-logo')
      await runFor(page, 6_100)
      await shot('3-sponsor-square-logo')
      await open(page, size, 'light', { reduced: true })
      await shot('4-reduced-motion')
    }
  })
})
