// test/a11y/scanner.spec.ts
//
// The scanner's signed-in screens (WS15 criterion 26), on the scanner
// fixture (/__fixtures/scanner, src/pages/fixtures/ScannerFixturePage.tsx),
// since the browser-test servers cannot sign in: the review, the review
// with its fix panel open, the finish card, and My games as cards and as a
// list. At 1280 and 390 pixels, in the light look and in dark mode:
//
// - axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules finds nothing on the
//   fixture's screens, before and after the fix panel opens;
// - every control drawn on them is at least 44 by 44 pixels (a radio or a
//   checkbox is measured by the label that holds it, which is what a tap
//   lands on; a link inside running text is exempt, as in
//   member-targets.spec.ts);
// - each game's state is in words beside its colour;
// - the boards draw piece images, never letters.
//
// It runs on the a11y-on build, which has dark mode and turns scanner2 on;
// on a11y-off it is skipped. Reads only: the clicks change the page in the
// browser and send nothing.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const FIXTURE = '[data-fixture="scanner"]'
const MIN = 44

/** Opens the fixture and waits for its screens and fonts, so every box is final. */
async function openFixture(page: Page) {
  await page.goto('/__fixtures/scanner')
  const root = page.locator(FIXTURE)
  await expect(root.getByRole('heading', { level: 1, name: 'Fixture: scanner' })).toBeVisible()
  await expect(root.locator('[data-slot="move-list"]').first()).toBeVisible()
  await expect(root.locator('[data-slot="finish-card"]')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  return root
}

/** Every axe finding on the fixture's screens, one line each. */
async function findings(page: Page): Promise<string[]> {
  const results = await new AxeBuilder({ page }).include(FIXTURE).withTags(AXE_TAGS).analyze()
  return results.violations.flatMap((v) =>
    v.nodes.map((n) => {
      const data = (n.any[0]?.data ?? {}) as { fgColor?: string; bgColor?: string; contrastRatio?: number }
      const colours = data.contrastRatio ? ` ${data.fgColor} on ${data.bgColor}, ${data.contrastRatio}:1` : ''
      return `${v.id} at ${n.target.map(String).join(' ')}${colours}`
    }),
  )
}

/** Every drawn control on the fixture's screens under MIN either way. */
function smallTargets(page: Page) {
  return page.evaluate(
    ({ min, root }) => {
      const scope = document.querySelector(root)!
      const small: string[] = []
      let measured = 0
      const controls = scope.querySelectorAll('a, button, select, input:not([type="radio"]):not([type="checkbox"]), label:has(> input[type="radio"]), label:has(> input[type="checkbox"]), [role="link"], [role="tab"]')
      for (const el of Array.from(controls)) {
        const box = el.getBoundingClientRect()
        if (box.width <= 1 && box.height <= 1) continue
        const style = getComputedStyle(el)
        if (style.visibility === 'hidden' || style.display === 'none' || el.closest('[hidden]')) continue
        // Out of the tab order on purpose: the photo's cell buttons, which every move's full-size button in the list stands in for (WCAG 2.5.8).
        if (el.getAttribute('tabindex') === '-1') continue
        if (el.tagName === 'A' && style.display === 'inline') {
          const block = el.closest('p, li, dd, td, blockquote, figcaption, label')
          if (block && (block.textContent ?? '').trim() !== (el.textContent ?? '').trim()) continue
        }
        measured++
        if (box.width < min || box.height < min) {
          const name = (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 60)
          small.push(`${el.tagName.toLowerCase()} "${name}" ${Math.round(box.width)} by ${Math.round(box.height)}`)
        }
      }
      return { measured, small }
    },
    { min: MIN, root: FIXTURE },
  )
}

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [1280, 390]) {
    test.describe(`the scanner's screens, ${scheme}, at ${width}`, () => {
      test.use({ colorScheme: scheme, reducedMotion: 'reduce', viewport: { width, height: 900 } })

      test('axe finds nothing on the review, the finish card and My games, and nothing once the fix panel is open', async ({ page, external }, testInfo) => {
        test.skip(testInfo.project.name !== 'a11y-on', 'the a11y-on build has dark mode and turns scanner2 on')
        const errors: string[] = []
        page.on('pageerror', (e) => errors.push(e.message))
        const root = await openFixture(page)
        expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(scheme === 'dark')

        const before = await findings(page)
        await testInfo.attach(`axe-scanner-${scheme}-${width}.json`, { body: JSON.stringify(before, null, 2), contentType: 'application/json' })
        expect(before, 'axe findings on the scanner fixture').toEqual([])

        // On a phone the review opens on its Moves tab; either way the move list is drawn.
        const review = root.locator('[data-fixture-part="review"]')
        await review.locator('[data-slot="move-list"] button[data-state="check-this"]').first().click()
        await expect(review.locator('[data-slot="fix-panel"]')).toBeVisible()
        const open = await findings(page)
        await testInfo.attach(`axe-scanner-fix-${scheme}-${width}.json`, { body: JSON.stringify(open, null, 2), contentType: 'application/json' })
        expect(open, 'axe findings with the fix panel open').toEqual([])

        expect(errors, 'script errors on the page').toEqual([])
        expect(external, 'requests to hosts other than the local server').toEqual([])
      })

      test(`every control is at least ${MIN} by ${MIN} pixels`, async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== 'a11y-on', 'the a11y-on build turns scanner2 on')
        await openFixture(page)
        const { measured, small } = await smallTargets(page)
        expect(measured, 'controls measured').toBeGreaterThan(40)
        expect(small, `controls under ${MIN} by ${MIN}`).toEqual([])
      })
    })
  }
}

test.describe('words and pictures', () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test("each game's state is in words, and every board draws piece images, never letters", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'a11y-on', 'the a11y-on build turns scanner2 on')
    const root = await openFixture(page)
    const badges = await root.locator('[data-fixture-part^="my-games"] [data-status-words]').evaluateAll((els) => els.map((el) => (el as HTMLElement).innerText.trim()))
    expect(badges.length).toBeGreaterThan(4)
    for (const words of badges) expect(words).not.toBe('')
    expect(badges).toEqual(expect.arrayContaining(['Checked', 'Draft · 1 to check']))

    const boards = await root.locator('[data-slot="board-at-move"][role="img"]').evaluateAll((els) =>
      els.map((el) => ({ label: el.getAttribute('aria-label') ?? '', text: (el as HTMLElement).innerText.trim(), pieces: el.querySelectorAll('img[data-piece]').length })),
    )
    expect(boards.length).toBeGreaterThan(3)
    for (const board of boards) {
      expect(board.label, 'a board names its position').not.toBe('')
      expect(board.text, `${board.label} draws no letters`).toBe('')
      expect(board.pieces, `${board.label} draws pieces`).toBeGreaterThan(0)
    }
  })
})
