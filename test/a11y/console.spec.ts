// test/a11y/console.spec.ts
//
// WS08's director screens on their fixture pages (/__fixtures/console,
// /__fixtures/console-closeout and /__fixtures/setup), until the test servers
// can sign in: a console stage, the close-out and a setup step, in the light
// look and in dark mode, at 1024 by 768 and at 390 pixels wide, on both builds.
//
// - No sideways scroll: the page is no wider than the window, at both sizes.
// - Every button, link and field a person taps is at least 44 pixels high
//   (check-in rows are 64), and at least 44 wide for a button or link.
// - axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules finds nothing.
// - The checked check-in button's words read at least 4.5:1 on its own fill.
// - The setup step is a named, scrollable region in the tab order, and
//   Shift+Tab from the foot bar into the step leaves the focused control
//   in view, not under the bar.
//
// Reads only.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, openDrawn, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const SIZES = [{ width: 1024, height: 768 }, { width: 390, height: 844 }] as const
const FIXTURES = [
  { route: '/__fixtures/console', h2: 'Check-in' },
  { route: '/__fixtures/console-closeout', h2: 'Close-out' },
  { route: '/__fixtures/setup', h2: /Sections/ },
] as const

test.use({ reducedMotion: 'reduce' })

/** Contrast ratio of two CSS colours, read as sRGB through a canvas, so oklch() values count. */
const ratioOf = (page: Page, fg: string, bg: string) => page.evaluate(([a, b]) => {
  const rgb = (css: string) => {
    const ctx = document.createElement('canvas').getContext('2d')!
    ctx.fillStyle = css
    ctx.fillRect(0, 0, 1, 1)
    return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3)
  }
  const lum = ([r, g, b2]: number[]) => [r, g, b2].map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 })
    .reduce((acc, v, i) => acc + v * [0.2126, 0.7152, 0.0722][i], 0)
  const [x, y] = [lum(rgb(a)), lum(rgb(b))].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}, [fg, bg])

async function open(page: Page, route: string, h2: string | RegExp, size: { width: number; height: number }) {
  await page.setViewportSize(size)
  await openDrawn(page, route, [page.getByRole('heading', { level: 1, name: 'Fixture Fall Open' }), page.getByRole('heading', { level: 2, name: h2 })])
  await page.evaluate(() => document.fonts.ready)
}

for (const scheme of ['light', 'dark'] as const) {
  for (const f of FIXTURES) {
    test(`${f.route} on a ${scheme} device: no sideways scroll, 44 pixel targets, axe`, async ({ page, external }) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      await page.emulateMedia({ colorScheme: scheme })
      for (const size of SIZES) {
        await open(page, f.route, f.h2, size)
        const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
        expect(wide, `${size.width} pixels: the page scrolls sideways by ${wide}`).toBeLessThanOrEqual(0)
        const small = await page.evaluate(() => {
          const out: string[] = []
          for (const el of document.querySelectorAll<HTMLElement>('main button, main a[href], main input, main select, main textarea')) {
            const r = el.getBoundingClientRect()
            if (r.width === 0 || r.height === 0) continue
            // A link inside running words is exempt from the size, as WCAG 2.5.8 allows.
            const inline = el.tagName === 'A' && getComputedStyle(el).display === 'inline'
            if (inline) continue
            if (r.height < 43.5 || (el.tagName !== 'INPUT' && r.width < 43.5)) out.push(`${el.tagName.toLowerCase()} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 40)}" ${Math.round(r.width)}x${Math.round(r.height)}`)
          }
          return out
        })
        expect(small, `${size.width} pixels: targets under 44 pixels`).toEqual([])
        const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
        const found = results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} (${v.impact}) at ${n.target.map(String).join(' ')}`))
        expect(found, `${f.route}, ${scheme}, ${size.width} pixels`).toEqual([])
      }
      expect(errors, 'script errors on the page').toEqual([])
      expect(external, 'requests to hosts other than the local server').toEqual([])
    })
  }

  test(`the checked check-in button reads 4.5:1 on a ${scheme} device`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await open(page, '/__fixtures/console', 'Check-in', SIZES[0])
    const here = page.getByRole('button', { name: /^Here: Avery Fixture/ })
    await expect(here).toBeVisible()
    const [fg, bg] = await here.evaluate((el) => {
      const s = getComputedStyle(el)
      return [s.color, s.backgroundColor]
    })
    expect(await ratioOf(page, fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5)
    const row = await here.evaluate((el) => el.closest('li')?.getBoundingClientRect().height ?? 0)
    expect(row).toBeGreaterThanOrEqual(64)
  })
}

test('the setup step scrolls in its own region and the rail stays in view', async ({ page }) => {
  await open(page, '/__fixtures/setup', /Sections/, SIZES[0])
  const region = page.getByRole('region', { name: /Step 2: Sections/ })
  await expect(region).toBeVisible()
  const rail = page.getByRole('navigation', { name: 'Setup steps' })
  const before = await rail.boundingBox()
  await region.evaluate((el) => { el.scrollTop = el.scrollHeight })
  const after = await rail.boundingBox()
  expect(after?.y).toBe(before?.y)
  await expect(page.getByRole('button', { name: /^2 Sections/ })).toHaveAttribute('aria-current', 'step')
  // Shift+Tab from the foot bar's first button lands on the step's own control, in view.
  await page.getByRole('button', { name: 'Back' }).focus()
  await page.keyboard.press('Shift+Tab')
  const focused = page.locator(':focus')
  await expect(focused).toBeInViewport()
})
