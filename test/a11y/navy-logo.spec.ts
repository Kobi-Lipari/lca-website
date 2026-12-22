// test/a11y/navy-logo.spec.ts
//
// The full LCA logo's two places with quietHeader on, read on the navy build (the a11y-navy project), the one test build that
// draws the footer the site ships: the switches file is served with quietHeader on, and at 390 and 1280 pixels, light and dark:
//
// - the footer of an inner page has the logo, 88 pixels wide on the phone and 128 on the wide window
// - About LCA has it once in its words, over "Who we are" on the phone and beside it on the wide window, and none in its header
// - neither page scrolls sideways, and axe finds nothing under the WCAG 2.0, 2.1 and 2.2 A and AA rules
//
// Reads only.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, openDrawn, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

/** Serves the build's switches file with quietHeader on, whichever way the site ships it. */
async function quietHeaderOn(page: Page): Promise<void> {
  await page.route((url) => /\/assets\/features-[^/]+\.js$/.test(url.pathname), async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, body: (await response.text()).replaceAll('quietHeader:!1', 'quietHeader:!0') })
  })
}

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [390, 1280]) {
    test(`the full logo in the footer and on About LCA, ${scheme} at ${width}`, async ({ page }) => {
      test.setTimeout(60_000)
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
      await page.setViewportSize({ width, height: 900 })
      await quietHeaderOn(page)
      for (const route of ['/contact', '/about']) {
        await openDrawn(page, route, [page.locator('main h1')])
        await expect(page.locator('html[data-quiet-header]'), route).toHaveCount(1)
        await expect(page.locator('[data-slot="page-seal"]'), route).toHaveCount(0)
        const foot = page.locator('[data-slot="footer-logo"] img')
        await expect(foot, route).toBeVisible()
        expect(Math.round((await foot.boundingBox())!.width), route).toBe(width < 768 ? 88 : 128)
        const inPage = page.locator('main img[data-slot="lca-logo"]')
        await expect(inPage, route).toHaveCount(route === '/about' ? 1 : 0)
        if (route === '/about') {
          const logo = (await inPage.boundingBox())!
          const heading = (await page.getByRole('heading', { name: 'Who we are' }).boundingBox())!
          if (width < 640) expect(logo.y + logo.height).toBeLessThanOrEqual(heading.y)
          else expect(logo.x).toBeGreaterThan(heading.x)
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${route}: sideways scroll`).toBeLessThanOrEqual(0)
        const { violations } = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
        expect(violations.flatMap((v) => v.nodes.map((n) => `${route} ${v.id}: ${n.target.map(String).join(' ')}`))).toEqual([])
      }
    })
  }
}
