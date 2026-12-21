// test/a11y/scholastic-fonts.spec.ts
//
// The Scholastic page's faces and reflow in the browser (WS11), on the
// a11y-on build, where newScholastic, themeScholastic and newLook are on.
//
// - The network log of / holds no Baloo 2 or Nunito file and no scholastic
//   stylesheet; /scholastic asks for both faces.
// - Layout shift on /scholastic, counted from the start of the navigation,
//   stays under 0.1 across the font swap, at 390 and 1440 pixels.
// - /scholastic does not scroll sideways at 320 pixels.
// - The guide at 390 pixels: body text of 16 pixels or more, no sideways
//   scroll, and a chess word opens its meaning in place without leaving.
// - The page is in the scholastic scope, a div inside the site's one main,
//   and follows the Light, Dark or Automatic choice: cream in light, the dark look's navy in dark, cream on paper.
// - axe finds nothing on /scholastic in the look, light and dark device, at
//   390 and 1440 pixels.
//
// Reads only. Every other build skips every test here.
import AxeBuilder from '@axe-core/playwright'
import { expect, openDrawn, test } from './support'

const ON = 'a11y-scholastic'
const heading = (page: import('@playwright/test').Page) => page.getByRole('heading', { level: 1, name: 'Scholastic' })

test.describe('the scholastic faces', () => {
  test('are not fetched by /, and are fetched by /scholastic', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== ON, 'the look is on in the a11y-scholastic build only')
    const files: string[] = []
    page.on('request', (r) => { if (/baloo|nunito|scholastic.*\.css/i.test(r.url())) files.push(new URL(r.url()).pathname) })
    await page.goto('/')
    await page.waitForLoadState('networkidle')
    expect(files, 'the home page asked for scholastic files').toEqual([])
    await openDrawn(page, '/scholastic', [heading(page)])
    await page.evaluate(() => document.fonts.ready)
    expect(files.some((f) => /baloo/i.test(f)), 'Baloo 2').toBe(true)
    expect(files.some((f) => /nunito/i.test(f)), 'Nunito').toBe(true)
  })

  for (const [width, height] of [[390, 844], [1440, 900]] as const) {
    test(`/scholastic shifts under 0.1 across the font swap at ${width} pixels`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== ON, 'the look is on in the a11y-scholastic build only')
      await page.setViewportSize({ width, height })
      await page.addInitScript(() => {
        const w = window as unknown as { __cls: number; __shifts: string[] }
        w.__cls = 0
        w.__shifts = []
        new PerformanceObserver((list) => {
          for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean; startTime: number; sources: { node: Node | null }[] }[]) {
            if (e.hadRecentInput) continue
            w.__cls += e.value
            w.__shifts.push(`${e.value.toFixed(3)} at ${Math.round(e.startTime)} ms: ${e.sources.map((s) => (s.node instanceof Element ? `${s.node.tagName.toLowerCase()}${s.node.id ? '#' + s.node.id : ''}` : 'text')).join(', ')}`)
          }
        }).observe({ type: 'layout-shift', buffered: true })
      })
      await openDrawn(page, '/scholastic', [heading(page), page.locator('main').getByText('Fixture Fall Open').first()])
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(500)
      const { cls, shifts } = await page.evaluate(() => {
        const w = window as unknown as { __cls: number; __shifts: string[] }
        return { cls: w.__cls, shifts: w.__shifts }
      })
      console.log(`CLS at ${width} pixels: ${cls.toFixed(3)}\n  ${shifts.join('\n  ')}`)
      await testInfo.attach('cls.json', { body: JSON.stringify({ width, cls, shifts }), contentType: 'application/json' })
      expect(cls).toBeLessThan(0.1)
    })
  }
})

test.describe('the scholastic page', () => {
  test('does not scroll sideways at 320 pixels', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== ON, 'the look is on in the a11y-scholastic build only')
    await page.setViewportSize({ width: 320, height: 700 })
    await openDrawn(page, '/scholastic', [heading(page)])
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(wide).toBeLessThanOrEqual(0)
  })

  test('shows the guide at 390 pixels in 16 pixel text, and opens a word in place', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== ON, 'the look is on in the a11y-scholastic build only')
    await page.setViewportSize({ width: 390, height: 844 })
    await openDrawn(page, '/scholastic', [heading(page)])
    const small = await page.evaluate(() => {
      const bad: string[] = []
      for (const p of document.querySelectorAll('main p, main li, main summary')) {
        const el = p as HTMLElement
        if (el.closest('[data-slot="status-badge"], [data-slot="date-block"]')) continue
        if (!el.textContent?.trim()) continue
        const px = parseFloat(getComputedStyle(el).fontSize)
        if (px < 16 && !el.closest('.text-sm')) bad.push(`${el.tagName} ${px}px: ${el.textContent!.trim().slice(0, 40)}`)
      }
      return bad
    })
    expect(small).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
    const url = page.url()
    await page.getByText('Touch-move', { exact: true }).click()
    await expect(page.getByText(/touches their own piece on purpose/)).toBeVisible()
    expect(page.url()).toBe(url)
  })

  // The page follows the site's Light, Dark or Automatic choice: the dark look's navy ground in dark mode, cream in light.
  const CREAM = { theme: 'scholastic', ground: 'rgb(255, 250, 241)', scheme: 'light' }
  const NAVY = { theme: 'scholastic', ground: 'rgb(19, 28, 49)', scheme: 'dark' }
  const scopeOf = (page: import('@playwright/test').Page) => page.evaluate(() => {
    const el = document.querySelector('main [data-layout="scholastic"]')
    return el && { theme: el.getAttribute('data-theme'), ground: getComputedStyle(el).backgroundColor, scheme: getComputedStyle(el).colorScheme }
  })

  test('sits in the scholastic scope, cream on a light device and the dark look\'s navy on a dark one', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== ON, 'the look is on in the a11y-scholastic build only')
    await page.emulateMedia({ colorScheme: 'light' })
    await openDrawn(page, '/scholastic', [heading(page)])
    expect(await scopeOf(page)).toEqual(CREAM)
    await page.emulateMedia({ colorScheme: 'dark' })
    await openDrawn(page, '/scholastic', [heading(page)])
    expect(await scopeOf(page)).toEqual(NAVY)
  })

  test('follows the Appearance choice over the device: Dark on a light device is navy, Light on a dark device is cream, Automatic follows the device', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== ON, 'the look is on in the a11y-scholastic build only')
    for (const [device, choice, expected] of [['light', 'dark', NAVY], ['dark', 'light', CREAM], ['dark', 'system', NAVY], ['light', 'system', CREAM]] as const) {
      await page.emulateMedia({ colorScheme: device })
      await page.addInitScript((value) => window.localStorage.setItem('lca-appearance', value), choice)
      await openDrawn(page, '/scholastic', [heading(page)])
      expect(await scopeOf(page), `${choice} on a ${device} device`).toEqual(expected)
    }
  })

  test('printed, the page takes the cream look even from a dark device', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== ON, 'the look is on in the a11y-scholastic build only')
    await page.emulateMedia({ colorScheme: 'dark' })
    await openDrawn(page, '/scholastic', [heading(page)])
    await page.emulateMedia({ colorScheme: 'dark', media: 'print' })
    expect(await scopeOf(page)).toEqual(CREAM)
  })

  for (const scheme of ['light', 'dark'] as const) {
    for (const width of [390, 1440] as const) {
      test(`axe finds nothing in the look, ${scheme} device, ${width} pixels`, async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== ON, 'the look is on in the a11y-scholastic build only')
        await page.emulateMedia({ colorScheme: scheme })
        await page.setViewportSize({ width, height: 900 })
        await openDrawn(page, '/scholastic', [heading(page), page.locator('main').getByText('Fixture Fall Open').first()])
        await page.evaluate(() => document.fonts.ready)
        const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
        expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join('; ')}`)).toEqual([])
      })
    }
  }
})
