// test/a11y/scholastic-scopes.spec.ts
//
// The Scholastic page in every look, the way test/a11y/scopes.spec.ts reads
// the other pages (its matrix is pinned at 52 tests, so this page has its own
// file): axe with the WCAG A and AA tags at 1280 and 390 pixels, on the
// a11y-scholastic build, where the page draws its own scholastic scope.
//
// The looks: scholastic (as drawn) on a light device (cream) and on a dark one (the dark look's navy, since the page
// follows the site's Light, Dark or Automatic choice), and the scope's data-theme set to base on a light and a
// dark device, to live, and to heritage, as the AC1 matrix does for the pages
// that draw a scope of their own. The ground each look paints is checked
// before axe runs. Every finding fails the test whatever its impact. Reads
// only; every other build skips these tests.
import AxeBuilder from '@axe-core/playwright'
import { expect, openDrawn, test } from './support'

const BUILD = 'a11y-scholastic'
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const WIDTHS = [1280, 390] as const

const LOOKS = [
  { name: 'scholastic', scheme: 'light', theme: 'scholastic', ground: 'rgb(255, 250, 241)' },
  { name: 'scholastic on a dark device', scheme: 'dark', theme: 'scholastic', ground: 'rgb(19, 28, 49)' },
  { name: 'base', scheme: 'light', theme: '', ground: 'rgb(255, 255, 255)' },
  { name: 'base on a dark device', scheme: 'dark', theme: '', ground: 'rgb(19, 28, 49)' },
  { name: 'live', scheme: 'light', theme: 'live', ground: 'rgb(7, 11, 20)' },
  { name: 'heritage', scheme: 'light', theme: 'heritage', ground: 'rgb(255, 255, 255)' },
  { name: 'heritage on a dark device', scheme: 'dark', theme: 'heritage', ground: 'rgb(19, 28, 49)' },
] as const

test.use({ reducedMotion: 'reduce' })

for (const look of LOOKS) {
  test(`/scholastic, ${look.name}, at 1280 and 390 pixels`, async ({ page, external }, testInfo) => {
    test.skip(testInfo.project.name !== BUILD, 'the Scholastic page is read on the a11y-scholastic build only')
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.emulateMedia({ colorScheme: look.scheme })
    const found: string[] = []
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 })
      await openDrawn(page, '/scholastic', [page.getByRole('heading', { level: 1, name: 'Scholastic' }), page.locator('main').getByText('Fixture Fall Open').first()])
      await page.evaluate(() => document.fonts.ready)
      const worn = await page.evaluate((theme) => {
        const scope = document.querySelector('main [data-layout="scholastic"]')
        if (!scope) throw new Error('the page has no scholastic scope')
        if (scope.getAttribute('data-theme') !== 'scholastic') throw new Error('the scope is not drawn in the scholastic look')
        if (theme !== 'scholastic') scope.setAttribute('data-theme', theme)
        return getComputedStyle(scope).backgroundColor
      }, look.theme)
      await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
      if (worn !== look.ground) found.push(`${width} pixels: the scope is ${worn}, not the ${look.name} ground ${look.ground}`)
      const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
      for (const v of results.violations) for (const n of v.nodes) found.push(`${width} pixels: ${v.id} (${v.impact ?? 'no impact given'}) at ${n.target.map(String).join(' ')}`)
    }
    expect(found).toEqual([])
    expect(errors, 'script errors').toEqual([])
    expect(external, 'requests to other hosts').toEqual([])
  })
}
