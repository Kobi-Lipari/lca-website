// test/a11y/champions-board.spec.ts
//
// State champions as a page of its own (championsPage), as the live site ships it. The accessibility builds keep it off
// unless a build names it (A11Y_UNLESS_NAMED in src/lib/features.ts), so this spec serves the build's own switches file
// with it on. At 390 and 1280 pixels, light and dark: the reigning champion's feature, the picture wall and the plaques
// are drawn, no first title is announced, axe finds nothing under the WCAG 2.0, 2.1 and 2.2 A and AA rules, and nothing
// scrolls sideways. The records are made up and answered in the browser.
//
// Reads only.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, openDrawn, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

async function turnOn(page: Page): Promise<void> {
  await page.route((url) => /\/assets\/features-[^/]+\.js$/.test(url.pathname), async (route) => {
    const response = await route.fetch()
    const body = await response.text()
    const found = body.split('championsPage:!1').length - 1
    if (found !== 1) throw new Error(`expected championsPage:!1 once in the switches file, found it ${found} times`)
    await route.fulfill({ response, body: body.replace('championsPage:!1', 'championsPage:!0') })
  })
}

const win = (id: string, year: number, champion: string, photo: string | null, kind = 'state', title = 'Louisiana State Champion') => ({
  id, year, title, champion, notes: null, tournament_id: null, tournament_name: null, kind, photo_url: photo, results_id: null,
})
/** A photograph the site itself holds. */
const PHOTO = '/champions/photos/state-1923-carlos-torre-repetto.jpg'
const OTHER = '/champions/photos/state-1956-irene-vines.jpg'
const CHAMPIONS = [
  win('a', 2026, 'Fixture Reigning', PHOTO),
  win('b', 2025, 'Fixture Earlier', OTHER),
  win('c', 2019, 'Fixture Earlier', null),
  win('d', 2025, 'Fixture Student', null, 'scholastic', 'High School'),
]

test.use({ reducedMotion: 'reduce' })

for (const colorScheme of ['light', 'dark'] as const) {
  for (const width of [390, 1280]) {
    test.describe(`State champions on, ${colorScheme} at ${width}`, () => {
      test.use({ colorScheme, viewport: { width, height: 900 } })

      test('the feature, the pictures and the plaques', async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== 'a11y-on', 'read on the a11y-on build, which draws the new look')
        test.setTimeout(60_000)
        await turnOn(page)
        await page.route((url) => url.pathname === '/api/champions', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ champions: CHAMPIONS, upcoming: [] }) }))
        await openDrawn(page, '/champions', [page.locator('[data-slot="champion-feature"]'), page.locator('[data-slot="picture-wall"]').first(), page.locator('[data-slot="plaque"]').first()])
        await expect(page.locator('[data-slot="champion-feature"]')).toContainText('Fixture Reigning')
        await expect(page.locator('main')).not.toContainText(/first (state )?title/i)
        await expect(page.locator('[data-slot="about-strip"]')).toHaveCount(0)
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 'sideways scroll').toBeLessThanOrEqual(0)
        const { violations } = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
        expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.map(String).join(' ')}`))).toEqual([])
      })
    })
  }
}
