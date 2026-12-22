// test/a11y/shared-look.spec.ts
//
// The look and feel review's shared changes with their four switches on (quietHeader, goldForAction, loadingShapes and
// centeredForms), which ship off: the switches file of the a11y-on build is served with the four turned on, and the
// pages they change most are read at 390 and 1280 pixels, light and dark:
//
// - axe finds nothing under the WCAG 2.0, 2.1 and 2.2 A and AA rules, colour contrast and target size among them
// - the page header has no logo plate, the footer has the full logo at a size it can be read at, and the page does not scroll sideways
// - Suggest a club and Contact carry the "What happens next" panel, and Log in one h1 and no page header
//
// Reads only.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, openDrawn, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const SWITCHES = ['quietHeader', 'goldForAction', 'loadingShapes', 'centeredForms']
const PAGES = ['/tournaments', '/clubs', '/clubs/suggest', '/contact', '/login', '/membership', '/about', '/news'] as const

/** Serves the build's switches file with the four turned on. Each ships off, so the file must hold each off exactly once. */
async function turnOn(page: Page): Promise<void> {
  await page.route((url) => /\/assets\/features-[^/]+\.js$/.test(url.pathname), async (route) => {
    const response = await route.fetch()
    let body = await response.text()
    for (const name of SWITCHES) {
      const found = body.split(`${name}:!1`).length - 1
      if (found !== 1) throw new Error(`expected ${name}:!1 once in the switches file, found it ${found} times`)
      body = body.replace(`${name}:!1`, `${name}:!0`)
    }
    await route.fulfill({ response, body })
  })
}

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [390, 1280]) {
    test(`the shared look, ${scheme} at ${width}: axe finds nothing, no logo plate, nothing past the window`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'a11y-on', 'the four switches belong to the new look, which a11y-off turns off')
      test.setTimeout(120_000)
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
      await page.setViewportSize({ width, height: 900 })
      await turnOn(page)
      const found: string[] = []
      for (const route of PAGES) {
        await openDrawn(page, route, [page.locator('main h1')])
        await expect(page.locator('html[data-quiet-header][data-gold-action][data-loading-shapes]'), route).toHaveCount(1)
        await expect(page.locator('[data-slot="page-seal"]'), `${route}: no logo plate`).toHaveCount(0)
        const logo = page.locator('[data-slot="footer-logo"] img')
        await expect(logo, `${route}: the footer's logo`).toHaveCount(1)
        expect(await logo.evaluate((el) => el.getBoundingClientRect().width), `${route}: the footer's logo`).toBeGreaterThanOrEqual(88)
        if (route === '/about') await expect(page.locator('main [data-slot="lca-logo-mat"] img')).toBeVisible()
        await expect(page.locator('main h1'), `${route}: one h1`).toHaveCount(1)
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${route}: sideways scroll`).toBeLessThanOrEqual(0)
        if (route === '/clubs/suggest' || route === '/contact') await expect(page.locator('[data-slot="what-next"]')).toBeVisible()
        if (route === '/login') await expect(page.getByRole('heading', { level: 1 })).toHaveText('Welcome back')
        const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
        for (const v of results.violations) for (const n of v.nodes) found.push(`${route} ${v.id}: ${n.target.map(String).join(' ')} :: ${n.html.replace(/\s+/g, ' ').slice(0, 160)} :: ${(n.failureSummary ?? '').replace(/\s+/g, ' ').slice(0, 220)}`)
      }
      expect(found, found.join('\n')).toEqual([])
    })
  }
}
