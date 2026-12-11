// test/a11y/masthead-footer.spec.ts
//
// The colophon footer (build spec 5.10, the footerColophon switch), read in the browser on the a11y-masthead build.
// Run by the a11y-masthead project alone.
//
// At 390, 820, 1200 and 1440 pixels, in light and in dark, on the home page (the colophon is the home page's alone; an inner page keeps the new footer):
// - axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules finds nothing, and the page does not scroll sideways
// - the footer is the colophon: the logo and the name, the italic line "Louisiana's chess community since 1915 · US Chess
//   state affiliate · Run by volunteers", one row of links in the spec's order, and "Appearance: Light · Dark ·
//   Automatic"
// - each link goes where src/lib/nav.ts sends it; Donate opens the donation dialog while it has no page of its own
// - the keyboard reaches every control in it, in order, each with a ring, and Light and Dark change the page's theme
//   and say which is chosen
// - nothing in it mentions a printed or mailed card
//
// Reads only.
import AxeBuilder from '@axe-core/playwright'
import type { Locator, Page } from '@playwright/test'
import { SITE, appearanceControl, siteFooter } from './chrome'
import { expect, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const WIDTHS = [390, 820, 1200, 1440] as const
const SCHEMES = ['light', 'dark'] as const
const ROUTES = ['/'] as const

/** The row of links in the spec's order, and where each goes with the switches this build runs. */
const LINKS: readonly [string, string | null][] = [
  ['Tournaments', '/tournaments'],
  ['Clubs', '/clubs'],
  ['Scholastic', '/scholastic'],
  ['News', '/news'],
  ['Champions', '/champions'],
  ['Membership', '/membership'],
  ['Board', '/about/board'],
  ['Bylaws', '/about/bylaws'],
  ['Contact', '/contact'],
  // Donate is a button that opens the donation dialog while the Give page is off.
  ['Donate', null],
]

async function openFooter(page: Page, route: string, width: number, scheme: 'light' | 'dark'): Promise<Locator> {
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
  await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
  await page.goto(route)
  const footer = siteFooter(page)
  await footer.scrollIntoViewIfNeeded()
  await expect(footer).toBeVisible()
  await expect(footer).toHaveAttribute('data-variant', 'colophon')
  await page.evaluate(() => document.fonts.ready)
  return footer
}

for (const scheme of SCHEMES) {
  test.describe(`${scheme} theme`, () => {
    for (const width of WIDTHS) {
      for (const route of ROUTES) {
        test(`the colophon footer at ${width} on ${route}: clean for axe, the spec's words and links in order, no sideways scroll`, async ({ page }, testInfo) => {
          const footer = await openFooter(page, route, width, scheme)
          if (scheme === 'dark') expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(true)
          await expect(footer.getByText("Louisiana's chess community since 1915 · US Chess state affiliate · Run by volunteers")).toBeVisible()
          await expect(footer.getByText('The Louisiana Chess Association')).toBeVisible()
          const nav = footer.getByRole('navigation', { name: 'Footer' })
          const row = nav.locator('a, button')
          await expect(row).toHaveText(LINKS.map(([name]) => name))
          for (const [i, [name, href]] of LINKS.entries()) {
            if (href) await expect(row.nth(i), name).toHaveAttribute('href', href)
            else await expect(row.nth(i), name).toHaveJSProperty('tagName', 'BUTTON')
          }
          // Appearance: Light, Dark, Automatic, in that order, with one chosen.
          const group = appearanceControl(page)
          await expect(group.getByRole('button')).toHaveText(['Light', 'Dark', 'Automatic'])
          await expect(group.locator('[aria-pressed="true"]')).toHaveCount(1)
          // No card: nothing printed or mailed.
          expect(((await footer.innerText()) ?? '').toLowerCase()).not.toMatch(/\bcard\b|printed|mailed/)
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
          // The home page is read whole; an inner page's own body is read by its own specs, so only the footer is here.
          const axe = new AxeBuilder({ page }).withTags(AXE_TAGS)
          const results = await (route === '/' ? axe : axe.include(SITE.footer)).analyze()
          const found = results.violations.map((v) => ({ rule: v.id, nodes: v.nodes.map((n) => `${n.target.map(String).join(' ')} :: ${n.html.replace(/\s+/g, ' ').slice(0, 140)}`) }))
          await testInfo.attach(`axe-colophon-${width}-${scheme}.json`, { body: JSON.stringify(found, null, 2), contentType: 'application/json' })
          expect(found, `axe at ${width} on ${route} in ${scheme}`).toEqual([])
        })
      }

      test(`the keyboard reaches each control of the colophon footer at ${width} in order, each with a ring, and Light and Dark change the theme`, async ({ page }) => {
        const footer = await openFooter(page, '/', width, scheme)
        const controls = footer.locator('a[href], button')
        const count = await controls.count()
        expect(count).toBe(LINKS.length + 3)
        await controls.first().focus()
        for (let i = 0; i < count; i++) {
          const current = controls.nth(i)
          await expect(current).toBeFocused()
          const ring = await current.evaluate((node) => {
            const style = getComputedStyle(node)
            return (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0) || (style.boxShadow !== 'none' && style.boxShadow !== '') || style.textDecorationLine.includes('underline')
          })
          expect(ring, `a ring on control ${i}`).toBe(true)
          if (i < count - 1) await page.keyboard.press('Tab')
        }
        const group = appearanceControl(page)
        await group.getByRole('button', { name: 'Light' }).click()
        await expect(group.getByRole('button', { name: 'Light' })).toHaveAttribute('aria-pressed', 'true')
        expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(false)
        await group.getByRole('button', { name: 'Dark' }).click()
        await expect(group.getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'true')
        expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(true)
      })
    }
  })
}

test("an inner page keeps the new footer with all its links: the colophon is the home page's alone", async ({ page }) => {
  await page.goto('/about')
  const footer = siteFooter(page)
  await expect(footer).toBeVisible()
  await expect(footer).not.toHaveAttribute('data-variant', 'colophon')
  for (const name of ['Scoresheet Scanner', 'Club map', 'Minutes']) await expect(footer.getByRole('link', { name }).first(), name).toBeAttached()
})

test('Donate opens the donation dialog and the focus comes back to it', async ({ page }) => {
  const footer = await openFooter(page, '/', 1200, 'light')
  const donate = footer.getByRole('button', { name: 'Donate' })
  await donate.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(donate).toBeFocused()
})
