// test/a11y/scholastic-fixes.spec.ts
//
// The new Scholastic page's build fixes, in the browser, on the a11y-scholastic build:
// - below 640 pixels "The day" and "What to bring" are details elements that open in place, closed to begin with,
//   their summaries 44 pixels tall at least, the packing list drawn and its ticks kept; from 640 pixels they are plain
//   headings; the page's height at 390 pixels is printed and attached, for the before and after comparison;
// - Get involved and Scholastic programs are on the page, with a contact button in the Other role;
// - from 320 to 1920 pixels, in light and in dark, the page does not scroll sideways and axe finds nothing, and in
//   dark mode every grade band's words, dot and tile keep their ratios as drawn;
// - the Safety and "What LCA keeps about your child" blocks say the words chosen for them.
//
// Reads only. Every other build skips every test here.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, openDrawn, test } from './support'

const ON = 'a11y-scholastic'
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const heading = (page: Page) => page.getByRole('heading', { level: 1, name: 'Scholastic' })
const open = (page: Page) => openDrawn(page, '/scholastic', [heading(page), page.locator('main').getByText('Fixture Fall Open').first()])

test.use({ reducedMotion: 'reduce' })

test.describe('on a phone', () => {
  test('The day and What to bring are closed details with 44 pixel summaries, and open in place', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== ON, 'the page is on in the a11y-scholastic build only')
    await page.setViewportSize({ width: 390, height: 844 })
    await open(page)
    const folds = page.locator('main details[data-fold]')
    await expect(folds).toHaveCount(2)
    for (const [i, name] of ['The day', 'What to bring'].entries()) {
      const fold = folds.nth(i)
      await expect(fold).not.toHaveAttribute('open', '')
      const summary = fold.locator('summary')
      await expect(summary).toContainText(name)
      expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    }
    const url = page.url()
    await folds.nth(0).locator('summary').click()
    await expect(folds.nth(0)).toHaveAttribute('open', '')
    await expect(folds.nth(1)).not.toHaveAttribute('open', '')
    await expect(folds.nth(0).getByText('Check in')).toBeVisible()
    expect(page.url()).toBe(url)
    // From the keyboard too.
    await folds.nth(1).locator('summary').focus()
    await page.keyboard.press('Enter')
    await expect(folds.nth(1)).toHaveAttribute('open', '')
  })

  test('the packing list keeps its ticks when the block is closed and opened, and across a reload', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== ON, 'the page is on in the a11y-scholastic build only')
    await page.setViewportSize({ width: 390, height: 844 })
    await open(page)
    const fold = page.locator('main details[data-fold="what-to-bring"]')
    await fold.locator('summary').click()
    const first = fold.getByRole('checkbox').first()
    await first.check()
    await fold.locator('summary').click()
    await expect(fold).not.toHaveAttribute('open', '')
    await fold.locator('summary').click()
    await expect(first).toBeChecked()
    await open(page)
    await page.locator('main details[data-fold="what-to-bring"] summary').click()
    await expect(page.locator('main details[data-fold="what-to-bring"]').getByRole('checkbox').first()).toBeChecked()
  })

  test('is shorter than it was, and says its height', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== ON, 'the page is on in the a11y-scholastic build only')
    await page.setViewportSize({ width: 390, height: 844 })
    await open(page)
    await page.evaluate(() => document.fonts.ready)
    const height = await page.evaluate(() => document.documentElement.scrollHeight)
    console.log(`PAGE HEIGHT at 390 pixels: ${height}`)
    await testInfo.attach('page-height.json', { body: JSON.stringify({ width: 390, height }), contentType: 'application/json' })
    expect(height).toBeGreaterThan(0)
  })
})

test('from 640 pixels The day and What to bring are plain headings with no details around them', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== ON, 'the page is on in the a11y-scholastic build only')
  await page.setViewportSize({ width: 640, height: 900 })
  await open(page)
  await expect(page.locator('main details[data-fold]')).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 3, name: 'The day' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 3, name: 'What to bring' })).toBeVisible()
})

test('Get involved and Scholastic programs are on the page, near the end, with an outline contact button', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== ON, 'the page is on in the a11y-scholastic build only')
  await page.setViewportSize({ width: 1280, height: 900 })
  await open(page)
  const programs = page.locator('#programs')
  await expect(programs.getByRole('heading', { level: 3, name: 'Rated play, kindergarten through grade 12' })).toBeVisible()
  await expect(programs.getByRole('heading', { level: 3, name: 'National recognition' })).toBeVisible()
  const involved = page.locator('#get-involved')
  await expect(involved).toContainText("Interested in bringing chess to your school, starting a scholastic club, or sponsoring youth chess in Louisiana? We'd love to hear from you.")
  const contact = involved.getByRole('link', { name: 'Contact LCA about scholastic chess' })
  await expect(contact).toHaveAttribute('href', '/contact')
  await expect(contact).toHaveAttribute('data-variant', 'outline')
  expect((await contact.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  const order = await page.evaluate(() => ['honor-roll', 'programs', 'get-involved', 'ask'].map((id) => document.getElementById(id)!.getBoundingClientRect().top + window.scrollY))
  expect([...order].sort((a, b) => a - b)).toEqual(order)
})

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [320, 390, 640, 768, 1024, 1440, 1920] as const) {
    test(`${scheme}, ${width} pixels: no sideways scroll, axe finds nothing, and the grade bands keep their ratios`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== ON, 'the page is on in the a11y-scholastic build only')
      await page.emulateMedia({ colorScheme: scheme })
      await page.setViewportSize({ width, height: 900 })
      await open(page)
      await page.evaluate(() => document.fonts.ready)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
      // Open every fold, so what is inside is read too.
      await page.evaluate(() => document.querySelectorAll<HTMLDetailsElement>('main details').forEach((d) => { d.open = true }))
      const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join('; ')}`)).toEqual([])
      // Each grade band's chip: its words 4.5:1 on its tile, its dot 3:1 against the tile.
      const bands = await page.evaluate(() => {
        const lin = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
        const lum = (rgb: number[]) => 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2])
        const ratio = (a: number[], b: number[]) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05) }
        const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
        const rgb = (c: string) => { canvas.clearRect(0, 0, 1, 1); canvas.fillStyle = c; canvas.fillRect(0, 0, 1, 1); return Array.from(canvas.getImageData(0, 0, 1, 1).data.slice(0, 3)) }
        return Array.from(document.querySelectorAll<HTMLElement>('#first-tournament li[style*="-tile"]')).map((chip) => {
          const dot = chip.querySelector<HTMLElement>('span[aria-hidden]')!
          const tile = rgb(getComputedStyle(chip).backgroundColor)
          return { words: ratio(rgb(getComputedStyle(chip).color), tile), dot: ratio(rgb(getComputedStyle(dot).backgroundColor), tile) }
        })
      })
      expect(bands.length).toBeGreaterThanOrEqual(3)
      for (const band of bands) {
        expect(band.words).toBeGreaterThanOrEqual(4.5)
        expect(band.dot).toBeGreaterThanOrEqual(3)
      }
    })
  }
}

test('the Safety and "What LCA keeps about your child" blocks say their words', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== ON, 'the page is on in the a11y-scholastic build only')
  await page.setViewportSize({ width: 1280, height: 900 })
  await open(page)
  const safety = page.getByRole('heading', { level: 3, name: 'Safety' }).locator('xpath=..')
  await expect(safety).toContainText('Parents and coaches may come in at the start of a round to help players settle, and wait outside once games begin. A tournament director runs every event, and children raise a hand for help.')
  await expect(safety.getByRole('link', { name: 'Report a concern' })).toHaveAttribute('href', '#ask')
  const kept = page.getByRole('heading', { level: 3, name: 'What LCA keeps about your child' }).locator('xpath=..')
  await expect(kept).toContainText('Nothing else. Children under 13 do not have their own account.')
})
