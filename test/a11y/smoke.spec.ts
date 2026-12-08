// test/a11y/smoke.spec.ts
//
// Loads the homepage on both accessibility test builds (a11y-on with newLook
// and themeHeritage, a11y-off with no switches) and runs axe on it, with the
// WCAG 2.0, 2.1 and 2.2 A and AA rules.
//
// Every violation axe finds is printed and attached to the report. A
// violation fails the test unless known-violations.json lists it (rule id,
// selector, build and page): those are the issues the site has today with
// every switch off, kept visible rather than ignored. The full axe sweep of
// step 32 (WS01 acceptance criterion 1, test/a11y/scopes.spec.ts) found none
// of them under the new look and took the a11y-on entries out, so on that
// build any finding fails. A listed issue that no longer appears is
// reported, so the list can be trimmed.
//
// The page must also load without a script error and without asking any host
// other than the local server for anything.
//
// An unknown address, /no-such-page, is read on both builds too. On a11y-on,
// where the chrome is on, it draws the Page not found page (the chrome design
// review that followed decision 118): axe finds nothing on it on a light and
// on a dark device, at 1280 and 390 pixels, its Home and Tournaments buttons
// and its link to the search (siteSearch is on there) are each at least 44
// pixels tall, and at 320 pixels the page does not scroll sideways. On
// a11y-off, where the chrome is off, the address draws nothing in the main
// area, as before. Nothing here goes in known-violations.json.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { expect, openDrawn, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

interface Finding {
  project: string
  route: string
  rule: string
  impact: string | null
  selector: string
  help: string
  /** The start of the element's HTML, to say which element it is. */
  html: string
}

interface KnownList {
  comment: string
  violations: Array<Omit<Finding, 'help' | 'impact' | 'html'> & { impact?: string | null; help?: string }>
}

const known = JSON.parse(readFileSync(join(import.meta.dirname, 'known-violations.json'), 'utf8')) as KnownList

const sameIssue = (a: { project: string; route: string; rule: string; selector: string }, b: typeof a) =>
  a.project === b.project && a.route === b.route && a.rule === b.rule && a.selector === b.selector

for (const route of ['/']) {
  test(`${route} loads and axe reports no new violations`, async ({ page, external }, testInfo) => {
    const project = testInfo.project.name
    const scriptErrors: string[] = []
    page.on('pageerror', (err) => scriptErrors.push(err.message))

    // A page whose data request failed draws its empty state, with less for axe to check: it is loaded once more.
    await openDrawn(page, route, [page.locator('main')])

    const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
    const found: Finding[] = results.violations.flatMap((v) =>
      v.nodes.map((n) => ({
        project,
        route,
        rule: v.id,
        impact: v.impact ?? null,
        selector: n.target.map(String).join(' '),
        help: v.help,
        html: n.html.replace(/\s+/g, ' ').slice(0, 160),
      })),
    )

    const listed = known.violations.filter((k) => k.project === project && k.route === route)
    const fresh = found.filter((f) => !listed.some((k) => sameIssue(k, f)))
    const gone = listed.filter((k) => !found.some((f) => sameIssue(k, f)))

    const report = [
      `axe on ${route} (${project}): ${results.passes.length} rules passed, ${found.length} violation(s) found, ${found.length - fresh.length} of them known.`,
      ...found.map((f) => `  ${listed.some((k) => sameIssue(k, f)) ? 'known' : 'NEW  '} ${f.rule} (${f.impact ?? 'no impact given'}) at ${f.selector}: ${f.help}\n        ${f.html}`),
      ...gone.map((k) => `  fixed ${k.rule} at ${k.selector}: listed in known-violations.json but not found on this run; remove it once it no longer appears`),
    ].join('\n')
    console.log(report)
    await testInfo.attach(`axe-${project}${route === '/' ? '-home' : route.replace(/\//g, '-')}.json`, {
      body: JSON.stringify({ found, fresh, gone }, null, 2),
      contentType: 'application/json',
    })
    for (const k of gone) testInfo.annotations.push({ type: 'fixed', description: `${k.rule} at ${k.selector}` })

    expect(fresh, report).toEqual([])
    expect(scriptErrors, 'script errors on the page').toEqual([])
    expect(external, 'requests to hosts other than the local server').toEqual([])
  })
}

const UNKNOWN = '/no-such-page'

test.describe('an unknown address', () => {
  test.use({ reducedMotion: 'reduce' })

  for (const scheme of ['light', 'dark'] as const) {
    test(`a11y-on draws the Page not found page on a ${scheme} device, and axe finds nothing on it at 1280 and 390 pixels`, async ({ page, external }, testInfo) => {
      test.skip(testInfo.project.name !== 'a11y-on', 'the chrome is on on the a11y-on build only')
      const scriptErrors: string[] = []
      page.on('pageerror', (err) => scriptErrors.push(err.message))
      await page.emulateMedia({ colorScheme: scheme })
      const main = page.locator('main')
      const heading = main.getByRole('heading', { level: 1, name: 'Page not found' })
      const targets = [
        main.getByRole('link', { name: 'Home', exact: true }),
        main.getByRole('link', { name: 'Tournaments', exact: true }),
        main.getByRole('link', { name: 'Search the site', exact: true }),
      ]
      const findings: string[] = []
      const wrong: string[] = []
      for (const width of [1280, 390]) {
        await page.setViewportSize({ width, height: 900 })
        await openDrawn(page, UNKNOWN, [heading, ...targets])
        await page.evaluate(() => document.fonts.ready)
        const dark = await page.evaluate(() => document.documentElement.classList.contains('dark'))
        if (dark !== (scheme === 'dark')) wrong.push(`${width} pixels: .dark on <html> is ${dark}`)
        for (const target of targets) {
          const box = await target.boundingBox()
          if (!box || box.height < 44) wrong.push(`${width} pixels: ${await target.textContent()} is ${box?.height ?? 0} pixels tall`)
        }
        const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
        findings.push(...results.violations.flatMap((v) => v.nodes.map((n) => `${width} pixels: ${v.id} (${v.impact ?? 'no impact given'}) at ${n.target.map(String).join(' ')}: ${v.help}`)))
      }
      const report = [`axe on ${UNKNOWN} (a11y-on, ${scheme}): ${findings.length} finding(s).`, ...findings.map((f) => `  ${f}`)].join('\n')
      console.log(report)
      expect(wrong).toEqual([])
      expect(findings, report).toEqual([])
      expect(scriptErrors, 'script errors on the page').toEqual([])
      expect(external, 'requests to hosts other than the local server').toEqual([])
    })
  }

  test('a11y-on at 320 pixels: the Page not found page does not scroll sideways, on a light or a dark device', async ({ page, external }, testInfo) => {
    test.skip(testInfo.project.name !== 'a11y-on', 'the chrome is on on the a11y-on build only')
    await page.setViewportSize({ width: 320, height: 568 })
    const heading = page.locator('main').getByRole('heading', { level: 1, name: 'Page not found' })
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await openDrawn(page, UNKNOWN, [heading])
      await page.evaluate(() => document.fonts.ready)
      const sideways = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(sideways, `${scheme}: the page is wider than the window by ${sideways} pixels`).toBeLessThanOrEqual(0)
    }
    expect(external, 'requests to hosts other than the local server').toEqual([])
  })

  test('a11y-off draws nothing in the main area at an unknown address, as before', async ({ page, external }, testInfo) => {
    test.skip(testInfo.project.name !== 'a11y-off', 'the chrome is off on the a11y-off build only')
    await page.goto(UNKNOWN)
    await page.waitForLoadState('networkidle')
    await expect(page.locator('main')).toHaveCount(1)
    await expect(page.locator('main')).toHaveText('')
    await expect(page.getByRole('heading', { name: 'Page not found' })).toHaveCount(0)
    expect(external, 'requests to hosts other than the local server').toEqual([])
  })
})
