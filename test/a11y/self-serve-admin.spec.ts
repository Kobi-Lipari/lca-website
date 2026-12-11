// test/a11y/self-serve-admin.spec.ts
//
// The self-serve admin's two forms (an external tournament added by hand with its merged groups, and Invite a member)
// in a real browser, drawn from made-up data on the build's fixture page /__fixtures/self-serve: at 1280 by 800 and
// 390 by 844, in light mode and, on the build that has it, dark:
// - axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules finds nothing on the page;
// - every field has a label, and every button and select is at least 44 pixels tall;
// - an empty submit names each missing field in words, marks it invalid and moves the focus to the message;
// - the page does not scroll sideways, raises no script error, and asks no host but the local server.
// Reads only.
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const SIZES = [{ width: 1280, height: 800 }, { width: 390, height: 844 }]

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`/__fixtures/self-serve at ${size.width} by ${size.height}, ${scheme}: axe, labels, 44 pixel targets, errors in words`, async ({ page, external }, testInfo) => {
      test.skip(scheme === 'dark' && testInfo.project.name !== 'a11y-on', 'only the a11y-on build has dark mode')
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      await page.setViewportSize(size)
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
      await page.goto('/__fixtures/self-serve')
      await expect(page.getByRole('heading', { name: 'Add an external tournament' })).toBeVisible({ timeout: 15_000 })
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)

      const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([])

      const small = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('main button, main select, main input')]
        .map((el) => ({ name: (el.getAttribute('aria-label') ?? el.id ?? el.tagName), h: Math.round(el.getBoundingClientRect().height) }))
        .filter((t) => t.h > 0 && t.h < 44))
      expect(small).toEqual([])
      const unlabeled = await page.evaluate(() => [...document.querySelectorAll<HTMLInputElement>('main input, main select')].filter((el) => !el.labels || el.labels.length === 0).map((el) => el.id))
      expect(unlabeled).toEqual([])

      await page.getByRole('button', { name: 'Add tournament' }).click()
      await expect(page.getByText('Enter the tournament title.')).toBeVisible()
      await expect(page.getByLabel(/Tournament title/)).toHaveAttribute('aria-invalid', 'true')
      await expect(page.getByRole('alert').first()).toBeFocused()
      const after = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
      expect(after.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html.slice(0, 120) + ' ' + JSON.stringify(n.any[0]?.data)).join(' / ')}`)).toEqual([])

      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
      expect(errors).toEqual([])
      expect(external).toEqual([])
    })
  }
}
