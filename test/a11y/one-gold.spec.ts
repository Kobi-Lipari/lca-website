// test/a11y/one-gold.spec.ts
//
// The button rule (docs/style/buttons.md): gold means "this step commits you",
// and a page has at most one of it outside the header and the footer.
//
// On each public page, at 390 and 1280 pixels, count the gold buttons and
// links that are shown and fail above one. A page that may honestly show more
// is listed in SEVERAL below with the most it may show and the reason. The
// list is held both ways: a page over its number fails, and a page that no
// longer needs its entry fails too, so the list cannot grow stale.
//
// "Gold" is read from the page as drawn (the fill of a button or a link, the
// gold of src/lib/brand.ts, #c8a94a), not from class names, so a button
// styled by hand is counted the same as the shared one.
//
// Reads only.
import { expect, openDrawn, test } from './support'
import { DEFAULT_BUILDS, PAGES, SIZES, goldButtons } from './public-pages'

/**
 * Pages that may show more than one gold button, with the most they may show and why. Each is a list of things you can
 * commit to, or a page waiting on a work list entry. docs/style/buttons.md says the same.
 */
const SEVERAL: Readonly<Record<string, { readonly most: number; readonly why: string }>> = {
  // A list of events: each LCA row carries its own Register (or Details once registration is not open), which commits to a different
  // event; the banner above repeats the next one and the preview beside the list has its own. The one event row (work list W24,
  // switch eventRow, on) gives each LCA event one gold action and each partner event an outline one, so a list shows one for each LCA row.
  '/tournaments': { most: 5, why: 'a list of events: each LCA row has its own gold action, the next event\'s banner and the preview repeat one' },
}

test.use({ colorScheme: 'light', reducedMotion: 'reduce' })

for (const { route, drawn, builds } of PAGES) {
  for (const size of SIZES) {
    test(`${route} at ${size.width}: at most one gold button below the header`, async ({ page }, testInfo) => {
      const runs = builds ?? DEFAULT_BUILDS
      test.skip(!runs.includes(testInfo.project.name), `${route} is drawn as visitors see it by ${runs.join(', ')}`)
      await page.setViewportSize(size)
      await openDrawn(page, route, [page.locator(drawn)])
      await page.evaluate(() => document.fonts.ready)
      const gold = await goldButtons(page)
      const allowed = SEVERAL[route]?.most ?? 1
      expect(gold.length, `gold buttons on ${route}: ${JSON.stringify(gold)}`).toBeLessThanOrEqual(allowed)
      if (SEVERAL[route]) {
        // The entry is only for a page that needs it.
        expect(gold.length, `${route} is listed in SEVERAL but shows ${gold.length}; take it out or lower it`).toBeGreaterThan(1)
      }
    })
  }
}
