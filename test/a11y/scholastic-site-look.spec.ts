// test/a11y/scholastic-site-look.spec.ts
//
// The new Scholastic page in the site's own look, as newScholastic alone would show it: themeScholastic off, with the
// calmer surfaces and the quiet header on, as the live site ships them. The a11y-scholastic build has the Bright
// Scholastic look on, so its switches file is rewritten in the browser. At 390 and 1280 pixels, light and dark: the page
// opens on the site's page header with one h1, each grade band has its tile and its dot, axe finds nothing under the WCAG
// A and AA rules, and nothing scrolls sideways.
//
// Reads only. Every other build skips every test here.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, openDrawn, test } from './support'

const ON = 'a11y-scholastic'
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

async function siteLook(page: Page): Promise<void> {
  // The build's switches are named in one list in the switches file; the look goes, the site's own three come.
  const named = 'newScholastic,themeScholastic'
  await page.route((url) => /\/assets\/features-[^/]+\.js$/.test(url.pathname), async (route) => {
    const response = await route.fetch()
    const body = await response.text()
    const found = body.split(named).length - 1
    if (found !== 1) throw new Error(`expected ${named} once in the switches file, found it ${found} times`)
    await route.fulfill({ response, body: body.replace(named, 'newScholastic,calmSurfaces,quietHeader,loadingShapes') })
  })
}

test.use({ reducedMotion: 'reduce' })

for (const colorScheme of ['light', 'dark'] as const) {
  for (const width of [390, 1280]) {
    test(`${colorScheme} at ${width}: the site's header, the band colours, axe clean, no sideways scroll`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== ON, 'the new Scholastic page is on in the a11y-scholastic build only')
      await page.emulateMedia({ colorScheme })
      await page.setViewportSize({ width, height: 900 })
      await siteLook(page)
      await openDrawn(page, '/scholastic', [page.getByRole('heading', { level: 1, name: 'Scholastic' }), page.locator('main').getByText('Fixture Fall Open').first()])
      await page.evaluate(() => document.fonts.ready)
      await expect(page.locator('main [data-theme="scholastic"]')).toHaveCount(0)
      await expect(page.locator('main section.bg-brand-navy h1')).toHaveText('Scholastic')
      const bands = await page.locator('#first-tournament li[style*="-tile"]').evaluateAll((chips) =>
        chips.map((chip) => [getComputedStyle(chip).backgroundColor, getComputedStyle(chip.querySelector('span[aria-hidden]')!).backgroundColor]))
      expect(bands).toHaveLength(4)
      for (const colours of bands) for (const colour of colours) expect(colour).not.toBe('rgba(0, 0, 0, 0)')
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
      await page.evaluate(() => document.querySelectorAll<HTMLDetailsElement>('main details').forEach((d) => { d.open = true }))
      const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
      expect(results.violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.map(String).join(' ')}`))).toEqual([])
    })
  }
}
