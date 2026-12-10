// test/a11y/result-reports.spec.ts
//
// Result reports (WS07, resultReports) in a real browser, drawn from made-up data at /__fixtures/result-reports until
// the test servers can sign in: Report your result's sheet, the card's reported states and the director's queue, at
// 1280 by 800 and 390 by 844, in light mode and, on the build that has it, dark:
// - axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules finds nothing;
// - every button and radio choice is at least 44 pixels tall, and the page does not scroll sideways;
// - the choices are a named group, the states read as the brief words them, a disagreement is said in words, and the
//   page raises no script error and asks no host but the local server.
// Reads only.
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const SIZES = [{ width: 1280, height: 800 }, { width: 390, height: 844 }]

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`/__fixtures/result-reports at ${size.width} by ${size.height}, ${scheme}: axe, 44 pixel targets, no sideways scroll`, async ({ page, external }, testInfo) => {
      test.skip(scheme === 'dark' && testInfo.project.name !== 'a11y-on', 'only the a11y-on build has dark mode')
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      await page.setViewportSize(size)
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
      await page.goto('/__fixtures/result-reports')
      await expect(page.getByText('Your TD confirms every result.')).toBeVisible({ timeout: 15_000 })
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)

      await expect(page.getByRole('group', { name: /How did your game against Player Two end/ })).toBeVisible()
      await expect(page.getByText('Reported, awaiting TD')).toBeVisible()
      await expect(page.getByText('Confirmed by TD')).toBeVisible()
      await expect(page.getByRole('button', { name: 'That\'s right' })).toBeVisible()
      await expect(page.getByText('Players disagree')).toBeVisible()

      const small = await page.evaluate(() => {
        const found: string[] = []
        for (const el of document.querySelectorAll<HTMLElement>('main button, main label, main [role="button"]')) {
          const box = el.getBoundingClientRect()
          if (box.width === 0 || box.height === 0) continue
          if (Math.round(box.height) < 44) found.push(`${(el.textContent ?? '').trim().slice(0, 40)} ${Math.round(box.height)}`)
        }
        return found
      })
      expect(small, `targets under 44 pixels tall: ${JSON.stringify(small)}`).toEqual([])

      const sideways = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
      expect(sideways, 'the page scrolls sideways').toBe(false)

      const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
      const findings = results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} (${v.impact ?? 'no impact given'}) at ${n.target.map(String).join(' ')}`))
      expect(findings, 'axe findings').toEqual([])
      expect(errors).toEqual([])
      expect(external).toEqual([])
    })
  }
}
