// test/a11y/news-pages.spec.ts
//
// The News page and the results index with newNews on (WS10), read on the a11y-news build alone (the a11y-on build's
// switches and newNews; test/a11y/global-setup.ts), in light and in dark, at 1280 and 390 pixels wide:
//
// - /news and /results pass axe at WCAG 2.2 AA after the page is used, not only as it first draws: a category chip
//   pressed, the From switch changed, a year browsed. The matrix (test/a11y/scopes.spec.ts) reads the pages as they
//   first draw in every look.
// - The filters live in the address (the chip pressed, the From switch and the year), a chip says it is on to a screen
//   reader, and a reload draws the same page.
// - The page asks no host but the local server for anything, and no Facebook script or frame is drawn: the links
//   to Facebook are links, not requests.
// - No picture moves the page when it arrives: with every picture of Latest held back, then let through, the layout
//   shift API reads under 0.1 (the pictures hold their box from the start).
// - No sideways scroll at 320 pixels.
// Reads only. The pictures' answers are made up in the browser; the seeded rows are scripts/seed/fixtures.sql's.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, openDrawn, test } from './support'

const NEWS = 'a11y-news'
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

async function clean(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  const found = results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} (${v.impact ?? '?'}) at ${n.target.map(String).join(' ')}: ${n.failureSummary?.split('\n')[1]?.trim() ?? ''}`))
  expect(found, `${label}: axe`).toEqual([])
}

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })

test.use({ reducedMotion: 'reduce' })

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [1280, 390]) {
    test(`/news in ${scheme} at ${width}: axe after a chip, the From switch and a year are used; the filters are in the address`, async ({ page, external }, testInfo) => {
      test.skip(testInfo.project.name !== NEWS, 'the News page draws on the a11y-news build only')
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      await page.emulateMedia({ colorScheme: scheme })
      await page.setViewportSize({ width, height: 900 })
      await openDrawn(page, '/news', [heading(page, 'News'), page.locator('main').getByText('Fixture notice: the annual meeting moves online').first()])
      await clean(page, 'first draw')

      // The chips: the seeded stories carry the categories board and results; a chip writes the address and says it is on.
      const results = page.getByRole('group', { name: 'Category' }).getByRole('button', { name: /^Results/ })
      await results.click()
      await expect(page).toHaveURL(/[?&]category=results(?:&|$)/)
      await expect(results).toHaveAttribute('aria-pressed', 'true')
      await expect(page.locator('main').getByText('Fixture Summer Championship recap').first()).toBeVisible()
      await clean(page, 'a category chip on')

      const facebook = page.getByRole('group', { name: 'From' }).getByRole('button', { name: /^Facebook/ })
      await facebook.click()
      await expect(page).toHaveURL(/[?&]source=facebook(?:&|$)/)
      await expect(facebook).toHaveAttribute('aria-pressed', 'true')
      await clean(page, 'the From switch on Facebook')

      // A reload draws the same filters from the address.
      await page.reload()
      await expect(page.getByRole('group', { name: 'Category' }).getByRole('button', { name: /^Results/ })).toHaveAttribute('aria-pressed', 'true')
      await expect(page.getByRole('group', { name: 'From' }).getByRole('button', { name: /^Facebook/ })).toHaveAttribute('aria-pressed', 'true')

      // Browse by year.
      await page.getByRole('navigation', { name: 'Browse by year' }).getByRole('link').first().click()
      await expect(page).toHaveURL(/[?&]year=\d{4}(?:&|$)/)
      await expect(page.getByRole('heading', { level: 2, name: 'Latest' })).toBeVisible()
      await clean(page, 'a year browsed')

      expect(errors, 'script errors on the page').toEqual([])
      expect(external, 'requests to hosts other than the local server').toEqual([])
    })

    test(`/results in ${scheme} at ${width}: axe after a year and the State championship chip are used`, async ({ page, external }, testInfo) => {
      test.skip(testInfo.project.name !== NEWS, 'the results index draws on the a11y-news build only')
      await page.emulateMedia({ colorScheme: scheme })
      await page.setViewportSize({ width, height: 900 })
      await openDrawn(page, '/results', [heading(page, 'Results'), page.locator('main').getByText('Fixture Summer Championship').first()])
      await clean(page, 'first draw')
      const only = page.getByRole('button', { name: 'State championship only' })
      await only.click()
      await expect(page).toHaveURL(/[?&]type=championship(?:&|$)/)
      await expect(only).toHaveAttribute('aria-pressed', 'true')
      await expect(page.getByText('No State championship results for this year yet.').or(page.locator('main').getByText('Fixture Summer Championship').first())).toBeVisible()
      await clean(page, 'the State championship chip on')
      expect(external, 'requests to hosts other than the local server').toEqual([])
    })
  }
}

test('/news draws no Facebook script or frame, and links to Facebook as links', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== NEWS, 'the News page draws on the a11y-news build only')
  const hosts: string[] = []
  page.on('request', (r) => hosts.push(new URL(r.url()).hostname))
  await openDrawn(page, '/news', [heading(page, 'News'), page.locator('main').getByText('Fixture Facebook post: open tonight.').first()])
  expect(await page.locator('iframe, script[src*="facebook"], script[src*="fbcdn"]').count()).toBe(0)
  expect(hosts.filter((h) => /facebook|fbcdn|fb\.com/.test(h))).toEqual([])
  const mark = page.locator('main').getByRole('link', { name: 'From our Facebook page ↗' })
  expect(await mark.count()).toBeGreaterThanOrEqual(2)
  for (const href of await mark.evaluateAll((els) => els.map((e) => e.getAttribute('href')))) expect(href).toMatch(/^https:\/\/(www\.facebook\.com|example\.org)\//)
  await expect(page.getByRole('link', { name: /Follow on Facebook/ })).toHaveAttribute('href', 'https://www.facebook.com/LouisianaChessAssociation')
  // The unpromoted post links out; the hidden one is not on the page at all.
  await expect(page.locator('main').getByRole('link', { name: /Fixture Facebook post: open tonight\./ })).toHaveAttribute('href', 'https://example.org/fixture/posts/fx-1')
  await expect(page.locator('main').getByText('Fixture hidden Facebook post')).toHaveCount(0)
})

for (const scheme of ['light', 'dark'] as const) {
  test(`/news in ${scheme}: every button and link of the page is 44 pixels high at least, the chips included (their border is 2 pixels in dark mode)`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== NEWS, 'the News page draws on the a11y-news build only')
    await page.emulateMedia({ colorScheme: scheme })
    await page.setViewportSize({ width: 390, height: 900 })
    await openDrawn(page, '/news', [heading(page, 'News'), page.locator('main').getByText('Fixture notice: the annual meeting moves online').first()])
    // Links inside a sentence are as tall as their line; the rest, buttons and links standing alone, are 44 or more.
    const short = await page.locator('main button, main a').evaluateAll((els) => els
      .filter((e) => !e.closest('p') && getComputedStyle(e).display !== 'inline')
      .map((e) => ({ words: (e.textContent ?? '').trim().slice(0, 40), height: Math.round(e.getBoundingClientRect().height) }))
      .filter((e) => e.height > 0 && e.height < 44))
    expect(short, `controls under 44 pixels in ${scheme}`).toEqual([])
  })
}

test('/news at 320 pixels does not scroll sideways', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== NEWS, 'the News page draws on the a11y-news build only')
  for (const route of ['/news', '/results']) {
    await page.setViewportSize({ width: 320, height: 800 })
    await openDrawn(page, route, [page.getByRole('heading', { level: 1 })])
    const wider = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(wider, `${route} at 320 pixels`).toBeLessThanOrEqual(0)
  }
})

// A 1 by 1 picture; the page draws it at the size it was told, so its true size never matters.
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

test('no picture on /news moves the page when it arrives: the layout shift reads under 0.1 with every picture held back and then let through', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== NEWS, 'the News page draws on the a11y-news build only')
  await page.setViewportSize({ width: 390, height: 900 })
  // Three made-up stories with a picture each, so the pictures are the only thing that can move the page.
  const row = (n: number, day: string) => ({ id: `shift-${n}`, slug: `shift-${n}`, title: `Made-up story ${n}`, summary: 'Made-up words.', image_url: `/__shift-${n}.png`, category: 'results', source: 'lca', published_at: day, href: `/news/shift-${n}`, facebook_url: null })
  await page.route('**/api/news*', (route) => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ news: [], latest: { pinned: null, items: [row(1, '2026-10-03'), row(2, '2026-10-02'), row(3, '2026-10-01')], categories: { results: 3, announcements: 0, clubs: 0, scholastic: 0, board: 0 }, sources: { all: 3, facebook: 0, lca: 3 }, years: [2026], next: null }, recent: [], clubs: [] }),
  }))
  const held: Array<() => void> = []
  await page.route('**/__shift-*.png', (route) => new Promise<void>((release) => {
    held.push(() => { void route.fulfill({ status: 200, contentType: 'image/png', body: PIXEL }).then(() => release()) })
  }))
  await page.addInitScript(() => {
    const w = window as unknown as { __cls: number }
    w.__cls = 0
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        const s = e as unknown as { value: number; hadRecentInput: boolean }
        if (!s.hadRecentInput) w.__cls += s.value
      }
    }).observe({ type: 'layout-shift', buffered: true })
  })
  await page.goto('/news')
  await expect(page.getByRole('link', { name: 'Made-up story 1' })).toBeVisible()
  await expect.poll(() => held.length).toBeGreaterThan(0)
  const before = await page.evaluate(() => (window as unknown as { __cls: number }).__cls)
  for (const release of held.splice(0)) release()
  await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
  const after = await page.evaluate(() => (window as unknown as { __cls: number }).__cls)
  await testInfo.attach('news-layout-shift.json', { body: JSON.stringify({ before, after }), contentType: 'application/json' })
  expect(after - before, 'the shift the pictures arriving made').toBeLessThan(0.1)
})
