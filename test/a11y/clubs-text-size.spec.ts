// test/a11y/clubs-text-size.spec.ts
//
// The new club page on a phone with the text at twice its own size, on the
// clubs build alone (the a11y-clubs project; see test/a11y/global-setup.ts),
// for a visitor who is signed out: at 390 by 844, with the page's text at
// 200 percent, each fixture club's page at its short address does not
// scroll sideways, and nothing on it, the site's header and footer
// included, is wider than the window, with Contact's Help shut and open.
// It is measured as test/a11y/clubs-reflow.spec.ts measures: the page's
// scroll width against its client width, and each box's right edge against
// the client width, a box inside a part that scrolls on its own (the
// section nav's row) or clips what overflows it (the cover, the map) being
// measured by that part instead; and no box, the site's header, footer and
// the dock's tab bar included, is cut off at the window's left edge, but the
// skip link, kept off the left edge on purpose until it has the focus.
//
// Three parts once ran past the window there: the footer's Appearance
// control, its three buttons in one row 203 pixels past it, the second
// fixture club's event state, a tag kept on one line, 60 pixels past it, and
// the tab bar's Tournaments label, from 24 pixels past its left edge.
//
// Reads only.
import type { Page, TestInfo } from '@playwright/test'
import { expect, openDrawn, test } from './support'
import { A11Y_CLUBS_VARIANT } from './global-setup'

const FIXTURE_CLUBS = [
  { slug: 'fixture-capital-chess-club', name: 'Fixture Capital Chess Club' },
  { slug: 'fixture-north-chess-club', name: 'Fixture North Chess Club' },
] as const

/** The page's text at twice its own size, as a person who sets a larger text size sees it. */
const TEXT_TWICE = '200%'

function onlyClubs(testInfo: TestInfo) {
  test.skip(testInfo.project.name !== A11Y_CLUBS_VARIANT.name, 'the new club pages are drawn on the clubs build alone')
}

/**
 * The page's scroll width, the window's width, every box past the window's right edge that no part holds, and every
 * box cut off at its left edge that no part holds, but the skip link.
 */
function measure(page: Page) {
  return page.evaluate(() => {
    const room = document.documentElement.clientWidth
    /** A part that scrolls on its own or clips what overflows it. */
    const holds = (el: Element) => ['auto', 'scroll', 'hidden', 'clip'].includes(getComputedStyle(el).overflowX)
    const wide: string[] = []
    const cut: string[] = []
    for (const el of Array.from(document.body.querySelectorAll('*'))) {
      const box = el.getBoundingClientRect()
      if (box.width === 0 || box.height === 0) continue
      let holder: Element | null = null
      for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) {
        if (holds(up)) {
          holder = up
          break
        }
      }
      if (holder) continue
      const name = `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${el.getAttribute('data-slot') ? `[data-slot=${el.getAttribute('data-slot')}]` : ''}`
      if (box.right > room + 0.5) wide.push(`${name} from ${Math.round(box.left)} to ${Math.round(box.right)}`)
      // The skip link is kept off the left edge on purpose until it has the focus.
      if (box.left < -0.5 && !el.closest('[data-skip-link]')) cut.push(`${name} from ${Math.round(box.left)} to ${Math.round(box.right)}`)
    }
    return { scroll: document.documentElement.scrollWidth, room, wide, cut }
  })
}

for (const club of FIXTURE_CLUBS) {
  test(`${club.slug} at 390 by 844 with the text at 200 percent, with Contact's Help shut and open, does not scroll sideways, and nothing on it, the site's header and footer included, is wider than the window`, async ({ page, external }, testInfo) => {
    onlyClubs(testInfo)
    await page.setViewportSize({ width: 390, height: 844 })
    const help = page.locator('#contact').getByRole('button', { name: 'Help', exact: true })
    await openDrawn(page, `/clubs/${club.slug}`, [page.getByRole('heading', { level: 1, name: club.name, exact: true }), help])
    await page.evaluate((size) => {
      document.documentElement.style.fontSize = size
    }, TEXT_TWICE)
    await page.evaluate(() => document.fonts.ready)
    for (const shown of ['shut', 'open'] as const) {
      if (shown === 'open') {
        await help.click()
        await expect(page.getByRole('region', { name: 'Help with Contact', exact: true })).toBeVisible()
      }
      const m = await measure(page)
      expect(m.wide, `Help ${shown}`).toEqual([])
      expect(m.cut, `Help ${shown}: cut off at the left`).toEqual([])
      expect(m.scroll, `Help ${shown}: scroll width ${m.scroll} in a window ${m.room} wide`).toBeLessThanOrEqual(m.room)
    }
    expect(external).toEqual([])
  })
}
