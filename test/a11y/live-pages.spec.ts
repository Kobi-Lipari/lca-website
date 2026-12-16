// test/a11y/live-pages.spec.ts
//
// WS07 criteria 11, 19 and 20, on the a11y-live build (a11y-on's switches and
// newLive): axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules finds nothing on
// the pairings, standings, hall TV and print pages of the seeded finished
// event, in the light, dark and live looks, at 1440 and 390 pixels wide.
//
// The looks: light is the base look on a light device (Night off), dark the
// base look on a dark device (Night off), and live the live look (Night on,
// the default; the hall TV is always live). Night is a device preference kept
// in local storage, set before the page loads. Also checked: the 44 pixel
// targets of the controls, one "Aa" text size menu with three sizes and no
// A / A+ / A++ row, and no em or en dash in the words of any page.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, openDrawn, test } from './support'

const LIVE = 'a11y-live'
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const WIDTHS = [1440, 390] as const
const EVENT = '/tournaments/fx-t-done'

const PAGES = [
  { route: `${EVENT}/pairings`, name: 'pairings' },
  { route: `${EVENT}/standings`, name: 'standings' },
  { route: `${EVENT}/tv`, name: 'hall TV', alwaysLive: true },
  { route: `${EVENT}/print`, name: 'print kit' },
] as const

const LOOKS = [
  { name: 'light', scheme: 'light', night: 'off' },
  { name: 'dark', scheme: 'dark', night: 'off' },
  { name: 'live', scheme: 'light', night: 'on' },
] as const

test.use({ reducedMotion: 'reduce' })

const heading = (page: Page) => page.locator('main').getByRole('heading', { level: 1 }).first()

for (const p of PAGES) {
  for (const look of LOOKS) {
    test(`${p.name}, ${look.name}, at 1440 and 390 pixels`, async ({ page, external }, testInfo) => {
      test.skip(testInfo.project.name !== LIVE, 'the live pages are on the a11y-live build only')
      test.skip('alwaysLive' in p && look.night === 'off', 'the hall TV is always in the live look')
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      await page.emulateMedia({ colorScheme: look.scheme })
      await page.addInitScript((night) => { try { window.localStorage.setItem('lca.live.night', night) } catch { /* blocked */ } }, look.night)
      const findings: string[] = []
      // The hall TV is a wall screen, read at 1080p; the phone width is read for the other pages.
      for (const width of 'alwaysLive' in p ? ([1440] as const) : WIDTHS) {
        await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
        await openDrawn(page, p.route, [heading(page)])
        await expect(page.locator('main')).toContainText(/Open|Round|Standings|Pairings|Hall|Poster|Fixture/)
        const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
        for (const v of results.violations) for (const n of v.nodes) findings.push(`${width}px ${v.id} (${v.impact}) at ${n.target.join(' ')}`)
        const words = (await page.locator('main').innerText())
        expect(words, `${p.name} at ${width}px writes an em or en dash`).not.toMatch(/[–—]/)
      }
      expect(findings, findings.join('\n')).toEqual([])
      expect(errors).toEqual([])
      expect(external).toEqual([])
    })
  }
}

for (const route of [`${EVENT}/pairings`, `${EVENT}/standings`]) {
  test(`${route}: one Aa menu with three sizes, 44 pixel controls, no A+ row`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== LIVE, 'the live pages are on the a11y-live build only')
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 })
      await openDrawn(page, route, [heading(page)])
      const menu = page.getByTestId('text-size-menu')
      await expect(menu).toHaveCount(1)
      await expect(page.getByRole('button', { name: /^A\+{1,2}$/ })).toHaveCount(0)
      const button = menu.getByRole('button')
      const box = await button.boundingBox()
      expect(box!.width).toBeGreaterThanOrEqual(44)
      expect(box!.height).toBeGreaterThanOrEqual(44)
      await button.click()
      await expect(menu.getByRole('radio')).toHaveCount(3)
      await menu.getByRole('radio', { name: 'Large' }).click()
      await page.reload()
      await openDrawn(page, route, [heading(page)])
      await page.getByTestId('text-size-menu').getByRole('button').click()
      await expect(page.getByTestId('text-size-menu').getByRole('radio', { name: 'Large' })).toBeChecked()
      await page.evaluate(() => window.localStorage.removeItem('lca.live.textSize'))
      for (const name of ['Refresh', 'Night']) {
        const control = page.getByRole('button', { name: new RegExp(`^${name}`) }).first()
        const b = await control.boundingBox()
        expect(b!.height, `${name} is at least 44 pixels high`).toBeGreaterThanOrEqual(44)
      }
    }
  })
}
