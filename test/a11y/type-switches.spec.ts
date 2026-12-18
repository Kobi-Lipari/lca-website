// test/a11y/type-switches.spec.ts
//
// The serifTitles and largerText switches (work list entries W27 and W28), read in a built site. Each switch writes one
// attribute on <html> (src/lib/typeSwitches.ts), so the spec reads which of the two the build holds and checks that
// state, on whichever build runs it:
//
// - With a switch OFF (the site as it ships, on a11y-on and a11y-off): no heading outside the homepage is drawn in
//   Fraunces, and no text of the page body at 390 pixels is bigger than its own class says (a text-sm line is 14 pixels).
//   Nothing a switch does is visible.
// - With serifTitles ON (a build whose VITE_FLAGS name it): every heading of the main pages is in Fraunces at weight 600
//   exactly when it is 20 pixels or larger, at 390 and at 1280, and no title is cut off, runs past the window or takes
//   more than three lines at 390. The titles that take two or more lines at 390 are printed.
// - With largerText ON: at 390, a body line that was 14 pixels is 16, a supporting line is 14, and nothing in the body that is
//   not a button, tab, table, control, label or pill is under 14 (a pill or an uppercase label is 13 at the least); at 640
//   nothing changes.
//
// Reads only. The live pages and the Scholastic look draw their own faces and are not read.
import type { Page, TestInfo } from '@playwright/test'
import { expect, openDrawn, test } from './support'

const ROUTES = [
  '/', '/about', '/membership', '/tournaments', '/clubs', '/clubs/fixture-capital-chess-club', '/scholastic', '/news', '/contact', '/champions',
  '/governance/board', '/governance/bylaws', '/governance/minutes', '/meeting', '/glossary', '/support', '/login', '/register',
  '/forgot-password', '/scanner', '/run-a-tournament', '/sponsor',
] as const

test.use({ reducedMotion: 'reduce' })

interface HeadingRead {
  readonly text: string
  readonly tag: string
  readonly size: number
  readonly weight: number
  readonly serif: boolean
  readonly own: boolean
  readonly lines: number
  readonly cut: boolean
}

/** Every heading of the page body with the face, size and weight it draws, and the lines it takes. */
function readHeadings(page: Page): Promise<HeadingRead[]> {
  return page.evaluate(() => {
    const out: HeadingRead[] = []
    for (const h of Array.from(document.querySelectorAll<HTMLElement>('main h1, main h2, main h3, main h4, main h5, main h6'))) {
      const box = h.getBoundingClientRect()
      if (box.width === 0 || box.height === 0) continue
      const s = getComputedStyle(h)
      const line = parseFloat(s.lineHeight) || parseFloat(s.fontSize) * 1.2
      out.push({
        text: (h.textContent ?? '').trim().slice(0, 60),
        tag: h.tagName.toLowerCase(),
        size: parseFloat(s.fontSize),
        weight: parseInt(s.fontWeight, 10),
        serif: /Fraunces/.test(s.fontFamily),
        // A look that draws its own face, or a heading with inline type of its own (the homepage's), is not this switch's to change.
        own: Boolean(h.closest('[data-theme="live"], [data-theme="scholastic"]')) || /font-family|font-weight/.test(h.getAttribute('style') ?? ''),
        lines: Math.round(box.height / line),
        cut: h.scrollWidth > h.clientWidth + 1,
      })
    }
    return out
  })
}

const state = (page: Page) => page.evaluate(() => ({
  serif: document.documentElement.hasAttribute('data-serif-titles'),
  larger: document.documentElement.hasAttribute('data-larger-text'),
}))

/** Where a title may sit: the page body. Reads each route at the given width and returns what the headings draw. */
async function open(page: Page, route: string, width: number) {
  await page.setViewportSize({ width, height: 844 })
  await openDrawn(page, route, [page.locator('main h1').first()])
  return { state: await state(page), headings: await readHeadings(page) }
}

const wrapped: string[] = []

for (const width of [390, 1280]) {
  for (const route of ROUTES) {
    test(`${route} at ${width}: headings are Fraunces 600 exactly when serifTitles is on and they are 20 pixels or larger`, async ({ page }, testInfo: TestInfo) => {
      const { state: on, headings } = await open(page, route, width)
      expect(headings.length, 'the page has a heading in its body').toBeGreaterThan(0)
      if (!on.serif) {
        // Off: the face is the site's sans everywhere but the homepage, which draws Fraunces on its own.
        if (route !== '/') expect(headings.filter((h) => h.serif && !h.own).map((h) => h.text), 'no Fraunces heading with serifTitles off').toEqual([])
        return
      }
      const wrong = headings.filter((h) => !h.own && (h.size >= 20) !== h.serif).map((h) => `${h.tag} "${h.text}" ${h.size}px serif=${h.serif}`)
      expect(wrong, 'serif exactly from 20 pixels').toEqual([])
      expect(headings.filter((h) => !h.own && h.serif && h.weight !== 600).map((h) => h.text), 'weight 600').toEqual([])
      if (width === 390) {
        const h1 = headings.find((h) => h.tag === 'h1')!
        expect(h1.cut, `the title "${h1.text}" is not cut off`).toBe(false)
        expect(h1.lines, `the title "${h1.text}" takes at most three lines`).toBeLessThanOrEqual(3)
        const sideways = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
        expect(sideways, 'no sideways scroll').toBe(false)
        if (h1.lines > 1) {
          wrapped.push(`${route}: "${h1.text}" takes ${h1.lines} lines at 390`)
          testInfo.annotations.push({ type: 'wrapped title', description: `${route} ${h1.lines} lines` })
        }
      }
    })
  }
}

test.afterAll(() => {
  if (wrapped.length > 0) console.log(`[type] titles that take more than one line at 390:\n  ${wrapped.join('\n  ')}`)
})

/** The text of the page body with the size it draws, for the ones a rule of largerText governs. */
function readText(page: Page) {
  return page.evaluate(() => {
    const skip = 'h1, h2, h3, h4, h5, h6, button, [role="button"], [role="tab"], [role="tablist"], [role="menu"], [role="listbox"], [role="combobox"], label, table, nav, [data-slot="button"], [data-slot="badge"], [data-slot="status-badge"], [data-slot="filter-chip"], [data-slot="date-block"], [data-slot="row-details"], section.bg-brand-navy.border-lca-gold, input, select, textarea, svg, [aria-hidden="true"], .truncate'
    const small: string[] = []
    const sm: number[] = []
    let paragraphs = 0
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('main *'))) {
      if (el.closest(skip) || el.matches(':has(.truncate)')) continue
      const own = Array.from(el.childNodes).some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim().length > 0)
      if (!own) continue
      const box = el.getBoundingClientRect()
      if (box.width === 0 || box.height === 0 || getComputedStyle(el).visibility === 'hidden') continue
      const size = parseFloat(getComputedStyle(el).fontSize)
      const pill = el.classList.contains('rounded-full') || el.classList.contains('uppercase')
      if (el.classList.contains('text-sm') && !el.classList.contains('rounded-full')) sm.push(size)
      if (el.tagName === 'P' || el.tagName === 'LI') paragraphs++
      if (size < (pill ? 13 : 14) - 0.01) small.push(`${el.tagName.toLowerCase()} ${size}px "${(el.textContent ?? '').trim().slice(0, 40)}"`)
    }
    return { small, sm, paragraphs }
  })
}

for (const route of ['/', '/about', '/membership', '/tournaments', '/clubs', '/clubs/fixture-capital-chess-club', '/scholastic', '/news', '/contact', '/glossary'] as const) {
  test(`${route} at 390: text-sm lines are 16 pixels and nothing in the body is under 14 with largerText on, and 14 and untouched with it off`, async ({ page }) => {
    const { state: on } = await open(page, route, 390)
    const read = await readText(page)
    if (on.larger) {
      expect(read.sm.filter((size) => size !== 16), 'every text-sm line of the body is 16 pixels').toEqual([])
      expect(read.small, 'nothing in the body under 14 pixels (13 for a pill or an uppercase label)').toEqual([])
      // From 640 pixels up nothing changes.
      await open(page, route, 640)
      const wide = await readText(page)
      expect(wide.sm.filter((size) => size !== 14), 'a text-sm line is 14 pixels from 640').toEqual([])
    } else {
      expect(read.sm.filter((size) => size !== 14), 'a text-sm line is 14 pixels with largerText off').toEqual([])
    }
  })
}
