// test/a11y/privacy-page.spec.ts
//
// The Privacy page (privacyPage, off in the site and in every accessibility build). This spec serves the build's own switches
// file with it on, as champions-board.spec.ts does. At 320, 390 and 1280 pixels, light and dark: the five sections and the
// footer's link are drawn, axe finds nothing under the WCAG 2.0, 2.1 and 2.2 A and AA rules, and nothing scrolls sideways.
//
// Reads only.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { siteFooter } from './chrome'
import { expect, openDrawn, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

async function turnOn(page: Page): Promise<void> {
  await page.route((url) => /\/assets\/features-[^/]+\.js$/.test(url.pathname), async (route) => {
    const response = await route.fetch()
    const body = await response.text()
    const found = body.split('privacyPage:!1').length - 1
    if (found !== 1) throw new Error(`expected privacyPage:!1 once in the switches file, found it ${found} times`)
    await route.fulfill({ response, body: body.replace('privacyPage:!1', 'privacyPage:!0') })
  })
}

test.use({ reducedMotion: 'reduce' })

for (const colorScheme of ['light', 'dark'] as const) {
  for (const width of [320, 390, 1280]) {
    test.describe(`the Privacy page, ${colorScheme} at ${width}`, () => {
      test.use({ colorScheme, viewport: { width, height: 900 } })

      test('the sections, the footer link and axe', async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== 'a11y-on', 'read on the a11y-on build, which draws the new look')
        await turnOn(page)
        await openDrawn(page, '/privacy', [page.getByRole('heading', { level: 1, name: 'Privacy' }), page.getByRole('heading', { level: 2, name: 'Your choices' })])
        await expect(page.locator('main h2')).toHaveCount(5)
        await expect(siteFooter(page).locator('a[href="/privacy"]')).toHaveCount(1)
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 'sideways scroll').toBeLessThanOrEqual(0)
        const { violations } = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
        expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.map(String).join(' ')}`))).toEqual([])
      })
    })
  }
}
