// test/a11y/clubs-loading.spec.ts
//
// One wait pattern for Clubs, on the clubs build (the a11y-clubs project): with
// the list held back the page's header is already drawn (one h1, the title in
// the navy page header), the places of the controls and the first cards are
// quiet blocks hidden from a screen reader, one status line says "Loading the
// clubs...", and axe finds nothing; when the list comes the blocks go and the
// header's title does not move. At 1280 and 390, light and dark.
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from './support'
import { A11Y_CLUBS_VARIANT } from './global-setup'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

// Playwright reads the first argument's pattern, so it stays an (empty) destructuring.
// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== A11Y_CLUBS_VARIANT.name, 'the new Clubs directory is on the clubs build')
})

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [1280, 390] as const) {
    test.describe(`${scheme}, ${width}`, () => {
      test.use({ colorScheme: scheme })
      test('clubs while the list loads draws its header, control places and cards at once, and the header stays still', async ({ page }) => {
        await page.setViewportSize({ width, height: 844 })
        let release: () => void = () => {}
        const held = new Promise<void>((done) => { release = done })
        await page.route('**/api/clubs', async (route) => {
          await held
          await route.fallback()
        })
        await page.goto('/clubs')
        const h1 = page.getByRole('heading', { level: 1, name: 'Chess clubs in Louisiana' })
        await expect(h1).toHaveCount(1)
        await expect(page.getByRole('status')).toHaveText('Loading the clubs...')
        expect(await page.locator('[data-loading-block]').count()).toBeGreaterThanOrEqual(8)
        await expect(page.locator('[data-loading-rows]')).toHaveAttribute('aria-hidden', 'true')
        const before = await h1.boundingBox()
        expect(before).not.toBeNull()
        const results = await new AxeBuilder({ page }).include('main').withTags(AXE_TAGS).analyze()
        expect(results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} at ${n.target.map(String).join(' ')}`))).toEqual([])
        release()
        await expect(page.locator('[data-loading-block]')).toHaveCount(0, { timeout: 15_000 })
        await expect(page.locator('ul[data-cards]')).toBeVisible()
        const after = await page.getByRole('heading', { level: 1, name: 'Chess clubs in Louisiana' }).boundingBox()
        expect(Math.round(after!.y), 'the title does not move when the list arrives').toBe(Math.round(before!.y))
      })
    })
  }
}
