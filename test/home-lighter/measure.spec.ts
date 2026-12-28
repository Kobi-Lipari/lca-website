// test/home-lighter/measure.spec.ts
//
// Counts the first screen of the homepage (words, controls, text sizes and the repeats the review named) at 1440 and
// 390 pixels wide, on the current homepage and on the lighter one, prints both and writes them to
// test-results-lighter/measure-<variant>-<width>.json. The lighter homepage is held to its targets; the current one is only
// counted (npm run measure:home).
import { mkdirSync, writeFileSync } from 'node:fs'
import { expect, test } from '../a11y/support'
import { measure, openHome } from './metrics'

const SCREENS = [{ width: 1440, height: 900 }, { width: 390, height: 844 }] as const

for (const { width, height } of SCREENS) {
  test(`first screen at ${width}`, async ({ page }, info) => {
    const variant = info.project.name
    await openHome(page, width, height)
    const m = await measure(page, variant)
    mkdirSync('test-results-lighter', { recursive: true })
    writeFileSync(`test-results-lighter/measure-${variant}-${width}.json`, `${JSON.stringify(m, null, 2)}\n`)
    console.log(`[measure] ${variant} ${width}x${height}: words ${m.words}, controls ${m.controls} (${m.controlsBelowMasthead} below the masthead), text sizes first screen ${m.textSizesFirstScreen} / content ${m.textSizesContent} / page ${m.textSizesPage}, "1909" ${m.founded.content} in content (${m.founded.page} in page), next event ×${m.nextEvent.mentions}, links ${m.links.total} (${m.links.topFour} to ${m.links.topFourTargets.join(', ')}), bands ${m.bands}, headings h1 ${m.headings.h1} h2 ${m.headings.h2} h3 ${m.headings.h3}, ${m.screens} screens`)
    if (variant !== 'lighter') return
    expect(m.headings.h1).toBe(1)
    expect(m.bands).toBeLessThanOrEqual(5)
    expect(m.textSizesContent, `the page's text sizes: ${m.sizesContent.join(', ')}`).toBeLessThanOrEqual(8)
    expect(m.founded.content).toBe(1)
    expect(m.nextEvent.mentions).toBeLessThanOrEqual(1)
    // Added by choice and counted apart from the budgets: the notice link above the headline, and on a phone the strip's four links.
    const added = width === 1440 ? 1 : 4
    if (width === 1440) {
      expect(m.words).toBeLessThan(110)
      // The masthead's twelve controls are on every page; the rest of the first screen is held to twelve more.
      expect(m.controls - added).toBeLessThanOrEqual(24)
      expect(m.controlsBelowMasthead - added).toBeLessThanOrEqual(12)
    } else {
      expect(m.controls - added).toBeLessThan(15)
    }
  })
}
