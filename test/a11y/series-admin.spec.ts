// test/a11y/series-admin.spec.ts
//
// The admin's Grand Prix series form (Phase 5, gpSeries) in a real browser, drawn from made-up data on the build's
// fixture page /__fixtures/series-admin until the test servers can sign in: at 1280 by 800 and 390 by 844, in light
// mode and, on the build that has it, dark:
// - axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules finds nothing on the page;
// - every button, link, checkbox row and field is at least 44 pixels tall, and nothing scrolls sideways;
// - every field has a label, a wrong entry is said in words in an alert, and a save is said in words.
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const SIZES = [{ width: 1280, height: 800 }, { width: 390, height: 844 }]
const ROUTE = '/__fixtures/series-admin'

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`${ROUTE} at ${size.width} by ${size.height}, ${scheme}: axe, 44 pixel targets, no sideways scroll`, async ({ page, external }, testInfo) => {
      test.skip(scheme === 'dark' && testInfo.project.name !== 'a11y-on', 'only the a11y-on build has dark mode')
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      await page.setViewportSize(size)
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
      await page.goto(ROUTE)
      await expect(page.getByRole('button', { name: 'Save the series list' })).toBeVisible({ timeout: 15_000 })
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)

      const small = await page.evaluate(() => {
        const out: string[] = []
        for (const el of document.querySelectorAll<HTMLElement>('main a[href], main button, main select, main input:not([type="checkbox"]), main label:has(input[type="checkbox"])')) {
          const box = el.getBoundingClientRect()
          const style = getComputedStyle(el)
          if (box.width === 0 || box.height === 0 || style.visibility === 'hidden' || style.display === 'none') continue
          if (box.height < 44) out.push(`${(el.getAttribute('aria-label') ?? el.textContent ?? el.tagName).trim().slice(0, 40)} ${Math.round(box.height)}px`)
        }
        return out
      })
      expect(small, `targets under 44 pixels tall: ${JSON.stringify(small)}`).toEqual([])

      const sideways = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
      expect(sideways, 'the page scrolls sideways').toBe(false)

      const unlabeled = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('main input, main select')].filter((el) => !(el as HTMLInputElement).labels?.length && !el.getAttribute('aria-label')).length)
      expect(unlabeled, 'fields with no label').toBe(0)

      const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
      const findings = results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} (${v.impact ?? 'no impact given'}) at ${n.target.map(String).join(' ')}`))
      expect(findings, 'axe findings').toEqual([])
      expect(errors).toEqual([])
      expect(external).toEqual([])
    })
  }
}

test('a wrong entry is said in words and a good save is said in words', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto(ROUTE)
  const points = page.getByLabel('Points for first place, second place and so on')
  await points.fill('10, x')
  await page.getByRole('button', { name: 'Save the series list' }).click()
  await expect(page.getByRole('alert')).toContainText('write the points for each place as numbers')
  await points.fill('10, 8, 6')
  await page.getByRole('button', { name: 'Save the series list' }).click()
  await expect(page.getByRole('status')).toContainText('Saved. 1 series is on the site.')
})

test('an event is picked from the list and Add a series draws a blank one', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(ROUTE)
  await page.getByRole('button', { name: 'Add a series' }).click()
  await expect(page.getByRole('group', { name: 'Series 2' })).toBeVisible()
  const list = page.getByRole('list', { name: 'Events for series 2' })
  await list.getByRole('checkbox', { name: /Fixture Quads/ }).check()
  await expect(page.getByRole('group', { name: 'Series 2' }).getByText('Events that count (1 picked)')).toBeVisible()
})
