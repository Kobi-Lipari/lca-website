// test/a11y/masthead-header.spec.ts
//
// The home page's tucked masthead (build spec 5.1, the mastheadTucked switch) and the phone Menu sheet's two buttons,
// read in the browser on the a11y-masthead build: the a11y-on build's switches, mastheadTucked and footerColophon,
// nothing else. Run by the a11y-masthead project alone.
//
// At 390, 820, 1200 and 1440 pixels, in light and in dark:
// - axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules finds nothing, and the page does not scroll sideways
// - the masthead is drawn in the layout of its width (phone, tablet, desktop) at the height the spec measures (82,
//   127 and 132 pixels: the spec's 125 and 130, and the 2 pixels under the ruled line that give its links room to press), with no strip above it: no date, no since-1915 note and no affiliate line in it
// - the links are the spec's, in order, each going where src/lib/nav.ts sends it; Donate is on the desktop only; Log in
//   is on the logo line from the tablet up; the phone has Join and Search and nothing else in its row
// - each control in it is reached by the keyboard, in the page's order, and shows a focus ring
// - the masthead folds into the condensed bar once it has left the screen, the bar takes its place without moving the
//   page, the masthead is inert while folded, and scrolling back brings the masthead back
// - an inner page keeps the condensed bar and draws no masthead
// - on a phone, the Menu sheet carries Donate in gold and Contact outlined under its sections, and the small line "US
//   Chess state affiliate · since 1915" under them; the sheet is clean for axe too
//
// Reads only.
import AxeBuilder from '@axe-core/playwright'
import type { Locator, Page } from '@playwright/test'
import { expect, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const WIDTHS = [390, 820, 1200, 1440] as const
const SCHEMES = ['light', 'dark'] as const

/** The spec's measured heights, and how far the browser's own rounding may move them. */
const HEIGHT = { phone: 82, tablet: 127, desktop: 132 } as const
const SLACK = 3

const form = (width: number) => (width >= 901 ? 'desktop' : width >= 601 ? 'tablet' : 'phone')

/** The ruled line's words in order, and where each goes (src/lib/nav.ts, with the switches this build runs: newAbout is on, so About goes to the new Board tab). */
const RULED: readonly [string, string][] = [
  ['Tournaments', '/tournaments'],
  ['Clubs', '/clubs'],
  ['Scholastic', '/scholastic'],
  ['News', '/news'],
  ['Champions', '/champions'],
  ['Membership', '/membership'],
  ['About', '/about/board'],
]

async function openHome(page: Page, width: number, scheme: 'light' | 'dark'): Promise<Locator> {
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
  await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
  await page.goto('/')
  const masthead = page.locator('[data-slot="masthead"]')
  await expect(masthead).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  return masthead
}

async function axeFindings(page: Page): Promise<string[]> {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  return results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => `${n.target.map(String).join(' ')} :: ${n.html.replace(/\s+/g, ' ').slice(0, 120)}`).join(' | ')}`)
}

/** Whether a focused control shows a ring: an outline or a shadow the page draws. */
async function ringShown(el: Locator): Promise<boolean> {
  return el.evaluate((node) => {
    const style = getComputedStyle(node)
    const outline = style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0
    const shadow = style.boxShadow !== 'none' && style.boxShadow !== ''
    const underline = style.textDecorationLine.includes('underline')
    return outline || shadow || underline
  })
}

for (const scheme of SCHEMES) {
  test.describe(`${scheme} theme`, () => {
    for (const width of WIDTHS) {
      test.describe(`${width} pixels`, () => {
        const layout = form(width)

        test(`the masthead is the ${layout} layout at about ${HEIGHT[layout]} pixels, with no strip, clean for axe, with no sideways scroll`, async ({ page }, testInfo) => {
          const masthead = await openHome(page, width, scheme)
          if (scheme === 'dark') expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(true)
          await expect(masthead).toHaveAttribute('data-form', layout)
          const box = await masthead.boundingBox()
          expect(box, 'the masthead has a box').not.toBeNull()
          expect(box!.y).toBeLessThanOrEqual(1)
          expect(Math.abs(box!.height - HEIGHT[layout]), `height ${box!.height}`).toBeLessThanOrEqual(SLACK)
          // Nothing of the old strip: no date, no since-1915 note, no affiliate line.
          const words = (await masthead.innerText()).replace(/\s+/g, ' ')
          expect(words).not.toMatch(/December|1915|affiliate|Friday|Saturday/)
          // The one h1 stays the top section's, never the masthead's name.
          await expect(masthead.getByRole('heading')).toHaveCount(0)
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
          const found = await axeFindings(page)
          await testInfo.attach(`axe-masthead-${width}-${scheme}.json`, { body: JSON.stringify(found, null, 2), contentType: 'application/json' })
          expect(found, `axe at ${width} in ${scheme}`).toEqual([])
        })

        test(`its links are the spec's, in order, going where the navigation model sends them`, async ({ page }) => {
          const masthead = await openHome(page, width, scheme)
          const home = masthead.getByRole('link', { name: 'The Louisiana Chess Association, home' })
          await expect(home).toHaveAttribute('href', '/')
          const join = masthead.getByRole('link', { name: 'Join', exact: true })
          await expect(join).toHaveAttribute('href', '/membership')
          await expect(masthead.getByRole('link', { name: 'Search' })).toBeVisible()
          if (layout === 'phone') {
            // One row: Search, the name, Join. No ruled line and no Donate; Log in is the tab bar's.
            await expect(masthead.getByRole('navigation')).toHaveCount(0)
            await expect(masthead.getByRole('link', { name: 'Log in' })).toHaveCount(0)
            await expect(masthead.getByText('Donate')).toHaveCount(0)
            await expect(masthead.locator('[data-slot="masthead-rule"]')).toHaveCount(1)
            await expect(masthead.getByText('Chess Association')).toBeVisible()
            return
          }
          const nav = masthead.getByRole('navigation', { name: 'Main' })
          const links = nav.getByRole('link')
          await expect(links).toHaveText([...RULED.map(([name]) => name), 'Join'])
          for (const [i, [, href]] of RULED.entries()) await expect(links.nth(i)).toHaveAttribute('href', href)
          await expect(masthead.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login')
          if (layout === 'desktop') await expect(masthead.getByText('Donate', { exact: true })).toBeVisible()
          else await expect(masthead.getByText('Donate')).toHaveCount(0)
          // The ruled line: a 3 pixel double rule above and a 1 pixel rule below.
          const rule = await nav.evaluate((el) => {
            const s = getComputedStyle(el)
            return { top: [s.borderTopStyle, s.borderTopWidth], bottom: [s.borderBottomStyle, s.borderBottomWidth] }
          })
          expect(rule).toEqual({ top: ['double', '3px'], bottom: ['solid', '1px'] })
        })

        test(`the keyboard reaches each control in the masthead in order, and each shows a ring`, async ({ page }) => {
          const masthead = await openHome(page, width, scheme)
          const controls = masthead.locator('a[href], button')
          const count = await controls.count()
          expect(count).toBeGreaterThanOrEqual(layout === 'phone' ? 3 : 10)
          // Start before the first control, then Tab through the masthead.
          await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
          await controls.first().focus()
          for (let i = 0; i < count; i++) {
            const current = controls.nth(i)
            await expect(current).toBeFocused()
            expect(await ringShown(current), `a ring on control ${i}`).toBe(true)
            if (i < count - 1) await page.keyboard.press('Tab')
          }
        })

        test(`the masthead folds into the condensed bar when it leaves the screen, and comes back`, async ({ page }) => {
          const masthead = await openHome(page, width, scheme)
          await expect(page.locator('[data-slot="folded-bar"]')).toHaveCount(0)
          const before = await page.evaluate(() => document.querySelector('main')!.getBoundingClientRect().top + window.scrollY)
          await page.evaluate(() => window.scrollTo(0, 600))
          const bar = page.locator('[data-slot="folded-bar"]')
          await expect(bar).toBeVisible()
          const after = await page.evaluate(() => document.querySelector('main')!.getBoundingClientRect().top + window.scrollY)
          expect(after, 'the page does not move when the bar takes the masthead\'s place').toBe(before)
          await expect(bar.getByRole('link', { name: 'Louisiana Chess Association, home' })).toBeVisible()
          const barBox = await bar.boundingBox()
          expect(barBox!.y).toBeLessThanOrEqual(1)
          // The masthead is out of the focus order and out of the tree while it is folded.
          await expect(masthead).toHaveAttribute('inert', '')
          expect(await axeFindings(page)).toEqual([])
          await page.evaluate(() => window.scrollTo(0, 0))
          await expect(bar).toHaveCount(0)
          await expect(masthead).not.toHaveAttribute('inert', '')
        })
      })
    }
  })
}

test.describe('an inner page', () => {
  test('keeps the condensed bar and draws no masthead', async ({ page }) => {
    await page.setViewportSize({ width: 1200, height: 900 })
    await page.goto('/about')
    await expect(page.locator('[data-slot="site-header"]')).toBeVisible()
    await expect(page.locator('[data-slot="masthead"]')).toHaveCount(0)
    await expect(page.locator('[data-slot="folded-bar"]')).toHaveCount(0)
  })
})

for (const scheme of SCHEMES) {
  test.describe(`the phone Menu sheet in ${scheme}`, () => {
    test('has Donate in gold, Contact outlined and the affiliate line, clean for axe', async ({ page }, testInfo) => {
      await openHome(page, 390, scheme)
      await page.locator('[data-slot="menu-tab"], [data-slot="menu-button"]').first().click()
      const sheet = page.locator('[data-slot="menu-sheet"]')
      await expect(sheet).toBeVisible()
      const actions = sheet.locator('[data-slot="menu-sheet-actions"]')
      const donate = actions.getByRole('button', { name: 'Donate' }).or(actions.getByRole('link', { name: 'Donate' }))
      const contact = actions.getByRole('link', { name: 'Contact' })
      await expect(donate).toBeVisible()
      await expect(contact).toHaveAttribute('href', '/contact')
      await expect(actions.getByText('US Chess state affiliate · since 1915')).toBeVisible()
      // The buttons sit side by side, 44 pixels high at least; Donate is filled gold and Contact is not filled.
      const [d, c] = await Promise.all([donate.boundingBox(), contact.boundingBox()])
      expect(d!.height).toBeGreaterThanOrEqual(44)
      expect(c!.height).toBeGreaterThanOrEqual(44)
      expect(Math.abs(d!.y - c!.y)).toBeLessThanOrEqual(1)
      const fills = await Promise.all([donate, contact].map((el) => el.evaluate((n) => getComputedStyle(n).backgroundColor)))
      expect(fills[0]).not.toBe('rgba(0, 0, 0, 0)')
      expect(fills[1]).toBe('rgba(0, 0, 0, 0)')
      // The More card does not repeat them.
      await expect(sheet.locator('[data-slot="menu-sheet-more"]').getByText('Donate', { exact: true })).toHaveCount(0)
      await expect(sheet.locator('[data-slot="menu-sheet-more"]').getByText('Contact', { exact: true })).toHaveCount(0)
      const found = await axeFindings(page)
      await testInfo.attach(`axe-masthead-sheet-${scheme}.json`, { body: JSON.stringify(found, null, 2), contentType: 'application/json' })
      expect(found).toEqual([])
    })
  })
}
