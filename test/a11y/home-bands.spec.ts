// test/a11y/home-bands.spec.ts
//
// The homepage's new Start here band and News section, and the Run a tournament page, read in the browser
// on the a11y-on build. The two bands are drawn on their fixture pages (/__fixtures/home-doors, home-news and
// home-news-empty: their own components, made-up posts, a fixed day), so they are read without the
// homeDoorsV2 and homeNewsV2 switches and without the sign-in; the Run a tournament page is a plain route.
//
// - axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules finds nothing at 390, 820, 1200 and 1440 pixels, in light and in dark
// - one h1, no sideways scroll, and every link and button of the page body at least 44 pixels on a side
// - the keyboard reaches every link in the page's own order and each shows a focus ring
// - News with posts has its lead, In brief, the Instagram row and the Follow links; News with none draws no heading
// - the face of the headings is the Fraunces stack, the numbers are tabular, and no Geist Mono reaches the page
// - the words follow the copy rules: no dash in a sentence, no card or printed item
//
// Reads only.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from './support'

const ON = 'a11y-on'
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const WIDTHS = [390, 820, 1200, 1440] as const
const SCHEMES = ['light', 'dark'] as const
const PAGES = [
  { route: '/__fixtures/home-doors', ready: 'Where do you want to start?' },
  { route: '/__fixtures/home-news', ready: 'News' },
  { route: '/__fixtures/home-news-empty', ready: null },
  { route: '/run-a-tournament', ready: 'List or sanction an event' },
] as const

async function open(page: Page, route: string, width: number, scheme: 'light' | 'dark', ready: string | null) {
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
  await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
  await page.goto(route)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  if (ready) await expect(page.getByRole('heading', { level: 2, name: ready })).toBeVisible()
  else await expect(page.locator('[data-fixture-end]')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
}

async function targets(page: Page) {
  return page.evaluate(() => {
    const out: { text: string; w: number; h: number; inline: boolean }[] = []
    // The page header's breadcrumb is the shared hero's own and is not part of what this spec reads.
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('main a[href], main button')).filter((e) => !e.closest('[data-slot="hero-trail"]'))) {
      const box = el.getBoundingClientRect()
      if (box.width === 0 || box.height === 0 || getComputedStyle(el).visibility === 'hidden') continue
      const inline = el.tagName === 'A' && getComputedStyle(el).display === 'inline' && !!el.parentElement && /\S/.test(Array.from(el.parentElement.childNodes).filter((n) => n !== el && n.nodeType === 3).map((n) => n.textContent).join(''))
      out.push({ text: (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 50), w: Math.round(box.width), h: Math.round(box.height), inline })
    }
    return out
  })
}

test.beforeEach(({ browserName }, testInfo) => {
  test.skip(browserName === undefined || testInfo.project.name !== ON, 'the fixtures and the page are read on the a11y-on build only')
})

test.describe('the new Start here band, News and the Run a tournament page', () => {
  for (const p of PAGES) {
    for (const width of WIDTHS) {
      for (const scheme of SCHEMES) {
        test(`${p.route} at ${width} in ${scheme}: axe, one h1, no sideways scroll, targets of 44 pixels`, async ({ page }, testInfo) => {
          await open(page, p.route, width, scheme, p.ready)
          expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(scheme === 'dark')
          const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
          const found = results.violations.map((v) => ({ rule: v.id, nodes: v.nodes.map((n) => `${n.target.map(String).join(' ')} :: ${n.html.replace(/\s+/g, ' ').slice(0, 120)}`) }))
          await testInfo.attach(`axe-${width}-${scheme}.json`, { body: JSON.stringify(found, null, 2), contentType: 'application/json' })
          expect(found).toEqual([])
          expect(await page.getByRole('heading', { level: 1 }).count()).toBe(1)
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
          const small = (await targets(page)).filter((t) => !t.inline && (t.h < 44 || t.w < 44))
          expect(small, 'targets under 44 pixels').toEqual([])
        })
      }
    }

    test(`${p.route}: the keyboard reaches every link in order, each with a focus ring`, async ({ page }) => {
      for (const [width, scheme] of [[1200, 'light'], [390, 'dark']] as const) {
        await open(page, p.route, width, scheme, p.ready)
        const want = await page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('main a[href], main button')).filter((e) => e.getBoundingClientRect().width > 0).length)
        if (p.route.endsWith('news-empty')) { expect(want).toBe(0); continue }
        expect(want).toBeGreaterThan(2)
        const seen: { top: number; left: number; ring: boolean; name: string }[] = []
        await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
        for (let i = 0; i < 120 && seen.length < want; i++) {
          await page.keyboard.press('Tab')
          const s = await page.evaluate(() => {
            const e = document.activeElement as HTMLElement | null
            if (!e || e === document.body || !e.closest('main')) return null
            const cs = getComputedStyle(e)
            const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== 'none'
            return { top: Math.round(e.getBoundingClientRect().top + window.scrollY), left: Math.round(e.getBoundingClientRect().left), ring, name: (e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40) }
          })
          if (s) seen.push(s)
        }
        expect(seen.length).toBe(want)
        expect(seen.filter((s) => !s.ring).map((s) => s.name), 'focused with no ring').toEqual([])
        for (let i = 1; i < seen.length; i++) {
          if (seen[i].left > seen[i - 1].left + 200) continue
          expect(seen[i].top, `${seen[i - 1].name} then ${seen[i].name}`).toBeGreaterThanOrEqual(seen[i - 1].top - 40)
        }
      }
    })

    test(`${p.route}: headings in the Fraunces stack, no Geist Mono, and the words follow the copy rules`, async ({ page }) => {
      await open(page, p.route, 1200, 'light', p.ready)
      const faces = await page.evaluate(() => {
        const main = document.querySelector('main') as HTMLElement
        const all = Array.from(main.querySelectorAll<HTMLElement>('*'))
        return {
          mono: all.filter((e) => /mono/i.test(getComputedStyle(e).fontFamily)).map((e) => e.tagName),
          h2: Array.from(main.querySelectorAll<HTMLElement>('h2')).map((h) => getComputedStyle(h).fontFamily),
        }
      })
      expect(faces.mono).toEqual([])
      if (!p.route.endsWith('news-empty') && !p.route.startsWith('/run')) for (const f of faces.h2) expect(f).toMatch(/Fraunces/)
      const text = await page.evaluate(() => (document.querySelector('main') as HTMLElement).innerText)
      expect(text).not.toMatch(/[–—]| - /)
      expect(text).not.toMatch(/\bcards?\b|printed|mailed/i)
    })
  }

  test('News with posts: the lead, In brief, a long post cut to three lines, a post that links out, the Instagram row and the Follow links', async ({ page }) => {
    await open(page, '/__fixtures/home-news', 1200, 'light', 'News')
    const main = page.getByRole('main')
    await expect(main.getByRole('heading', { level: 3, name: 'Club night at the fixture club' })).toBeVisible()
    await expect(main.getByRole('heading', { level: 3, name: 'In brief' })).toBeVisible()
    await expect(main.getByRole('link', { name: /^View on Facebook/ })).toBeVisible()
    const rest = main.getByRole('link', { name: /^Read the rest on Facebook/ })
    await expect(rest).toBeVisible()
    const lines = await main.locator('p.line-clamp-3').evaluate((el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)))
    expect(lines).toBeLessThanOrEqual(3)
    await expect(main.getByRole('link', { name: /Check out the fixture chess house/ })).toContainText('↗')
    await expect(main.getByText('From Instagram')).toBeVisible()
    expect(await main.locator('ul img').count()).toBe(6)
    await expect(main.getByRole('link', { name: /^Follow on Instagram/ })).toBeVisible()
    await expect(main.getByRole('link', { name: /^Facebook/ }).first()).toBeVisible()
    // At 390 the lead comes first and In brief follows below it.
    await page.setViewportSize({ width: 390, height: 844 })
    const lead = await main.getByRole('heading', { level: 3, name: 'Club night at the fixture club' }).boundingBox()
    const brief = await main.getByRole('heading', { level: 3, name: 'In brief' }).boundingBox()
    expect(lead && brief && lead.y < brief.y).toBe(true)
  })

  test('News with no post from the last 30 days draws no heading, note or placeholder', async ({ page }) => {
    await open(page, '/__fixtures/home-news-empty', 1200, 'light', null)
    const main = page.getByRole('main')
    await expect(main.getByRole('heading', { name: 'News', exact: true })).toHaveCount(0)
    await expect(main.getByRole('region', { name: 'News', exact: true })).toHaveCount(0)
    await expect(main.getByText('From Instagram')).toHaveCount(0)
    await expect(main.getByText('In brief')).toHaveCount(0)
  })

  test('Start here: three cards with a gold top border, a gold arrow on each link, one column on a phone', async ({ page }) => {
    await open(page, '/__fixtures/home-doors', 1200, 'light', 'Where do you want to start?')
    const cards = page.locator('[data-fixture="home-doors"] h3')
    await expect(cards).toHaveCount(3)
    const tops = await page.evaluate(() => Array.from(document.querySelectorAll('[data-fixture="home-doors"] h3')).map((h) => Math.round(h.getBoundingClientRect().top)))
    expect(new Set(tops).size).toBe(1)
    const border = await page.evaluate(() => getComputedStyle(document.querySelector('[data-fixture="home-doors"] h3')!.parentElement!).borderTopWidth)
    expect(border).toBe('3px')
    await expect(page.getByText('→', { exact: true })).toHaveCount(9)
    await page.setViewportSize({ width: 390, height: 844 })
    const lefts = await page.evaluate(() => Array.from(document.querySelectorAll('[data-fixture="home-doors"] h3')).map((h) => Math.round(h.getBoundingClientRect().left)))
    expect(new Set(lefts).size).toBe(1)
  })

  test('Run a tournament: the steps, the contact link and the button into My LCA, with the breadcrumb above the title', async ({ page }) => {
    await open(page, '/run-a-tournament', 1200, 'light', 'List or sanction an event')
    await expect(page.getByRole('navigation', { name: /breadcrumb/i }).or(page.locator('[data-slot="hero-trail"]')).first()).toContainText('Run a tournament')
    await expect(page.getByRole('main').getByRole('link', { name: 'Open My LCA' })).toHaveAttribute('href', '/dashboard')
    const main = page.getByRole('main')
    await expect(main.getByRole('link', { name: 'contact form' })).toHaveAttribute('href', '/contact')
    await expect(main.getByRole('link', { name: 'LouisianaChess@gmail.com' })).toHaveAttribute('href', 'mailto:LouisianaChess@gmail.com')
  })
})
