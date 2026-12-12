// test/a11y/home-new.spec.ts
//
// The new home page (the newHome switch) read in the browser on the a11y-home
// build: the a11y-on build's switches and newHome, nothing else. The switch
// is on in the app itself. Run by the a11y-home project alone.
//
// - axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules finds nothing at 1280
//   and 390 pixels, in light and in dark
// - one h1, a page that does not scroll sideways, and every link and button
//   in the page body at least 44 pixels on a side, apart from words inside a
//   sentence
// - the keyboard reaches every link and button in the page's own order, and
//   each shows the focus ring
// - with reduced motion asked for nothing animates; with forced colours on
//   the page still draws its heading and every link is still seen
// - every link on the page goes to a route the site has
// - the words follow the copy rules: US Chess ID, American spelling, Title
//   no dashes in sentences. (Title Case is the site's rule for the labels of
//   pages in menus and tabs, which the header and footer hold; the page's own
//   actions and headings read in sentence case, as today's pages do.)
// - when the data requests answer 500 or answer with nothing, every band
//   draws its own plain line, the hero is still there, and no error text
//   or script error reaches the page
//
// Reads only.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const WIDTHS = [1280, 390] as const
const SCHEMES = ['light', 'dark'] as const

async function openHome(page: Page, width: number, scheme: 'light' | 'dark'): Promise<void> {
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
  await page.setViewportSize({ width, height: width === 390 ? 844 : 800 })
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  // The page with an event today keeps asking for its live state, so it may never go idle: wait a few seconds, no longer.
  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => undefined)
}

/** The links and buttons of the page body (not the header, footer or dock) with their boxes, words and whether they sit inside a sentence. */
async function targets(page: Page) {
  return page.evaluate(() => {
    const out: { text: string; href: string | null; w: number; h: number; inline: boolean }[] = []
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('main a[href], main button'))) {
      const box = el.getBoundingClientRect()
      if (box.width === 0 || box.height === 0) continue
      const style = getComputedStyle(el)
      if (style.visibility === 'hidden') continue
      const inline = el.tagName === 'A' && getComputedStyle(el).display === 'inline' && !!el.parentElement && /\S/.test(Array.from(el.parentElement.childNodes).filter((n) => n !== el && n.nodeType === 3).map((n) => n.textContent).join(''))
      out.push({ text: (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim(), href: el.getAttribute('href'), w: Math.round(box.width), h: Math.round(box.height), inline })
    }
    return out
  })
}

test.describe('the new home page', () => {
  for (const width of WIDTHS) {
    for (const scheme of SCHEMES) {
      test(`at ${width} in ${scheme}: axe, one h1, no sideways scroll, targets of 44 pixels`, async ({ page }, testInfo) => {
        await openHome(page, width, scheme)
        expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(scheme === 'dark')
        const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
        const found = results.violations.map((v) => ({ rule: v.id, nodes: v.nodes.map((n) => `${n.target.map(String).join(' ')} :: ${n.html.replace(/\s+/g, ' ').slice(0, 120)}`) }))
        await testInfo.attach(`axe-${width}-${scheme}.json`, { body: JSON.stringify(found, null, 2), contentType: 'application/json' })
        expect(found).toEqual([])
        expect(await page.getByRole('heading', { level: 1 }).count()).toBe(1)
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
        const small = (await targets(page)).filter((t) => !t.inline && (t.h < 44 || t.w < 44))
        expect(small, 'targets under 44 pixels').toEqual([])
        await testInfo.attach(`home-${width}-${scheme}.png`, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })
      })
    }
  }

  test('the keyboard reaches every link and button of the page in order, each with a focus ring', async ({ page }) => {
    await openHome(page, 1280, 'light')
    const want = await page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('main a[href], main button')).filter((e) => e.getBoundingClientRect().width > 0).length)
    expect(want).toBeGreaterThan(3)
    const seen: { top: number; left: number; ring: boolean; inMain: boolean; name: string }[] = []
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
    for (let i = 0; i < 80; i++) {
      await page.keyboard.press('Tab')
      const s = await page.evaluate(() => {
        const e = document.activeElement as HTMLElement | null
        if (!e || e === document.body) return null
        const cs = getComputedStyle(e)
        const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== 'none'
        return { top: Math.round(e.getBoundingClientRect().top + window.scrollY), left: Math.round(e.getBoundingClientRect().left), ring, inMain: !!e.closest('main'), name: (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 40) }
      })
      if (s?.inMain) seen.push(s)
      if (seen.length >= want) break
    }
    expect(seen.length).toBe(want)
    expect(seen.filter((s) => !s.ring).map((s) => s.name), 'focused with no ring').toEqual([])
    // The page's own order: each stop is at or below the one before it, give or take a row that sits beside it,
    // or it starts the next column to the right (the news column, then the Facebook column).
    for (let i = 1; i < seen.length; i++) {
      if (seen[i].left > seen[i - 1].left + 200) continue
      expect(seen[i].top, `${seen[i - 1].name} then ${seen[i].name}`).toBeGreaterThanOrEqual(seen[i - 1].top - 40)
    }
  })

  test('reduced motion: nothing animates; forced colours: heading and links still drawn', async ({ page }) => {
    await openHome(page, 1280, 'light')
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
    await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' })
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    const bad = await page.evaluate(() => {
      const out: string[] = []
      for (const a of Array.from(document.querySelectorAll<HTMLElement>('main a[href], main button'))) {
        const b = a.getBoundingClientRect()
        if (b.width === 0) continue
        const cs = getComputedStyle(a)
        if (cs.color === cs.backgroundColor) out.push(`${a.textContent?.trim().slice(0, 30)}: text and ground are one colour`)
      }
      return out
    })
    expect(bad).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  })

  test('every link goes to a route the site has', async ({ page }, testInfo) => {
    await openHome(page, 1280, 'light')
    const hrefs = await page.evaluate(() => Array.from(new Set(Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href]')).map((a) => a.getAttribute('href') || ''))))
    const inside = hrefs.filter((h) => h.startsWith('/') && !h.startsWith('//'))
    expect(inside.length).toBeGreaterThan(5)
    // Whether a page exists depends on its path alone, so each distinct path is visited once: the filters in a link's query
    // (the chips, "?type=scholastic") and its #anchor reach the same page. A link is still reported by its own address.
    const byPath = new Map<string, string[]>()
    for (const h of inside) {
      const path = h.split('#')[0].split('?')[0] || '/'
      byPath.set(path, [...(byPath.get(path) ?? []), h])
    }
    // The walk loads one page per path, each waiting for the network to settle. The new homepage links to many more paths than
    // the old one, and a slower machine takes longer per page, so the time allowed grows with the work: 12 seconds a page, 3 minutes at least.
    testInfo.setTimeout(Math.max(180_000, 12_000 * byPath.size))
    const missing: string[] = []
    for (const [path, links] of byPath) {
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      if ((await page.getByRole('heading', { level: 1, name: 'Page not found' }).count()) > 0) missing.push(...links)
    }
    expect(missing, 'links that reach the not found page').toEqual([])
    for (const h of hrefs.filter((x) => !x.startsWith('/'))) expect(h, 'an outside link is a full address, a mail link or a phone link').toMatch(/^(https:\/\/|mailto:|tel:|webcal:\/\/|#)/)
  })

  test('the words follow the copy rules', async ({ page }) => {
    await openHome(page, 1280, 'light')
    const main = await page.evaluate(() => (document.querySelector('main') as HTMLElement).innerText)
    expect(main, 'USCF in the words').not.toMatch(/\bUSCF\b/)
    // Two words the design itself writes, and nothing else: a date range in the Glass panel ("Jan 16–18", an en dash as the
    // spec's panel has it) and the honour roll's label ("Honour roll", the spec's own words in 5.8).
    const words = main.replace(/\b[A-Z][a-z]{2} \d{1,2}–\d{1,2}\b/g, '').replace(/\bhonour roll\b/gi, '')
    expect(words, 'a dash in a sentence').not.toMatch(/[–—]|\s-\s/)
    expect(words, 'British spelling').not.toMatch(/\b(colour|centre|organis|favour|programme|licence|honour|neighbour|theatre|defence|travelling|cancelled|catalogue|enrol\b|judgement)/i)
    expect(main, 'a broken value').not.toMatch(/\b(undefined|NaN|null|\[object)\b/)
  })

  // The hero follows the calendar, so the rungs with a real event are read too: an event today (event day), and two
  // coming up with registration open, one of them full. The fixtures hold none near the date of the run.
  const day = (plus: number) => new Date(Date.now() + plus * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' })
  const event = (id: string, plus: number, extra: Record<string, unknown> = {}) => ({
    id, name: `Fixture Open ${id}`, start_date: day(plus), end_date: day(plus), organizer: 'Fixture Club', city: 'Baton Rouge', state: 'LA', venue: 'Fixture Hall',
    rating_system: 'Regular', eligibility: null, contact: null, link: 'https://example.org/fixture', is_lca: 1, source: 'lca', registration_status: 'open',
    entry_fee: 30, sections: [], rounds: 4, status: 'upcoming', is_rated: 1, club_id: null, club_color: null, club_name: null, time_control: 'G/60', max_players: 40, registered_count: 12, ...extra,
  })
  for (const [name, plus] of [['event day', 0], ['registration open', 6], ['last call', 1]] as const) {
    for (const [width, scheme] of [[1280, 'light'], [390, 'dark']] as const) {
      test(`with an event (${name}) at ${width} in ${scheme}: axe, targets, one h1`, async ({ page }, testInfo) => {
        await page.route('**/api/clearinghouse*', (route) =>
          route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ tournaments: [event('a1', plus), event('b2', plus + 9, { registered_count: 40 }), event('c3', plus + 20)] }) }),
        )
        await openHome(page, width, scheme)
        const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
        expect(results.violations.map((v) => ({ rule: v.id, nodes: v.nodes.map((n) => n.html.slice(0, 120)) }))).toEqual([])
        expect(await page.getByRole('heading', { level: 1 }).count()).toBe(1)
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
        expect((await targets(page)).filter((t) => !t.inline && (t.h < 44 || t.w < 44))).toEqual([])
        await testInfo.attach(`home-${name.replace(/ /g, '-')}-${width}-${scheme}.png`, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })
      })
    }
  }

  for (const how of ['500', 'empty'] as const) {
    test(`when the data requests answer ${how === '500' ? 'with a server error' : 'with nothing'}, the page still draws`, async ({ page }, testInfo) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      for (const pattern of ['**/api/clearinghouse*', '**/api/posts*', '**/api/champions*', '**/api/news*', '**/api/facebook-posts*']) {
        await page.route(pattern, (route) =>
          how === '500'
            ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"boom"}' })
            : route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ tournaments: [], posts: [], champions: [], items: [] }) }),
        )
      }
      await openHome(page, 390, 'light')
      expect(await page.getByRole('heading', { level: 1 }).count()).toBe(1)
      const main = await page.evaluate(() => (document.querySelector('main') as HTMLElement).innerText)
      expect(main).not.toMatch(/\b(boom|undefined|NaN|Unexpected|TypeError|HTTP \d{3}|500)\b/)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
      expect(errors).toEqual([])
      const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
      expect(results.violations.map((v) => v.id)).toEqual([])
      await testInfo.attach(`home-${how}-390.png`, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })
      await testInfo.attach(`text-${how}.txt`, { body: main, contentType: 'text/plain' })
    })
  }
})
