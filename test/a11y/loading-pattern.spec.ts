// test/a11y/loading-pattern.spec.ts
//
// One wait pattern for Champions (Clubs has its own spec, clubs-loading.spec.ts,
// on the clubs build): with the answer held back the page's header is already
// drawn (one h1), the places of the controls and the rows are quiet blocks that
// a screen reader does not read, one status line says "Loading champions…",
// nothing is a small target, and axe finds nothing; when the answer comes the
// blocks go, the header stays where it was, and the page shows its list. Run on
// both builds: a11y-on draws the About tab, a11y-off the honor roll. At 1280
// and 390, light and dark.
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [1280, 390] as const) {
    test.describe(`${scheme}, ${width}`, () => {
      test.use({ colorScheme: scheme })
      test(`champions while the list loads draws its header and rows at once, and keeps the header still`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 })
        let release: () => void = () => {}
        const held = new Promise<void>((done) => { release = done })
        await page.route('**/api/champions*', async (route) => {
          await held
          await route.fallback()
        })
        await page.goto('/champions')
        const h1 = page.getByRole('heading', { level: 1 })
        await expect(h1).toHaveCount(1)
        await expect(page.getByRole('status').filter({ hasText: 'Loading champions…' })).toHaveCount(1)
        await expect(page.locator('[data-loading-rows] > li')).toHaveCount(8)
        await expect(page.getByText('Loading…', { exact: true })).toHaveCount(0)
        // The blocks are not in the reading order, and the reduced-motion rule has nothing to remove: they never move.
        await expect(page.locator('[data-loading-rows]')).toHaveAttribute('aria-hidden', 'true')
        const before = await h1.boundingBox()
        const hero = await page.locator('main section, main > div').first().boundingBox()
        expect(before).not.toBeNull()
        expect(hero).not.toBeNull()
        const results = await new AxeBuilder({ page }).include('main').withTags(AXE_TAGS).analyze()
        expect(results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} at ${n.target.map(String).join(' ')}`))).toEqual([])
        release()
        await expect(page.locator('[data-loading-block]')).toHaveCount(0)
        const after = await h1.boundingBox()
        expect(Math.round(after!.y), 'the h1 does not move when the list arrives').toBe(Math.round(before!.y))
        expect(Math.round(after!.height)).toBe(Math.round(before!.height))
      })
    })
  }
}
