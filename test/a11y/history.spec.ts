// test/a11y/history.spec.ts
//
// Our history (/history) and The longer history (/history/longer) on the
// a11y-on build, light and dark, on a phone and a desktop: no axe violation, no sideways scroll, every clipping
// loads as it is reached at the size written, and its tab is the current one.
// The homepage's Since 1909 address opens on the founding notice, and the
// address it had on About LCA before leads there too.
import AxeBuilder from '@axe-core/playwright'
import { expect, openDrawn, test } from './support'

const ON = 'a11y-on'
test.use({ reducedMotion: 'reduce' })

const HISTORY_PAGES = [
  { route: '/history', name: 'Our history', drawn: '#since-1909', clippings: 3 },
  { route: '/history/longer', name: 'The longer history', drawn: '#since-1909', clippings: 17 },
] as const

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [390, 1280]) {
    for (const { route, name, drawn, clippings } of HISTORY_PAGES) test(`${route} at ${width}, ${scheme}: no violation, no sideways scroll, every clipping loads`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== ON, 'the About tabs are on in the a11y-on build only')
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
      await page.setViewportSize({ width, height: 844 })
      await openDrawn(page, route, [page.getByRole('heading', { level: 1, name }), page.locator(drawn)])
      await expect(page.getByRole('navigation', { name: 'About' }).locator('[aria-current="page"]')).toHaveText('Our history')
      const pictures = page.locator('[data-slot="history"] img')
      const count = await pictures.count()
      expect(count).toBe(clippings)
      // Our history folds every clipping but the founding notice: open the folds to reach them.
      if (route === '/history') {
        await expect(pictures.nth(1)).toBeHidden()
        for (const fold of await page.locator('[data-slot="history"] details summary').all()) await fold.click()
        await expect(pictures.nth(1)).toBeVisible()
      }
      for (let i = 0; i < count; i += 1) {
        const picture = pictures.nth(i)
        const before = await picture.evaluate((el) => el.getBoundingClientRect().height)
        await picture.scrollIntoViewIfNeeded()
        await expect.poll(() => picture.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true)
        expect(Math.abs((await picture.evaluate((el) => el.getBoundingClientRect().height)) - before), 'its room was kept').toBeLessThan(1)
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
      const { violations } = await new AxeBuilder({ page }).include('main').analyze()
      expect(violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
    })
  }
}

for (const address of ['/history#since-1909', '/about#since-1909']) {
  test(`${address} opens on the founding notice`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== ON, 'the About tabs are on in the a11y-on build only')
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(address)
    const figure = page.locator('#since-1909')
    await expect(figure).toBeInViewport({ ratio: 0.9 })
    await expect(page).toHaveURL(/\/history#since-1909$/)
    await page.waitForTimeout(500)
    // The year over the clipping is in view too, clear of the header.
    expect((await page.getByRole('heading', { level: 3, name: '1909', exact: true }).boundingBox())!.y).toBeGreaterThan(60)
    await expect(figure).toBeInViewport({ ratio: 0.9 })
  })
}

test('a row of The longer history opens from the keyboard and from its address, and Open all opens the rest', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== ON, 'the About tabs are on in the a11y-on build only')
  await page.setViewportSize({ width: 390, height: 844 })
  await openDrawn(page, '/history/longer', [page.locator('#y1845')])
  const row = page.locator('#y1845')
  const words = row.getByText('The first to win 15 games is the winner.')
  await expect(words).toBeHidden()
  await row.locator('summary').focus()
  await page.keyboard.press('Enter')
  await expect(words).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(words).toBeHidden()
  await page.getByRole('button', { name: 'Open all' }).click()
  await expect(words).toBeVisible()
  await expect(page.locator('[data-slot="history"] details:not([open])')).toHaveCount(0)
  await page.getByRole('button', { name: 'Close all' }).click()
  await expect(page.locator('[data-slot="history"] details[open]')).toHaveCount(0)
})

for (const [hash, row] of [['#since-1909', '#y1909'], ['#y1964', '#y1964']] as const) {
  test(`/history/longer${hash} opens its row and goes to it`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== ON, 'the About tabs are on in the a11y-on build only')
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`/history/longer${hash}`)
    await expect(page.locator(row)).toHaveAttribute('open', '')
    await expect(page.locator(`${row} summary`)).toBeFocused()
    await expect(page.locator(`${row} summary`)).toBeInViewport({ ratio: 1 })
  })
}

for (const { route, name } of HISTORY_PAGES) {
  test(`${route} fits 320 pixels with everything open, its controls 44 pixels tall, and prints what is folded`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== ON, 'the About tabs are on in the a11y-on build only')
    await page.setViewportSize({ width: 320, height: 700 })
    await openDrawn(page, route, [page.getByRole('heading', { level: 1, name }), page.locator('#since-1909')])
    const controls = page.locator('[data-slot="history"] :is(summary, button, nav a, li > a, figcaption a)')
    for (const box of await controls.evaluateAll((all) => all.filter((el) => el.getClientRects().length).map((el) => el.getBoundingClientRect().height))) expect(box).toBeGreaterThanOrEqual(44)
    // Printed: the words of a closed fold take their room without its being opened.
    const folded = page.locator('[data-slot="history"] details:not([open]) > :not(summary)').first()
    await expect(folded).toBeHidden()
    await page.emulateMedia({ media: 'print' })
    await expect.poll(() => folded.evaluate((el) => el.checkVisibility({ contentVisibilityAuto: true }) && el.getBoundingClientRect().height > 0)).toBe(true)
    await page.emulateMedia({ media: 'screen' })
    await page.evaluate(() => { for (const d of document.querySelectorAll('details')) d.open = true })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  })
}
