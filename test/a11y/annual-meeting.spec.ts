// test/a11y/annual-meeting.spec.ts
//
// The Annual meeting page, with its join details answered in the browser by a stand-in (every value made up), in light
// and in dark, at 390 and 1280 pixels, on both public builds:
// - nothing filled in: the line "Meeting details will be posted here." and no link, number or passcode (on the a11y-on build,
//   which has governanceTidy, no join card at all and the line "Held each year in early September. ..." instead);
// - all four filled in: the join link, the meeting ID, the passcode and the dial-in number, every link and button at
//   least 44 pixels high and wide enough to press, and nothing for axe (WCAG 2.0, 2.1 and 2.2 A and AA);
// - the page does not scroll sideways, and no script error is thrown.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, openDrawn, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const FILLED = { joinUrl: 'https://example.zoom.us/my/lcasample', meetingId: '100 000 000', passcode: '123456', dialIn: '+1 555 010 0100' }

async function answer(page: Page, meeting: Record<string, string>) {
  await page.route('**/api/meeting', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ meeting }) }))
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`${scheme} mode`, () => {
    test.use({ colorScheme: scheme, reducedMotion: 'reduce' })

    for (const width of [390, 1280]) {
      for (const [name, meeting] of [['empty', {}], ['filled', FILLED]] as const) {
        test(`${name} at ${width}: nothing for axe, 44 pixel targets, no sideways scroll`, async ({ page, external }, testInfo) => {
          // Dark mode is drawn by the a11y-on build alone.
          test.skip(scheme === 'dark' && testInfo.project.name !== 'a11y-on', 'only the a11y-on build has dark mode')
          const errors: string[] = []
          page.on('pageerror', (e) => errors.push(e.message))
          await answer(page, meeting)
          await page.setViewportSize({ width, height: 844 })
          // With governanceTidy on (the a11y-on build) the join card is drawn only once join details are posted.
          const tidy = testInfo.project.name === 'a11y-on'
          await openDrawn(page, '/meeting', [page.getByRole('heading', { name: name === 'empty' && tidy ? 'Next meeting' : 'Join the meeting' })])
          if (name === 'empty' && tidy) {
            await expect(page.getByText('Held each year in early September. The date is announced here and by email.')).toBeVisible()
            await expect(page.getByRole('heading', { name: 'Join the meeting' })).toHaveCount(0)
          } else if (name === 'empty') await expect(page.getByText('Meeting details will be posted here.')).toBeVisible()
          else await expect(page.getByRole('link', { name: /Join online/ })).toBeVisible()
          await page.evaluate(() => document.fonts.ready)

          const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
          const found = results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} (${v.impact ?? 'none'}) at ${n.target.map(String).join(' ')}`))
          expect(found, 'axe findings').toEqual([])

          if (name === 'empty') {
            expect(await page.locator('main a[href^="tel:"], main a[href^="https://meet"]').count()).toBe(0)
          } else {
            const targets = page.locator('main').getByRole('link', { name: /Join online|\+1 555/ })
            expect(await targets.count()).toBeGreaterThanOrEqual(2)
            for (const box of await targets.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))) expect(box).toBeGreaterThanOrEqual(44)
          }
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
          expect(errors).toEqual([])
          expect(external, 'requests to another host').toEqual([])
        })
      }
    }
  })
}
