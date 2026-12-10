// test/a11y/news-matrix.spec.ts
//
// The rest of the matrix for the News pages (WS10), on the News build alone (the a11y-news project: the a11y-on build's
// switches and newNews, with the News seed after the shared one; see test/a11y/global-setup.ts). Axe with the WCAG
// 2.0, 2.1 and 2.2 A and AA rules finds nothing on /news, a story's page, a promoted Facebook post's page and /results
// in every look of the suite's matrix, at 1280 and 390 pixels wide, each width read before anything is asserted.
// test/a11y/scopes.spec.ts holds the nine pages the first criterion names and stays as it is; this file does for the
// pages the News rebuild adds what that one does for those, the way test/a11y/clubs-matrix.spec.ts does for the clubs pages.
//
// The looks are those of scopes.spec.ts, set the same way: light and dark are the base look on a light and on a dark
// device (.dark on <html> is checked, never added by hand); live is data-theme="live" on <main>, with <main> given the
// ground and words of its look as a box scope paints them, on a light device; heritage is data-theme="heritage" on
// <main>, on a light and on a dark device. None of the pages draws a scope of its own, which is checked, and the ground
// each look paints is checked before axe runs. A hand-set look never runs ThemeScope's own effect, so the matrix reads
// each look's colours, not its faces.
//
// Every finding fails the test, whatever its impact, as in the suite's other specs. Each is printed with its rule,
// impact, selector, page, look and width. Nothing goes in known-violations.json. The page must raise no script error and
// ask no host but the local server for anything. Reads only.
import AxeBuilder from '@axe-core/playwright'
import type { Locator, Page } from '@playwright/test'
import { expect, openDrawn, test } from './support'

const NEWS = 'a11y-news'
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const WIDTHS = [1280, 390] as const

type Scheme = 'light' | 'dark'
type Theme = 'base' | 'live' | 'heritage'

interface Look {
  name: string
  scheme: Scheme
  theme: Theme
}

const LOOKS: readonly Look[] = [
  { name: 'light', scheme: 'light', theme: 'base' },
  { name: 'dark', scheme: 'dark', theme: 'base' },
  { name: 'live', scheme: 'light', theme: 'live' },
  { name: 'heritage', scheme: 'light', theme: 'heritage' },
  { name: 'heritage on a dark device', scheme: 'dark', theme: 'heritage' },
]

/** The ground each look paints, as the browser computes it (the same as scopes.spec.ts). */
const GROUNDS: Record<Theme, Record<Scheme, string>> = {
  base: { light: 'rgb(255, 255, 255)', dark: 'rgb(19, 28, 49)' },
  live: { light: 'rgb(7, 11, 20)', dark: 'rgb(7, 11, 20)' },
  heritage: { light: 'rgb(255, 255, 255)', dark: 'rgb(19, 28, 49)' },
}

interface NewsPage {
  route: string
  /** What the page shows once it is drawn: its heading and words of its data. */
  drawn: (page: Page) => Locator[]
}

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })
const words = (page: Page, text: string | RegExp) => page.locator('main').getByText(text).first()

const PAGES: readonly NewsPage[] = [
  { route: '/news', drawn: (page) => [heading(page, 'News & stories'), words(page, 'Fixture notice: the annual meeting moves online'), words(page, 'Fixture Facebook post: open tonight.'), words(page, 'Fixture Summer Championship')] },
  { route: '/news/fixture-summer-recap', drawn: (page) => [heading(page, 'Fixture Summer Championship recap'), words(page, 'Avery Fixture won with')] },
  { route: '/news/fixture-promoted-story', drawn: (page) => [heading(page, 'Fixture promoted story'), page.locator('main').getByRole('link', { name: /First posted on our Facebook page/ })] },
  { route: '/results', drawn: (page) => [heading(page, 'Results'), words(page, 'Fixture Summer Championship')] },
]

type Results = Awaited<ReturnType<AxeBuilder['analyze']>>

interface Cell {
  route: string
  look: string
  width: number
  passed: number
  findings: string[]
  unfinished: string[]
}

function findingsOf(results: Results): string[] {
  return results.violations.flatMap((v) => v.nodes.map((n) => {
    const data = (n.any[0]?.data ?? {}) as { fgColor?: string; bgColor?: string; nodeColor?: string; parentColor?: string; contrastRatio?: number }
    const colours = data.fgColor && data.bgColor ? `, ${data.fgColor} on ${data.bgColor}, ${data.contrastRatio}:1`
      : data.nodeColor && data.parentColor ? `, the link ${data.nodeColor} beside words in ${data.parentColor}, ${data.contrastRatio}:1`
        : ''
    return `${v.id} (${v.impact ?? 'no impact given'}) at ${n.target.map(String).join(' ')}${colours}`
  }))
}

function unfinishedOf(results: Results): string[] {
  return results.incomplete.filter((r) => r.id === 'color-contrast').flatMap((r) => r.nodes.map((n) => {
    const data = (n.any[0]?.data ?? {}) as { messageKey?: string }
    return `${n.target.map(String).join(' ')} (${data.messageKey ?? 'no reason given'})`
  }))
}

/** Puts the look on <main> and gives back the ground it paints. None of the pages draws a scope of its own. */
async function wear(page: Page, look: Look): Promise<{ ground: string; where: string }> {
  return page.evaluate(({ theme }) => {
    const main = document.querySelector('main')
    if (!main) throw new Error('the page has no main')
    if (main.querySelector('[data-theme]')) throw new Error('the page draws a scope of its own')
    if (theme === 'base') return { ground: getComputedStyle(document.body).backgroundColor, where: 'the page' }
    main.setAttribute('data-theme', theme)
    main.classList.add('bg-background', 'text-foreground')
    return { ground: getComputedStyle(main).backgroundColor, where: 'main' }
  }, { theme: look.theme })
}

const frames = (page: Page) =>
  page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))

const device = (page: Page) => page.evaluate(() => ({
  look: document.documentElement.getAttribute('data-look'),
  dark: document.documentElement.classList.contains('dark'),
}))

function report(cells: Cell[]): string {
  return cells.map((c) => [
    `News ${c.route}, ${c.look}, ${c.width} pixels (${NEWS}): ${c.passed} rules passed, ${c.findings.length} finding(s), ${c.unfinished.length} contrast check(s) axe could not finish.`,
    ...c.findings.map((f) => `  finding: ${f}`),
    ...c.unfinished.map((u) => `  not finished: ${u}`),
  ].join('\n')).join('\n')
}

test.use({ reducedMotion: 'reduce' })

test.describe('the News pages in every look', () => {
  for (const p of PAGES) {
    for (const look of LOOKS) {
      test(`${p.route}, ${look.name}, at 1280 and 390 pixels`, async ({ page, external }, testInfo) => {
        test.skip(testInfo.project.name !== NEWS, 'the News pages draw on the a11y-news build only')
        const errors: string[] = []
        page.on('pageerror', (e) => errors.push(e.message))
        await page.emulateMedia({ colorScheme: look.scheme })
        const cells: Cell[] = []
        const wrong: string[] = []
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 900 })
          await openDrawn(page, p.route, p.drawn(page))
          await page.evaluate(() => document.fonts.ready)
          const on = await device(page)
          if (on.look !== 'new' || on.dark !== (look.scheme === 'dark')) wrong.push(`${width} pixels: the device reads ${JSON.stringify(on)}`)
          const worn = await wear(page, look)
          await frames(page)
          if (worn.ground !== GROUNDS[look.theme][look.scheme]) wrong.push(`${width} pixels: ${worn.where} is ${worn.ground}, not the ${look.name} ground ${GROUNDS[look.theme][look.scheme]}`)
          const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
          cells.push({ route: p.route, look: look.name, width, passed: results.passes.length, findings: findingsOf(results), unfinished: unfinishedOf(results) })
        }
        const text = report(cells)
        console.log(text)
        await testInfo.attach(`news${p.route.replace(/\//g, '-')}-${look.name.replace(/ /g, '-')}.json`, { body: JSON.stringify(cells, null, 2), contentType: 'application/json' })
        expect(wrong, 'the look is not the one asked for').toEqual([])
        expect(cells.flatMap((c) => c.findings.map((f) => `${c.width} pixels: ${f}`)), text).toEqual([])
        expect(errors, 'script errors on the page').toEqual([])
        expect(external, 'requests to hosts other than the local server').toEqual([])
      })
    }
  }
})
