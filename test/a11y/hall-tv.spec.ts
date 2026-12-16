// test/a11y/hall-tv.spec.ts
//
// WS07 criterion 5 on the a11y-live build: the hall TV at 1080p reads its
// words at 28 pixels or larger, shows a visible Pause control that Space also
// works, and its QR code opens the phone view. The default layout cycles one
// section at a time and never changes by itself.
import { expect, openDrawn, test } from './support'

const TV = '/tournaments/fx-t-done/tv'

test.use({ viewport: { width: 1920, height: 1080 }, reducedMotion: 'reduce' })

test('the hall TV reads at 28 pixels or larger and has a working Pause control', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'a11y-live', 'the live pages are on the a11y-live build only')
  await openDrawn(page, TV, [page.locator('main').getByRole('heading', { level: 1 })])
  const small = await page.evaluate(() => {
    const out: string[] = []
    const walker = document.createTreeWalker(document.querySelector('main')!, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = (n.textContent ?? '').trim()
      const el = n.parentElement
      if (!text || !el) continue
      const style = getComputedStyle(el)
      if (style.visibility === 'hidden' || style.display === 'none' || el.closest('svg')) continue
      if (parseFloat(style.fontSize) < 28) out.push(`${style.fontSize} "${text.slice(0, 30)}"`)
    }
    return out
  })
  expect(small, 'words under 28px').toEqual([])
  const pause = page.getByRole('button', { name: 'Pause' })
  await expect(pause).toBeVisible()
  await pause.click()
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible()
  await page.keyboard.press('Space')
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()
})

test('the hall TV keeps its layout and offers the phone view by its QR code', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'a11y-live', 'the live pages are on the a11y-live build only')
  await openDrawn(page, TV, [page.locator('main').getByRole('heading', { level: 1 })])
  const before = await page.locator('main').getByRole('region').count()
  await page.waitForTimeout(1500)
  expect(await page.locator('main').getByRole('region').count()).toBe(before)
  const qr = page.locator('main [data-qr-center]').first()
  await expect(qr).toBeVisible()
  await expect(page.locator('main')).toContainText(/pairings|phone/i)
})

for (const size of [{ width: 1920, height: 1080 }, { width: 1280, height: 720 }]) {
  test(`the hall TV fits a ${size.width} by ${size.height} screen with a clock and holds its shape`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'a11y-live', 'the live pages are on the a11y-live build only')
    await page.setViewportSize(size)
    await openDrawn(page, TV, [page.locator('main').getByRole('heading', { level: 1 })])
    await expect(page.getByTestId('tv-clock')).toBeVisible()
    await expect(page.getByTestId('tv-position')).toBeVisible()
    const fit = await page.getByTestId('tv-stage').evaluate((el) => ({ across: el.firstElementChild!.getBoundingClientRect().right <= el.getBoundingClientRect().right + 1, scale: Number(el.getAttribute('data-scale')), height: el.getBoundingClientRect().height, width: el.getBoundingClientRect().width }))
    expect(fit.across, 'the drawing fits across the stage').toBe(true)
    expect(fit.scale, 'the drawing is scaled to the screen').toBeLessThanOrEqual(Math.min(size.width / 1920, size.height / 1080) + 0.01)
    expect(fit.height, 'the stage is one screen high').toBeGreaterThanOrEqual(1080 * fit.scale - 1)
    const box = async () => page.getByTestId('tv-stage').evaluate((el) => el.getBoundingClientRect().height)
    const before = await box()
    await page.keyboard.press('ArrowRight')
    expect(Math.abs((await box()) - before), 'stepping a frame does not move the page').toBeLessThan(1)
    await expect(page.locator('main [data-qr-center]').first()).toBeVisible()
  })
}
