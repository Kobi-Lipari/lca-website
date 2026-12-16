// test/a11y/live-fonts.spec.ts
//
// WS07 criterion 18 on the a11y-live build: the live type (Barlow and Barlow
// Condensed) is fetched on live pages only and never by `/`, and the pairings
// and standings pages settle with a layout shift under 0.1 across the font swap.
import type { Page } from '@playwright/test'
import { expect, openDrawn, test } from './support'

const LIVE = 'a11y-live'
const live = (url: string) => /barlow/i.test(url)

test.use({ reducedMotion: 'reduce' })

test('the home page loads no live font file', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== LIVE, 'the live pages are on the a11y-live build only')
  const seen: string[] = []
  page.on('request', (r) => { if (live(r.url())) seen.push(r.url()) })
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  expect(seen).toEqual([])
})

for (const route of ['/tournaments/fx-t-done/pairings', '/tournaments/fx-t-done/standings']) {
  test(`${route}: live type loads here, and the layout shift stays under 0.1`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== LIVE, 'the live pages are on the a11y-live build only')
    await page.addInitScript(() => {
      try { window.localStorage.setItem('lca.live.night', 'on') } catch { /* blocked */ }
      ;(window as unknown as { __cls: number }).__cls = 0
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as Array<PerformanceEntry & { value: number; hadRecentInput: boolean }>) {
          if (!e.hadRecentInput) (window as unknown as { __cls: number }).__cls += e.value
        }
      }).observe({ type: 'layout-shift', buffered: true })
    })
    const fonts: string[] = []
    page.on('request', (r) => { if (live(r.url())) fonts.push(r.url()) })
    const heading = (p: Page) => p.locator('main').getByRole('heading', { level: 1 }).first()
    await openDrawn(page, route, [heading(page)])
    await page.waitForLoadState('networkidle')
    expect(fonts.length, 'the live type is fetched on a live page').toBeGreaterThan(0)
    const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls)
    expect(cls).toBeLessThan(0.1)
  })
}
