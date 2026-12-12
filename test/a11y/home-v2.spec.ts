// test/a11y/home-v2.spec.ts
//
// The whole new homepage (homeV2, on in the app itself) at the real address /, read in the browser on the a11y-home
// build, from the seeded database. Run by the a11y-home project alone.
//
// - axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules finds nothing at 390, 820, 1200 and 1440 pixels, in light and in dark
// - one h1, no sideways scroll, and the sections in the order of build spec 2: top section, event list, Start here, News
//   when there is a post, Clubs, Champions, Membership
// - the trust line is one line, never wrapped, at 360, 390, 601, 820, 901, 1024, 1200, 1400 and 1440 pixels
// - the header and footer are the tucked masthead and the colophon
// - with siteSearch on, the top section's search box says "Search tournaments and clubs", is named so, is at least 44
//   pixels high as drawn, and Enter sends the words to the site search page, which lists the seeded event as a link
//   (360, 390, 601, 820 and 1200 pixels, in light and in dark); the masthead's own Search control is read in
//   masthead-search.spec.ts
// - no Geist Mono, and no word of a printed card
//
// Reads only.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { siteFooter, siteHeader } from './chrome'
import { expect, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const WIDTHS = [390, 820, 1200, 1440] as const
const SEARCH_WIDTHS = [360, 390, 601, 820, 1200] as const
const TRUST_WIDTHS = [360, 390, 601, 820, 901, 1024, 1200, 1400, 1440] as const
const SCHEMES = ['light', 'dark'] as const

/** The trust line's items by width (build spec 5.3), in priority order; a width shows these or, when the text runs long, fewer from the end. */
const TRUST_AT: Record<number, string[]> = {
  360: ['affiliate', 'members', 'clubs'],
  390: ['affiliate', 'members', 'clubs'],
  601: ['affiliate', 'members', 'clubs', 'founded'],
  820: ['affiliate', 'members', 'clubs', 'founded'],
  901: ['affiliate', 'members', 'clubs', 'founded', 'champions'],
  1024: ['affiliate', 'members', 'clubs', 'founded', 'champions'],
  1200: ['affiliate', 'members', 'clubs', 'founded', 'champions', 'regions'],
  1400: ['affiliate', 'members', 'clubs', 'founded', 'champions', 'regions', 'volunteers'],
  1440: ['affiliate', 'members', 'clubs', 'founded', 'champions', 'regions', 'volunteers'],
}

async function openHome(page: Page, width: number, scheme: 'light' | 'dark'): Promise<void> {
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
  await page.setViewportSize({ width, height: width < 601 ? 844 : 900 })
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Find your next game in Louisiana.' })).toBeVisible()
  // The lists load after the first draw: wait for the band that comes last, then the fonts.
  await expect(page.getByRole('heading', { level: 2, name: 'Join the Louisiana Chess Association' })).toBeAttached({ timeout: 15000 }).catch(() => undefined)
  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => undefined)
  await page.evaluate(() => document.fonts.ready)
}

async function trustRow(page: Page) {
  return page.evaluate(() => {
    const row = document.querySelector<HTMLElement>('[data-slot="home-trust-line"] ul')!
    const box = row.getBoundingClientRect()
    const items = Array.from(row.children).map((li) => {
      const b = li.getBoundingClientRect()
      return { key: li.getAttribute('data-trust'), top: Math.round(b.top), bottom: Math.round(b.bottom) }
    })
    return { keys: items.map((i) => i.key), tops: items.map((i) => i.top), bottoms: items.map((i) => i.bottom), height: Math.round(box.height), scrollWidth: row.scrollWidth, clientWidth: row.clientWidth, white: getComputedStyle(row).whiteSpace }
  })
}

test.describe('the whole new homepage', () => {
  for (const width of WIDTHS) {
    for (const scheme of SCHEMES) {
      test(`at ${width} in ${scheme}: axe, one h1, no sideways scroll, sections in order`, async ({ page }, testInfo) => {
        await openHome(page, width, scheme)
        expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(scheme === 'dark')
        const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
        const found = results.violations.map((v) => ({ rule: v.id, nodes: v.nodes.map((n) => `${n.target.map(String).join(' ')} :: ${n.html.replace(/\s+/g, ' ').slice(0, 120)}`) }))
        await testInfo.attach(`axe-${width}-${scheme}.json`, { body: JSON.stringify(found, null, 2), contentType: 'application/json' })
        expect(found).toEqual([])
        expect(await page.getByRole('heading', { level: 1 }).count()).toBe(1)
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)

        // The sections, top to bottom, by their headings: News only when the seed has a post from the last 30 days.
        const order = await page.evaluate(() =>
          Array.from(document.querySelectorAll('main h1, main h2')).map((h) => ({ text: (h.textContent ?? '').trim(), top: h.getBoundingClientRect().top + window.scrollY })),
        )
        const at = (re: RegExp) => order.findIndex((h) => re.test(h.text))
        const wanted = [/Find your next game/, /Coming up|Nothing on the calendar/, /Where do you want to start/, /clubs, from|^\d+\+? clubs|Clubs/, /Louisiana State Champions/, /Join the Louisiana Chess Association/]
        const places = wanted.map(at)
        expect(places.filter((i) => i < 0), `sections missing: ${order.map((o) => o.text).join(' | ')}`).toEqual([])
        expect([...places].sort((a, b) => a - b)).toEqual(places)
        const news = at(/^News$/)
        if (news >= 0) {
          expect(news).toBeGreaterThan(places[2])
          expect(news).toBeLessThan(places[3])
        }
        await testInfo.attach(`home-${width}-${scheme}.png`, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })
      })
    }
  }

  for (const width of TRUST_WIDTHS) {
    test(`the trust line is one line at ${width}`, async ({ page }) => {
      await openHome(page, width, 'light')
      const t = await trustRow(page)
      expect(t.keys.length, `items at ${width}`).toBeGreaterThanOrEqual(1)
      expect(t.keys).toEqual(TRUST_AT[width].slice(0, t.keys.length))
      expect(Math.max(...t.tops), 'one line').toBeLessThan(Math.min(...t.bottoms))
      expect(t.height, 'one line: a single 44 pixel target tall').toBeLessThanOrEqual(46)
      expect(t.white).toBe('nowrap')
      expect(t.scrollWidth).toBeLessThanOrEqual(t.clientWidth + 1)
    })
  }

  for (const scheme of SCHEMES) {
    for (const width of SEARCH_WIDTHS) {
      test(`the top section's search box says "Search tournaments and clubs" and searches the site at ${width} in ${scheme}`, async ({ page }) => {
        await openHome(page, width, scheme)
        const box = page.getByRole('searchbox', { name: 'Search tournaments and clubs', exact: true })
        await expect(box).toHaveCount(1)
        await expect(box).toHaveAttribute('placeholder', 'Search tournaments and clubs')
        await expect(page.getByRole('searchbox', { name: 'Search tournaments', exact: true })).toHaveCount(0)
        const form = page.locator('[data-slot="home-hero-search"]')
        const drawn = (await form.boundingBox())!
        expect(drawn.height, 'the box as drawn is a 44 pixel target').toBeGreaterThanOrEqual(44)
        // A phone has no Search button inside the box (Enter sends it); a wide window has one at least 44 high.
        const button = form.getByRole('button', { name: 'Search', exact: true })
        if (width > 900) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44)
        else await expect(button).toBeHidden()
        await box.fill('fixture')
        await box.press('Enter')
        await expect(page).toHaveURL(/\/search\?q=fixture$/)
        await expect(page.locator('main').getByRole('link', { name: /Fixture Fall Open/ }).first()).toBeVisible()
      })
    }
  }

  test('draws the tucked masthead and the colophon footer, no Geist Mono, and no printed card', async ({ page }) => {
    await openHome(page, 1200, 'light')
    expect(await siteHeader(page).first().isVisible()).toBe(true)
    expect(await siteFooter(page).count()).toBeGreaterThan(0)
    const mono = await page.evaluate(() => Array.from(document.querySelectorAll('body *')).some((el) => /Geist Mono/i.test(getComputedStyle(el).fontFamily)))
    expect(mono).toBe(false)
    const text = (await page.locator('main').innerText()).toLowerCase()
    expect(text).not.toMatch(/membership card|printed card|mailed card|wallet card/)
  })
})
