// test/a11y/member-targets.spec.ts
//
// Targets on member pages are at least 44 by 44 pixels (WCAG 2.2 target
// size), on a phone 390 pixels wide. On three pages the target change
// touched (the tournament list, one tournament, and the clubs directory),
// every `main a, main button` that is drawn is measured, and the test fails
// on any under 44 either way, naming each one. On the print page of a
// finished event the selects of its toolbar are measured as well (What to
// print and Round; Section is drawn only for an event with more than one
// section, which the seeded event is not), and the test holds that both are.
//
// A link inside running text is exempt: one drawn inline whose nearest
// paragraph, list item, cell, quote or label holds more words than the
// link's own. A block, flex or inline-flex link is never running text.
import type { Locator, Page } from '@playwright/test'
import { expect, openDrawn, test } from './support'

const MIN = 44

const TARGETS = 'main a, main button'

const PAGES: { route: string; drawn: (page: Page) => Locator; targets?: string }[] = [
  { route: '/tournaments', drawn: (page) => page.getByRole('main').getByText('Fixture Saturday Quads').first() },
  { route: '/tournaments/fx-t-open', drawn: (page) => page.getByRole('main').getByRole('heading', { level: 1 }) },
  {
    route: '/clubs',
    // The new directory's list of clubs where the new look is on (the club pages ship on with it), and today's "Visit club" link where it is off.
    drawn: (page) => page.getByRole('main').getByRole('list', { name: 'Clubs, A to Z' }).getByRole('listitem').or(page.getByRole('main').getByRole('link', { name: 'Visit club' })).first(),
    // A Help mark is drawn 24 pixels across and takes its pressable area from a layer that takes no room (HelpMark.tsx, held
    // by test/unit/help-mark.test.tsx), which a box measure cannot see; every other button and link is measured, the map's pins among them.
    targets: `main a, main button:not([data-slot="help-mark"])`,
  },
  {
    route: '/tournaments/fx-t-done/print?what=pairings&round=3',
    drawn: (page) => page.getByRole('main').locator('table tbody tr').first(),
    targets: `${TARGETS}, main select`,
  },
]

/** Every drawn target in main: how many were measured, and those under MIN. */
function measure(page: Page, targets: string) {
  return page.evaluate(({ min, targets }) => {
    const small: string[] = []
    let measured = 0
    for (const el of Array.from(document.querySelectorAll(targets))) {
      const box = el.getBoundingClientRect()
      if (box.width === 0 && box.height === 0) continue
      // A link kept out of sight until it has the keyboard's focus (visually hidden, one pixel) is not drawn.
      if (box.width <= 1 && box.height <= 1) continue
      const style = getComputedStyle(el)
      if (style.visibility === 'hidden' || style.display === 'none') continue
      if (el.tagName === 'A' && style.display === 'inline') {
        const block = el.closest('p, li, dd, td, blockquote, figcaption, label')
        if (block && (block.textContent ?? '').trim() !== (el.textContent ?? '').trim()) continue
      }
      measured++
      if (box.width < min || box.height < min) {
        const name = (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 60)
        small.push(`${el.tagName.toLowerCase()} "${name}" ${Math.round(box.width * 10) / 10} by ${Math.round(box.height * 10) / 10}`)
      }
    }
    return { measured, small }
  }, { min: MIN, targets })
}

test.use({ viewport: { width: 390, height: 844 } })

for (const { route, drawn, targets = TARGETS } of PAGES) {
  test(`every target in main on ${route} is at least ${MIN} by ${MIN} pixels at 390 wide`, async ({ page }) => {
    await openDrawn(page, route, [drawn(page)])
    const { measured, small } = await measure(page, targets)
    expect(measured, `${route} draws targets to measure`).toBeGreaterThan(3)
    expect(small, `targets under ${MIN} by ${MIN} on ${route}`).toEqual([])
    if (targets.includes('select')) expect(await page.getByRole('main').locator('select').count(), `${route} draws its selects`).toBe(2)
  })
}
