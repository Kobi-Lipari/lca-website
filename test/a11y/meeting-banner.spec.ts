// test/a11y/meeting-banner.spec.ts
//
// The annual meeting's site-wide banner (GET /api/announcement answers it from the meeting's saved details, as the
// stand-in here does with made-up words), in light and in dark, at 390 and 1280 pixels, on both public builds:
// - the banner reads as a gold bar with the meeting's words and a Join link that opens the meeting's link in a new tab;
// - nothing for axe (WCAG 2.0, 2.1 and 2.2 A and AA) on the State champions page with the banner up;
// - its dismiss button is named, and a press takes the banner away for the rest of the visit;
// - the page does not scroll sideways, and no script error is thrown.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, openDrawn, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const BANNER = {
  id: 'meeting-banner',
  message: 'Annual business meeting: Sunday, September 5, 4:30 PM Central.',
  linkUrl: 'https://example.zoom.us/my/lcasample',
  linkLabel: 'Join the meeting',
  tone: 'gold',
  size: 'default',
}

async function answer(page: Page) {
  await page.route('**/api/announcement', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ announcements: [BANNER] }) }))
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`${scheme} mode`, () => {
    test.use({ colorScheme: scheme, reducedMotion: 'reduce' })

    for (const width of [390, 1280]) {
      test(`the meeting banner at ${width}: its Join link, nothing for axe, dismissed for the visit`, async ({ page, external }, testInfo) => {
        test.skip(scheme === 'dark' && testInfo.project.name !== 'a11y-on', 'only the a11y-on build has dark mode')
        const errors: string[] = []
        page.on('pageerror', (e) => errors.push(e.message))
        await answer(page)
        await page.setViewportSize({ width, height: 844 })
        await openDrawn(page, '/champions', [page.getByRole('heading', { level: 1 }).first()])
        const join = page.getByRole('link', { name: 'Join the meeting' })
        await expect(join).toBeVisible()
        await expect(join).toHaveAttribute('href', BANNER.linkUrl)
        await expect(join).toHaveAttribute('target', '_blank')
        await expect(join).toHaveAttribute('rel', /noopener/)
        await page.evaluate(() => document.fonts.ready)

        const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
        const found = results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} (${v.impact ?? 'none'}) at ${n.target.map(String).join(' ')}`))
        expect(found, 'axe findings').toEqual([])
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)

        // The dismiss button is at least 44 by 44 pixels to press, and takes the banner away.
        const dismiss = page.getByRole('button', { name: 'Dismiss: Join the meeting' })
        const box = (await dismiss.boundingBox())!
        expect(box.width, 'dismiss width').toBeGreaterThanOrEqual(44)
        expect(box.height, 'dismiss height').toBeGreaterThanOrEqual(44)
        await dismiss.click()
        await expect(join).toHaveCount(0)
        await page.reload()
        await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
        await expect(join).toHaveCount(0)
        expect(errors).toEqual([])
        expect(external, 'requests to another host').toEqual([])
      })
    }
  })
}
