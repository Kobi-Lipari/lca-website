// test/a11y/route-focus.spec.ts
//
// What a change of page inside the site does to the scroll and the focus
// (src/components/RouteFocus.tsx), in a browser, on every build that runs
// the shared specs:
//
// - A link followed from the keyboard at the foot of a long page opens the
//   new page at its top, with the focus on the page's h1 inside the main, so
//   a screen reader reads the new page's name. The heading draws no ring,
//   though the keyboard put it there (it matches :focus-visible), and it is
//   not a tab stop once it lets the focus go.
// - The next Tab goes on from the top of the new page to a control, and a
//   control reached by Tab keeps its ring (the new look's ring, on a11y-on).
// - A link inside the old page's main, gone once the new page is drawn,
//   leaves the focus on the new page's heading, not on the page's body.
// - The first page a visit opens is left alone: nothing holds the focus.
//
// Reads only.
import type { Locator, Page } from '@playwright/test'
import { siteFooter, siteHeader } from './chrome'
import { expect, test } from './support'

const ON = 'a11y-on'

/** The page's heading: the first h1 inside the main. */
const mainHeading = (page: Page): Locator => page.locator('main h1').first()

/** What the focused element is, read inside the page. */
async function focused(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null
    if (!el) return null
    const style = getComputedStyle(el)
    return {
      tag: el.tagName.toLowerCase(),
      inMain: !!el.closest('main'),
      firstHeading: el === document.querySelector('main h1'),
      tabindex: el.getAttribute('tabindex'),
      marked: el.hasAttribute('data-route-focus'),
      focusVisible: el.matches(':focus-visible'),
      outlineStyle: style.outlineStyle,
      outlineWidth: style.outlineWidth,
    }
  })
}

/** Scrolls the window to the page's foot and says how far down it is. */
async function toTheFoot(page: Page): Promise<number> {
  return page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight)
    return window.scrollY
  })
}

test.describe('a new page starts at its top, with the focus on its heading', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('the first page of a visit is left alone', async ({ page }) => {
    await page.goto('/contact')
    await expect(mainHeading(page)).toBeVisible()
    const at = await focused(page)
    expect(at?.tag).toBe('body')
    expect(await mainHeading(page).getAttribute('tabindex')).toBeNull()
  })

  test('a footer link followed from the keyboard opens the page at its top with the heading focused and no ring', async ({ page }, testInfo) => {
    await page.goto('/')
    await expect(mainHeading(page)).toBeVisible()
    const link = siteFooter(page).locator('a[href="/contact"]').first()
    await expect(link).toBeVisible()
    await link.focus()
    expect(await toTheFoot(page)).toBeGreaterThan(400)
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/contact$/)
    await expect(mainHeading(page)).toBeFocused()
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
    const at = await focused(page)
    expect(at).toMatchObject({ tag: 'h1', inMain: true, firstHeading: true, tabindex: '-1', marked: true })
    // The keyboard put it there, so it matches :focus-visible, and still it draws no ring.
    expect(at?.focusVisible).toBe(true)
    expect(at?.outlineStyle).toBe('none')

    // The next Tab goes to a control, which draws its ring; the heading is no tab stop now.
    await page.keyboard.press('Tab')
    const next = await focused(page)
    expect(next?.tag).not.toBe('h1')
    expect(next?.tag).not.toBe('body')
    expect(next?.marked).toBe(false)
    if (testInfo.project.name === ON) {
      expect(next?.focusVisible).toBe(true)
      expect(next?.outlineStyle).toBe('solid')
      expect(next?.outlineWidth).toBe('2px')
    }
    expect(await mainHeading(page).getAttribute('tabindex')).toBeNull()
    expect(await mainHeading(page).getAttribute('data-route-focus')).toBeNull()
  })

  test('a header link opens a long page at its top, from wherever the old page was scrolled', async ({ page }) => {
    await page.goto('/contact')
    await expect(mainHeading(page)).toBeVisible()
    const home = siteHeader(page).locator('a[href="/"]').first()
    await expect(home).toBeVisible()
    // Open the long homepage, scroll to its foot, then follow a header link back and forth.
    await home.click()
    await expect(page).toHaveURL(/\/$/)
    await expect(mainHeading(page)).toBeFocused()
    expect(await toTheFoot(page)).toBeGreaterThan(400)
    const contact = siteFooter(page).locator('a[href="/contact"]').first()
    await contact.click()
    await expect(page).toHaveURL(/\/contact$/)
    await expect(mainHeading(page)).toBeFocused()
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
    // Back to the homepage, which is taller than the window: it too opens at its top.
    await siteHeader(page).locator('a[href="/"]').first().click()
    await expect(page).toHaveURL(/\/$/)
    await expect(mainHeading(page)).toBeFocused()
    expect(await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight + 400)).toBe(true)
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
  })

  test('a link inside the old page, gone once the new page is drawn, leaves the focus on the new heading', async ({ page }) => {
    await page.goto('/contact')
    await expect(mainHeading(page)).toBeVisible()
    // Open the homepage from the header first, so the visit's first page is behind us.
    await siteHeader(page).locator('a[href="/"]').first().click()
    await expect(page).toHaveURL(/\/$/)
    await expect(mainHeading(page)).toBeFocused()
    const link = page.locator('main a[href="/membership"]').filter({ visible: true }).first()
    await expect(link).toBeVisible()
    await link.focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/membership$/)
    await expect(mainHeading(page)).toBeFocused()
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
    expect((await focused(page))?.outlineStyle).toBe('none')
  })
})
