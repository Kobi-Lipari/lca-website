// test/a11y/console-publish.spec.ts
//
// The console's Publish round control on its fixture page (/__fixtures/publish-round), until the test servers
// can sign in: at 390 and 1280 pixels wide, light and dark, on both builds.
//
// - No sideways scroll; every button is at least 44 pixels high and wide.
// - axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules finds nothing, before and while the confirm step is open.
// - The status line is a polite live region and says what happened after a publish and after a take-back.
// - Asking, publishing and taking back never move the line below the control.
// - Opening the confirm step moves focus into it, and cancelling returns focus to the control's button.
//
// Reads only; the fixture's calls are fixed answers in the page.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, openDrawn, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const SIZES = [{ width: 390, height: 844 }, { width: 1280, height: 800 }] as const

test.use({ reducedMotion: 'reduce' })

async function open(page: Page, size: { width: number; height: number }) {
  await page.setViewportSize(size)
  await openDrawn(page, '/__fixtures/publish-round', [
    page.getByRole('heading', { level: 2, name: 'Round 2' }),
    page.getByRole('button', { name: 'Publish round 2' }),
  ])
}

const below = (page: Page) => page.getByText('The line under the control, which must not move.').evaluate((el) => Math.round(el.getBoundingClientRect().top + window.scrollY))

async function checks(page: Page, where: string) {
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(wide, `${where}: the page scrolls sideways by ${wide}`).toBeLessThanOrEqual(0)
  const small = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-testid="publish-round"] button')].flatMap((el) => {
    const r = el.getBoundingClientRect()
    return r.width === 0 || r.height === 0 || (r.height >= 43.5 && r.width >= 43.5) ? [] : [`${el.textContent} ${Math.round(r.width)}x${Math.round(r.height)}`]
  }))
  expect(small, `${where}: targets under 44 pixels`).toEqual([])
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  expect(results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} (${v.impact}) at ${n.target.map(String).join(' ')}`)), where).toEqual([])
}

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    test(`publish control on a ${scheme} device at ${size.width} pixels: sizes, axe, words, no layout shift, focus`, async ({ page, external }) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      await page.emulateMedia({ colorScheme: scheme })
      await open(page, size)
      const status = page.getByTestId('publish-round').getByRole('status')
      await expect(status).toHaveAttribute('aria-live', 'polite')
      await expect(status).toHaveText('Round 2 is not published. Players cannot see its pairings yet.')
      const y0 = await below(page)
      await checks(page, 'resting')

      await page.getByRole('button', { name: 'Publish round 2' }).click()
      await expect(page.getByText('Players will see pairings for round 2.')).toBeFocused()
      expect(await below(page), 'asking moved the line below').toBe(y0)
      await checks(page, 'asking')

      await page.getByRole('button', { name: 'Cancel' }).click()
      await expect(page.getByRole('button', { name: 'Publish round 2' })).toBeFocused()

      await page.getByRole('button', { name: 'Publish round 2' }).click()
      await page.getByRole('button', { name: 'Publish round 2' }).click()
      await expect(status).toHaveText('Round 2 is published. Players can now see its pairings.')
      await expect(page.getByRole('button', { name: 'Take back round 2' })).toBeFocused()
      expect(await below(page), 'publishing moved the line below').toBe(y0)
      await checks(page, 'published')

      await page.getByRole('button', { name: 'Take back round 2' }).click()
      await expect(page.getByText('Players will no longer see pairings for round 2.')).toBeFocused()
      await page.getByRole('button', { name: 'Take back round 2' }).click()
      await expect(status).toHaveText('Round 2 is taken back. Players no longer see its pairings.')
      expect(await below(page), 'taking back moved the line below').toBe(y0)

      expect(errors, 'script errors on the page').toEqual([])
      expect(external, 'requests to hosts other than the local server').toEqual([])
    })
  }
}
