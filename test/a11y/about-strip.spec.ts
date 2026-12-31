// test/a11y/about-strip.spec.ts
//
// The About area's section tabs on the a11y-on build (newAbout on): a thick
// underline in the deeper gold on the tab on screen, plain tabs on a thin rule
// otherwise (src/areas/governance/components/aboutStrip.ts). At 1280 and 390,
// light and dark, on the About page's tabs and, on a phone, on the annual
// meeting page, whose phone row is the same strip:
//
// - one tab is current, by aria-current, with a 3 pixel underline in the gold
//   that reaches 3:1 on the page, its words bolder; the others have no underline
// - the words reach 4.5:1 (axe, colour-contrast) and the strip adds nothing
//   beyond its tabs: no count and no breadcrumb
// - every tab is at least 44 pixels tall and wide, the row still scrolls sideways
//   on a phone and the page never does
// - a tab's keyboard ring is drawn inside the tab, so the row's own scroll does
//   not cut it, and reaches 3:1
//
// The strip's height is attached to the report as before-and-after numbers
// would be read: the row is 44 pixels at every width, as the pills were.
import AxeBuilder from '@axe-core/playwright'
import { expect, openDrawn, test } from './support'

const ON = 'a11y-on'
const ROUTES = [
  { route: '/about', nav: 'About' },
  { route: '/history', nav: 'About' },
  { route: '/about/board', nav: 'About' },
  { route: '/about/champions', nav: 'About' },
] as const

type Rgb = [number, number, number, number]

function parse(color: string): Rgb {
  const m = color.match(/rgba?\(([^)]+)\)/)
  if (!m) throw new Error(`no colour in ${color}`)
  const [r, g, b, a = 1] = m[1].split(/[ ,/]+/).filter(Boolean).map(Number)
  return [r, g, b, a]
}
const lum = ([r, g, b]: Rgb) => {
  const f = (v: number) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}
const ratio = (a: Rgb, b: Rgb) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [1280, 390]) {
    const cases = [...ROUTES.map((r) => ({ ...r })), ...(width < 1024 ? [{ route: '/meeting', nav: 'Governance' }] : [])]
    for (const { route, nav } of cases) {
      test(`${route} at ${width}, ${scheme}: the current tab has the thick gold underline and the strip holds its contrast, size and scroll`, async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== ON, 'newAbout is on in the a11y-on build only')
        await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
        await page.setViewportSize({ width, height: 900 })
        const row = page.locator('nav[data-slot="about-strip"]')
        await openDrawn(page, route, [row])
        await expect(row).toHaveAttribute('aria-label', nav)
        await page.evaluate(() => document.fonts.ready)

        const facts = await row.evaluate((el) => {
          const ground = (node: Element | null): string => {
            for (let n = node; n; n = n.parentElement) {
              const c = getComputedStyle(n).backgroundColor
              if (!/rgba\(0, 0, 0, 0\)|transparent/.test(c)) return c
            }
            return 'rgb(255, 255, 255)'
          }
          const links = [...el.querySelectorAll('a')].map((a) => {
            const s = getComputedStyle(a)
            const b = a.getBoundingClientRect()
            return { name: (a.textContent ?? '').trim(), current: a.getAttribute('aria-current'), border: s.borderBottomWidth, borderColor: s.borderBottomColor, weight: s.fontWeight, h: b.height, w: b.width }
          })
          const r = el.getBoundingClientRect()
          return { links, ground: ground(el), height: r.height, scrollW: el.scrollWidth, clientW: el.clientWidth, text: (el as HTMLElement).innerText.replace(/\s+/g, ' ').trim(), page: [document.documentElement.scrollWidth, window.innerWidth] }
        })

        const current = facts.links.filter((l) => l.current === 'page')
        expect(current, 'one current tab').toHaveLength(1)
        expect(current[0].border).toBe('3px')
        expect(ratio(parse(current[0].borderColor), parse(facts.ground)), 'the underline on the page').toBeGreaterThanOrEqual(3)
        expect(Number(current[0].weight), 'bolder').toBeGreaterThanOrEqual(600)
        for (const l of facts.links.filter((x) => x.current !== 'page')) {
          expect(parse(l.borderColor)[3], `${l.name} has no underline`).toBe(0)
          expect(Number(l.weight), `${l.name} is the plain weight`).toBeLessThan(600)
        }
        for (const l of facts.links) {
          expect(l.h, `${l.name} is 44 tall`).toBeGreaterThanOrEqual(44)
          expect(l.w, `${l.name} is 44 wide`).toBeGreaterThanOrEqual(44)
        }
        expect(facts.text, 'nothing but the tabs').toBe(facts.links.map((l) => l.name).join(' '))
        expect(facts.page[0], 'the page does not scroll sideways').toBeLessThanOrEqual(facts.page[1])
        if (width === 390) expect(facts.scrollW, 'the row scrolls sideways on a phone').toBeGreaterThan(facts.clientW)
        expect(facts.height, 'the row is no taller than the pills were, plus the dark rule').toBeLessThanOrEqual(46)
        await testInfo.attach('strip-height.json', { body: JSON.stringify({ route, width, scheme, height: facts.height }), contentType: 'application/json' })

        const axe = await new AxeBuilder({ page }).include('nav[data-slot="about-strip"]').withRules(['color-contrast']).analyze()
        expect(axe.violations).toEqual([])
        expect(axe.passes.map((p) => p.id)).toContain('color-contrast')
      })
    }
  }

  test(`${scheme}: a tab's ring is drawn inside it, whole, and reaches 3:1`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== ON, 'newAbout is on in the a11y-on build only')
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    await page.setViewportSize({ width: 1280, height: 900 })
    const row = page.locator('nav[data-slot="about-strip"]')
    await openDrawn(page, '/about/board', [row])
    await row.getByRole('link', { name: 'Bylaws and rules' }).focus()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Tab')
    const ring = await row.evaluate((el) => {
      const a = document.activeElement as HTMLElement
      const s = getComputedStyle(a)
      const b = a.getBoundingClientRect()
      const n = el.getBoundingClientRect()
      const ground = (node: Element | null): string => {
        for (let x = node; x; x = x.parentElement) {
          const c = getComputedStyle(x).backgroundColor
          if (!/rgba\(0, 0, 0, 0\)|transparent/.test(c)) return c
        }
        return 'rgb(255, 255, 255)'
      }
      return { name: a.textContent, inRow: el.contains(a), width: s.outlineWidth, style: s.outlineStyle, offset: s.outlineOffset, color: s.outlineColor, top: b.top - n.top, bottom: n.bottom - b.bottom, ground: ground(el) }
    })
    expect(ring.inRow).toBe(true)
    expect(ring.name).toBe('Bylaws and rules')
    expect([ring.width, ring.style, ring.offset]).toEqual(['2px', 'solid', '-5px'])
    // The ring's outer edge is 3 pixels inside the tab's box, so the row's clip cannot reach it.
    expect(ring.top).toBeGreaterThanOrEqual(0)
    expect(ring.bottom).toBeGreaterThanOrEqual(0)
    expect(ratio(parse(ring.color), parse(ring.ground)), 'the ring on the page').toBeGreaterThanOrEqual(3)
  })
}
