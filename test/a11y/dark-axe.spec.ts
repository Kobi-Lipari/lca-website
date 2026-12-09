// test/a11y/dark-axe.spec.ts
//
// Axe in dark mode on the public pages and the dashboard, at 390 and 1280
// pixels (decision 124, dark option A: navy continuity).
//
// It runs on the a11y-on build (newLook on) with a dark device, so <html>
// carries .dark and the option A tokens apply. On a11y-off nothing turns dark
// (tokens.spec.ts proves it), so it skips there. Each page is checked with the
// WCAG 2.0, 2.1 and 2.2 A and AA rules, colour contrast and target size among
// them, and every finding fails the test; the findings are printed and
// attached, so a run is also the record of what is left. The admin pages are
// read in dark mode by admin-lists-names.spec.ts, which this file does not
// repeat; the pages here are the ones that spec does not open.
//
// Each page is also checked for the lines of decision 124: the page's own
// dividers are not drawn with a colour fainter than 3:1 on the ground they
// sit on, which a rule on computed borders catches where axe does not look.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { navPersona } from '../unit/fixtures/navPersonas'
import { expect, openDrawn, test } from './support'
import { signInAs, waitForMemberAnswers } from './signedIn'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

const PUBLIC = [
  { name: 'home', route: '/', drawn: 'main' },
  { name: 'tournaments calendar', route: '/tournaments', drawn: 'main' },
  { name: 'tournaments map', route: '/tournaments', drawn: 'main', before: async (page: Page) => page.getByRole('button', { name: 'Map', exact: true }).click() },
  { name: 'clubs', route: '/clubs', drawn: 'main' },
  { name: 'membership', route: '/membership', drawn: 'main' },
  { name: 'about', route: '/about', drawn: 'main' },
  { name: 'governance', route: '/governance/board', drawn: 'main' },
  { name: 'news', route: '/news', drawn: 'main' },
  { name: 'contact', route: '/contact', drawn: 'main' },
  { name: 'login', route: '/login', drawn: 'main' },
  { name: 'register', route: '/register', drawn: 'main' },
] as const

/** The WCAG ratio of two rgb() strings, ignoring alpha (the lines checked here are solid in dark mode). */
function ratio(a: number[], b: number[]): number {
  const lin = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  const lum = (c: number[]) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2])
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

async function findings(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  return results.violations.map((v) => ({ rule: v.id, nodes: v.nodes.map((n) => `${n.target.map(String).join(' ')} :: ${n.html.replace(/\s+/g, ' ').slice(0, 120)}`) }))
}

/**
 * Every element of the page that draws a border or a divider, with the colour
 * it draws it in and the nearest opaque ground behind it. Lines that are
 * transparent or have no width are skipped; one that is translucent is
 * blended over the ground first.
 */
async function faintLines(page: Page) {
  return page.evaluate(() => {
    const parse = (s: string): number[] | null => {
      const m = s.match(/rgba?\(([^)]+)\)/)
      if (!m) return null
      const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number)
      return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]
    }
    const groundOf = (el: Element): number[] => {
      for (let e: Element | null = el; e; e = e.parentElement) {
        const c = parse(getComputedStyle(e).backgroundColor)
        if (c && c[3] === 1) return c
      }
      return [19, 28, 49, 1]
    }
    const out: Array<{ at: string; side: string; colour: number[]; ground: number[] }> = []
    for (const el of Array.from(document.querySelectorAll('body *'))) {
      const s = getComputedStyle(el)
      if (s.visibility === 'hidden' || s.display === 'none') continue
      const box = el.getBoundingClientRect()
      if (box.width === 0 || box.height === 0) continue
      // A line drawn over a photo or a gradient has no single ground to measure against.
      if (s.backgroundImage !== 'none') continue
      for (const side of ['Top', 'Right', 'Bottom', 'Left'] as const) {
        const width = parseFloat(s[`border${side}Width` as 'borderTopWidth'])
        const style = s[`border${side}Style` as 'borderTopStyle']
        if (!(width > 0) || style === 'none' || style === 'hidden') continue
        const colour = parse(s[`border${side}Color` as 'borderTopColor'])
        if (!colour || colour[3] === 0) continue
        // A ring a pin or a dot draws round itself (2px or more) and a tinted pill's edge in its own fill are shapes, not dividers or outlines.
        if (width >= 2) continue
        const fill = parse(s.backgroundColor)
        if (fill && fill[3] === 1 && fill[0] === colour[0] && fill[1] === colour[1] && fill[2] === colour[2]) continue
        const ground = groundOf(el.parentElement ?? el)
        const blended = colour.slice(0, 3).map((c, i) => Math.round(c * colour[3] + ground[i] * (1 - colour[3])))
        out.push({ at: `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.split(/\s+/).slice(0, 3).join('.') : ''}`, side, colour: blended, ground })
      }
    }
    return out
  })
}

test.use({ colorScheme: 'dark', reducedMotion: 'reduce' })

for (const width of [390, 1280]) {
  for (const p of PUBLIC) {
    test(`${p.name} at ${width} in dark mode: nothing for axe`, async ({ page, external }, testInfo) => {
      test.skip(testInfo.project.name !== 'a11y-on', 'only the a11y-on build has dark mode')
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      await page.setViewportSize({ width, height: 844 })
      await openDrawn(page, p.route, [page.locator(p.drawn)])
      if ('before' in p) await p.before(page)
      await page.evaluate(() => document.fonts.ready)
      expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(true)

      const found = await findings(page)
      await testInfo.attach(`axe-dark-${p.name.replace(/ /g, '-')}-${width}.json`, { body: JSON.stringify(found, null, 2), contentType: 'application/json' })
      expect(found, `axe findings on ${p.name} at ${width}`).toEqual([])

      // Lines on a ground of the page: solid ones reach 3:1 (the dark look draws every line in the hairline or a brighter one).
      // A border exactly the colour of its ground is no line at all (a dot's own ring), so it is left out.
      const faint = (await faintLines(page)).filter((l) => {
        const r = ratio(l.colour, l.ground.slice(0, 3))
        return r > 1 && r < 3
      })
      await testInfo.attach(`lines-dark-${p.name.replace(/ /g, '-')}-${width}.json`, { body: JSON.stringify(faint, null, 2), contentType: 'application/json' })
      expect(faint.map((l) => `${l.side} of ${l.at}: ${l.colour.join(',')} on ${l.ground.slice(0, 3).join(',')}`), `lines under 3:1 on ${p.name} at ${width}`).toEqual([])

      expect(errors, 'script errors on the page').toEqual([])
      expect(external, 'requests to hosts other than the local server').toEqual([])
    })
  }

  test(`the dashboard at ${width} in dark mode, signed in as a member: nothing for axe`, async ({ page, external, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== 'a11y-on', 'only the a11y-on build has dark mode')
    await page.setViewportSize({ width, height: 844 })
    const visit = await signInAs(page, navPersona('admin'), baseURL!)
    await page.goto('/dashboard')
    await waitForMemberAnswers(visit)
    await expect(page.locator('main')).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(true)
    const found = await findings(page)
    await testInfo.attach(`axe-dark-dashboard-${width}.json`, { body: JSON.stringify(found, null, 2), contentType: 'application/json' })
    expect(found, `axe findings on the dashboard at ${width}`).toEqual([])
    expect(external, 'requests to hosts other than the local server').toEqual([])
  })
}
