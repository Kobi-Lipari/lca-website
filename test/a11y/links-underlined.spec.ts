// test/a11y/links-underlined.spec.ts
//
// The link rule (docs/style/buttons.md): a link inside a sentence is
// underlined, so it is found without hovering. On each public page, at 390 and
// 1280 pixels, every link that sits in running text (words of the sentence on one side of the link,
// in the same paragraph or list item) must be drawn underlined. Links
// drawn as buttons, links that are the whole line or the whole card (a menu,
// a "See all" line, a title that is itself the link), and the header, footer
// and navigation are not running text and are left alone.
//
// Reads only.
import { expect, openDrawn, test } from './support'
import { DEFAULT_BUILDS, PAGES, SIZES, plainLinksInText } from './public-pages'

test.use({ colorScheme: 'light', reducedMotion: 'reduce' })

for (const { route, drawn, builds } of PAGES) {
  for (const size of SIZES) {
    test(`${route} at ${size.width}: links inside text are underlined`, async ({ page }, testInfo) => {
      const runs = builds ?? DEFAULT_BUILDS
      test.skip(!runs.includes(testInfo.project.name), `${route} is drawn as visitors see it by ${runs.join(', ')}`)
      await page.setViewportSize(size)
      await openDrawn(page, route, [page.locator(drawn)])
      await page.evaluate(() => document.fonts.ready)
      expect(await plainLinksInText(page), `links in text with no underline on ${route}`).toEqual([])
    })
  }
}
