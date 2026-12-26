// test/a11y/become-sponsor.spec.ts
//
// The Become a sponsor page (becomeSponsor), read in the browser on the fixture at /__fixtures/become-sponsor, which draws
// the page on its own so it needs no switch (becomeSponsor stays off in the app); /__fixtures/become-sponsor-pdf draws it
// with a package address set, which the page otherwise reads from the site settings.
//
// - axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules finds nothing at 1280 and 390 pixels, in light and in dark
// - one h1, the h2 sections in order, the h3 cards under them; the seven levels with their prices
// - every link and button on the page is at least 44 pixels high
// - the button goes to the Contact page; the package download is there only when an address is set, and opens in a new tab
// - nothing sideways at 390; no email address or phone number written on the page
// Set BECOME_SPONSOR_SHOTS to a folder to also write the review pictures there (the last test).
//
// Reads only.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const SIZES = [{ width: 1280, height: 900 }, { width: 390, height: 844 }] as const
const SCHEMES = ['light', 'dark'] as const

async function open(page: Page, size: { width: number; height: number }, scheme: 'light' | 'dark', pdf = false) {
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
  await page.setViewportSize(size)
  await page.goto(`/__fixtures/become-sponsor${pdf ? '-pdf' : ''}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Become a sponsor' })).toBeVisible({ timeout: 15_000 })
  await page.evaluate(() => document.fonts.ready)
}

async function axe(page: Page): Promise<unknown[]> {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  return results.violations.map((v) => ({ rule: v.id, nodes: v.nodes.map((n) => `${n.target.map(String).join(' ')} :: ${n.html.replace(/\s+/g, ' ').slice(0, 120)}`) }))
}

test.describe('the Become a sponsor page', () => {
  for (const size of SIZES) for (const scheme of SCHEMES) {
    test(`${size.width} wide, ${scheme}: axe, headings in order, 44 pixel targets, nothing sideways`, async ({ page }, testInfo) => {
      await open(page, size, scheme, true)
      const found = await axe(page)
      await testInfo.attach(`axe-${size.width}-${scheme}.json`, { body: JSON.stringify(found, null, 2), contentType: 'application/json' })
      expect(found).toEqual([])
      expect(await page.getByRole('heading', { level: 1 }).count()).toBe(1)
      const headings = await page.locator('main').getByRole('heading').evaluateAll((hs) => hs.map((h) => `${h.tagName} ${h.textContent}`))
      expect(headings.filter((h) => h.startsWith('H2'))).toEqual([
        'H2 Chess is for everyone', 'H2 Where your support goes', 'H2 Choose your level', 'H2 In kind gifts are welcome', 'H2 Talk with us',
      ])
      expect(headings.filter((h) => h.startsWith('H3'))).toHaveLength(11)
      expect(headings[0]).toBe('H1 Become a sponsor')
      // No h3 before its h2, and no jump of two levels anywhere inside the main content.
      const levels = await page.locator('main h1, main h2, main h3').evaluateAll((hs) => hs.map((h) => Number(h.tagName[1])))
      for (let i = 1; i < levels.length; i++) expect(levels[i] - levels[i - 1], `heading ${i}`).toBeLessThanOrEqual(1)
      const small = await page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('main section[aria-labelledby] a[href], main section[aria-labelledby] button'))
        .map((el) => ({ text: (el.textContent ?? '').trim().slice(0, 40), height: Math.round(el.getBoundingClientRect().height) })).filter((t) => t.height < 44))
      expect(small, `links under 44 pixels: ${JSON.stringify(small)}`).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
    })
  }

  test('lists the seven levels with their prices, and the footnote', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    const levels = page.locator('[data-level]')
    await expect(levels).toHaveCount(7)
    // With sponsorLadder on the levels run from the lowest price up.
    expect(await levels.evaluateAll((items) => items.map((li) => li.querySelector('h3')?.textContent))).toEqual([
      'Community Partner', 'Event Partner', 'Regional Partner', 'High School Chess Package', 'Statewide Partner', 'Champion Partner', 'Grandmaster Partner',
    ])
    expect(await levels.evaluateAll((items) => items.map((li) => li.querySelector('p.tabular-nums')?.textContent))).toEqual(['$250', '$500', '$1,000', '$1,500', '$2,500', '$5,000', '$10,000'])
    await expect(page.getByText('Final benefits are confirmed with each partner.')).toBeVisible()
  })

  test('the button goes to the Contact page, and the page writes no email address or phone number', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    await expect(page.getByRole('link', { name: 'Talk with us about sponsoring' })).toHaveAttribute('href', '/contact?subject=sponsorship')
    const text = await page.locator('main').innerText()
    expect(text).not.toMatch(/@/)
    expect(text).not.toMatch(/\d{3}[ .)-]+\d{3}[ .-]\d{4}/)
    await expect(page.locator('main a[href^="mailto:"], main a[href^="tel:"]')).toHaveCount(0)
  })

  test('shows the package download only when an address is set, in a new tab', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    await expect(page.getByRole('link', { name: /sponsorship package/ })).toHaveCount(0)
    await open(page, SIZES[0], 'light', true)
    const link = page.getByRole('link', { name: /^Download the sponsorship package \(PDF\)\s?, opens in a new tab$/ })
    await expect(link).toHaveAttribute('href', 'https://example.org/package.pdf')
    await expect(link).toHaveAttribute('target', '_blank')
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  })

  test('pictures for review (only when BECOME_SPONSOR_SHOTS names a folder)', async ({ page }) => {
    const dir = process.env.BECOME_SPONSOR_SHOTS
    test.skip(!dir, 'set BECOME_SPONSOR_SHOTS to a folder to write the pictures')
    const shots: Array<[{ width: number; height: number }, 'light' | 'dark', string]> = [
      [{ width: 1280, height: 900 }, 'light', 'sponsor-page-1280-light'],
      [{ width: 390, height: 844 }, 'light', 'sponsor-page-390-light'],
      [{ width: 390, height: 844 }, 'dark', 'sponsor-page-390-dark'],
    ]
    for (const [size, scheme, name] of shots) {
      await open(page, size, scheme, true)
      await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true })
    }
  })
})
