// test/a11y/all-switches-on.spec.ts
//
// The look and feel review's ten switches read together, as the live site ships them: calmSurfaces, eventRegister,
// scoreboard, quietHeader, goldForAction, loadingShapes, centeredForms, clubProfile, clubCards and clubsOwnMap. Each was read
// on its own when it was built; here they are on at once. The accessibility builds keep the ten off unless a build names them
// (A11Y_UNLESS_NAMED in src/lib/features.ts), so the older specs read the pages they were written for, and this spec serves
// the build's own switches file with all ten turned on. At 390 and 1280 pixels, light and dark: axe finds nothing under the
// WCAG 2.0, 2.1 and 2.2 A and AA rules, and nothing scrolls sideways, on the Tournaments page, an event page, its standings,
// Membership, Contact and About (the a11y-on build). test/a11y/clubs-all-switches-on.spec.ts reads the club pages the same way.
//
// Reads only.
import AxeBuilder from '@axe-core/playwright'
import type { Locator, Page } from '@playwright/test'
import { expect, openDrawn, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const TEN = ['calmSurfaces', 'eventRegister', 'scoreboard', 'quietHeader', 'goldForAction', 'loadingShapes', 'centeredForms', 'clubProfile', 'clubCards', 'clubsOwnMap'] as const

/** Serves the build's switches file with the ten turned on. The accessibility builds hold each off exactly once. */
async function turnOn(page: Page): Promise<void> {
  await page.route((url) => /\/assets\/features-[^/]+\.js$/.test(url.pathname), async (route) => {
    const response = await route.fetch()
    let body = await response.text()
    for (const name of TEN) {
      const found = body.split(`${name}:!1`).length - 1
      if (found !== 1) throw new Error(`expected ${name}:!1 once in the switches file, found it ${found} times`)
      body = body.replace(`${name}:!1`, `${name}:!0`)
    }
    await route.fulfill({ response, body })
  })
}

async function read(page: Page, what: string, found: string[]): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${what}: sideways scroll`).toBeLessThanOrEqual(0)
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  for (const v of results.violations) for (const n of v.nodes) found.push(`${what} ${v.id}: ${n.target.map(String).join(' ')} :: ${n.html.replace(/\s+/g, ' ').slice(0, 160)} :: ${(n.failureSummary ?? '').replace(/\s+/g, ' ').slice(0, 220)}`)
}

const PAGES: readonly { route: string; heading: (page: Page) => Locator }[] = [
  { route: '/tournaments', heading: page => page.locator('main h1') },
  { route: '/tournaments/fx-t-open', heading: page => page.getByRole('heading', { level: 1, name: 'Fixture Fall Open' }) },
  { route: '/tournaments/fx-t-done/pairings', heading: page => page.getByRole('heading', { name: 'Final standings' }) },
  { route: '/membership', heading: page => page.locator('main h1') },
  { route: '/contact', heading: page => page.locator('main h1') },
  { route: '/about', heading: page => page.locator('main h1') },
]

test.use({ reducedMotion: 'reduce' })

for (const colorScheme of ['light', 'dark'] as const) {
  for (const width of [390, 1280]) {
    test.describe(`all ten on, ${colorScheme} at ${width}`, () => {
      test.use({ colorScheme, viewport: { width, height: 900 } })

      test('the Tournaments page, an event page, its standings, Membership, Contact and About', async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== 'a11y-on', 'read on the a11y-on build, which draws the new look')
        test.setTimeout(120_000)
        await turnOn(page)
        const found: string[] = []
        for (const { route, heading } of PAGES) {
          await openDrawn(page, route, [heading(page)])
          await expect(page.locator('html[data-calm-surfaces][data-quiet-header][data-gold-action][data-loading-shapes]'), route).toHaveCount(1)
          await read(page, route, found)
        }
        expect(found, found.join('\n')).toEqual([])
      })
    })
  }
}
