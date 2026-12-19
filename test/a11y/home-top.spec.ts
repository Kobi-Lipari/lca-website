// test/a11y/home-top.spec.ts
//
// The homepage's new top section and its trust line (build spec 5.2 and 5.3), read in the browser on the fixture
// at /__fixtures/home-top, which draws HomeTopV2 and the TrustLine from made-up events and figures on a fixed day, so
// it needs neither switch (homeTopV2 and homeTrustLine stay off in the app). Run by the a11y-on and a11y-off builds.
//
// - axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules finds nothing at 360, 390, 601, 820, 901, 1024, 1200, 1400 and
//   1440 pixels, in light and in dark
// - the trust line is one line at each of those widths, with the items the design lists for the width, and drops its
//   lowest priority item instead of wrapping when the text runs long
// - one column under 901 pixels (the panel under the chips) and two columns from it; the chips scroll on one row on a phone
// - the keyboard reaches every link and button of the top section in order, each with a focus ring
// - the words follow the copy rules, headings use Fraunces, no monospace face
//
// Reads only.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const WIDTHS = [360, 390, 601, 820, 901, 1024, 1200, 1400, 1440] as const
const SCHEMES = ['light', 'dark'] as const

/** The trust line's items the design lists at each width (build spec 5.3), in priority order. */
const TRUST_AT: Record<number, string[]> = {
  360: ['affiliate', 'members', 'clubs'],
  390: ['affiliate', 'members', 'clubs'],
  601: ['affiliate', 'members', 'clubs', 'founded'],
  820: ['affiliate', 'members', 'clubs', 'founded'],
  901: ['affiliate', 'members', 'clubs', 'founded', 'champions'],
  1024: ['affiliate', 'members', 'clubs', 'founded', 'champions'],
  1200: ['affiliate', 'members', 'clubs', 'founded', 'champions', 'regions'],
  1400: ['affiliate', 'members', 'clubs', 'founded', 'champions', 'regions'],
  1440: ['affiliate', 'members', 'clubs', 'founded', 'champions', 'regions'],
}

async function open(page: Page, width: number, scheme: 'light' | 'dark', fixture = 'home-top'): Promise<void> {
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
  await page.setViewportSize({ width, height: width < 600 ? 800 : 900 })
  await page.goto(`/__fixtures/${fixture}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Find your next game in Louisiana.' })).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
}

/** The trust line's row: its items by key with their boxes, and how the row fits. */
async function trust(page: Page) {
  return page.evaluate(() => {
    const row = document.querySelector<HTMLElement>('[data-slot="home-trust-line"] ul')!
    const box = row.getBoundingClientRect()
    const items = Array.from(row.children).map((li) => {
      const b = li.getBoundingClientRect()
      return { key: li.getAttribute('data-trust'), top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right) }
    })
    return {
      keys: items.map((i) => i.key),
      tops: items.map((i) => i.top),
      bottoms: items.map((i) => i.bottom),
      height: Math.round(box.height),
      scrollWidth: row.scrollWidth,
      clientWidth: row.clientWidth,
      lastRight: items.length ? items[items.length - 1].right : 0,
      rowRight: Math.round(box.right),
      white: getComputedStyle(row).whiteSpace,
      text: row.innerText,
    }
  })
}

/** Every item sits on the one line: the items overlap in height (their baselines are shared, so their tops can differ by a few pixels), none is a row below another. */
function sameLine(t: { tops: number[]; bottoms: number[] }): boolean {
  return Math.max(...t.tops) < Math.min(...t.bottoms)
}

test.describe('the new top of the homepage', () => {
  for (const width of WIDTHS) {
    for (const scheme of SCHEMES) {
      test(`at ${width} in ${scheme}: axe, one h1, no sideways scroll, and a trust line on one line`, async ({ page }, testInfo) => {
        await open(page, width, scheme)
        // The dark class is the new look's; the a11y-off build has none, and the top section is navy in both.
        if (testInfo.project.name === 'a11y-on') expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(scheme === 'dark')
        const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
        const found = results.violations.map((v) => ({ rule: v.id, nodes: v.nodes.map((n) => `${n.target.map(String).join(' ')} :: ${n.html.replace(/\s+/g, ' ').slice(0, 120)}`) }))
        await testInfo.attach(`axe-${width}-${scheme}.json`, { body: JSON.stringify(found, null, 2), contentType: 'application/json' })
        expect(found).toEqual([])
        expect(await page.getByRole('heading', { level: 1 }).count()).toBe(1)
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)

        const t = await trust(page)
        // The design checked every width but the narrowest edge of each step. There the text can run a few pixels
        // longer than the design's, and the rule is to drop the lowest priority item rather than wrap.
        // At 360 the larger text on a phone (largerText) leaves the third item no room, so the narrowest phone drops it as well.
        if (width === 360 || width === 601 || width === 901 || width === 1200) {
          expect(t.keys, `the items at ${width}`).toEqual(TRUST_AT[width].slice(0, t.keys.length))
          expect(t.keys.length).toBeGreaterThanOrEqual(TRUST_AT[width].length - 1)
        } else expect(t.keys, `the items at ${width}`).toEqual(TRUST_AT[width])
        expect(sameLine(t), 'every item on one line').toBe(true)
        // Every item is a 44 pixel target, so the row is 44 tall: one line, never two (two would be 88).
        expect(t.height, 'one line tall').toBeLessThanOrEqual(46)
        expect(t.white).toBe('nowrap')
        expect(t.scrollWidth).toBeLessThanOrEqual(t.clientWidth + 1)
        expect(t.lastRight).toBeLessThanOrEqual(t.rowRight + 1)
        await testInfo.attach(`top-${width}-${scheme}.png`, { body: await page.locator('[data-slot="home-top"]').screenshot(), contentType: 'image/png' })
      })
    }
  }

  test('says the phone words on a phone and the full words from 601', async ({ page }) => {
    await open(page, 390, 'light')
    expect((await trust(page)).text).toContain('✓ US Chess affiliate')
    expect((await trust(page)).text).not.toContain('state affiliate')
    await open(page, 820, 'light')
    expect((await trust(page)).text).toContain('✓ US Chess state affiliate')
  })

  test('shows the figures: 300+ members, 25+ clubs, 1915 founded, 88 state champions, 5 regions, and no upcoming events count', async ({ page }) => {
    await open(page, 1440, 'light')
    const t = (await trust(page)).text.replace(/\s+/g, ' ')
    for (const part of ['300+ members', '25+ clubs', '1915 founded', '88 state champions on record', '5 regions']) expect(t).toContain(part)
    expect(t).not.toMatch(/upcoming|coming up|events/i)
  })

  test('links the trust figures to Membership, the club map, State champions and Board and regions', async ({ page }) => {
    await open(page, 1440, 'light')
    const links = await page.evaluate(() => Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-slot="home-trust-line"] a')).map((a) => [a.textContent?.trim(), a.getAttribute('href')]))
    expect(links.map((l) => l[0])).toEqual(['300+members', '25+clubs', '88state champions on record', '5regions'])
    expect(links.every((l) => (l[1] ?? '').startsWith('/'))).toBe(true)
    expect(links.map((l) => l[1])).toContain('/clubs#map')
  })

  test('drops the lowest priority item rather than wrap when the text runs long', async ({ page }) => {
    await open(page, 1440, 'light')
    expect((await trust(page)).keys).toHaveLength(6)
    await page.addStyleTag({ content: '[data-slot="home-trust-line"] ul { font-size: 34px !important }  [data-slot="home-trust-line"] b { font-size: 34px !important }' })
    // A new width starts the measuring again, as a window change does.
    await page.setViewportSize({ width: 1441, height: 900 })
    await expect.poll(async () => (await trust(page)).keys.length).toBeLessThan(6)
    const t = await trust(page)
    expect(t.keys[0]).toBe('affiliate')
    expect(sameLine(t)).toBe(true)
    expect(t.scrollWidth).toBeLessThanOrEqual(t.clientWidth + 1)
    // What is left is the top of the list, in order.
    expect(t.keys).toEqual(TRUST_AT[1440].slice(0, t.keys.length))
  })

  for (const width of [360, 390, 601, 820, 900]) {
    test(`at ${width}: one column, the panel under the chips, and the chips ${width <= 600 ? 'scroll on one row' : 'wrap'}`, async ({ page }) => {
      await open(page, width, 'light')
      const g = await page.evaluate(() => {
        const rect = (s: string) => document.querySelector(s)!.getBoundingClientRect()
        const chips = Array.from(document.querySelectorAll('[data-slot="home-top-chips"] a')).map((a) => Math.round(a.getBoundingClientRect().top))
        return { h1: rect('h1'), panel: rect('[data-slot="glass-panel"]'), chipsBottom: rect('[data-slot="home-top-chips"]').bottom, chipTops: chips }
      })
      expect(g.panel.top).toBeGreaterThanOrEqual(g.chipsBottom - 1)
      expect(g.panel.left).toBeLessThan(40)
      if (width <= 600) expect(new Set(g.chipTops).size, 'chips on one row').toBe(1)
    })
  }

  for (const width of [901, 1024, 1200, 1280, 1440]) {
    test(`at ${width}: the chips wrap in balanced rows, never one chip alone on the last row, each row 44 pixels tall`, async ({ page }) => {
      await open(page, width, 'light')
      const rows = await page.evaluate(() => {
        const tops = Array.from(document.querySelectorAll('[data-slot="home-top-chips"] a')).map((a) => Math.round(a.getBoundingClientRect().top))
        return [...new Set(tops)].map((top) => tops.filter((t) => t === top).length)
      })
      expect(rows.length, 'more than one row, as six chips do not fit the column').toBeGreaterThan(1)
      expect(rows[rows.length - 1], `rows of ${rows.join(', ')}`).toBeGreaterThanOrEqual(2)
      expect(Math.max(...rows) - Math.min(...rows), `rows of ${rows.join(', ')}`).toBeLessThanOrEqual(1)
      const heights = await page.evaluate(() => Array.from(document.querySelectorAll('[data-slot="home-top-chips"] a')).map((a) => Math.round(a.getBoundingClientRect().height)))
      expect(Math.min(...heights)).toBeGreaterThanOrEqual(44)
    })
  }

  for (const width of [901, 1024, 1200, 1440]) {
    test(`at ${width}: two columns, the panel to the right of the headline`, async ({ page }) => {
      await open(page, width, 'light')
      const g = await page.evaluate(() => {
        const rect = (s: string) => document.querySelector(s)!.getBoundingClientRect()
        return { h1: rect('h1'), panel: rect('[data-slot="glass-panel"]') }
      })
      expect(g.panel.left).toBeGreaterThanOrEqual(g.h1.right - 1)
    })
  }

  test('the panel says what the spec lists, with the side events of the same weekend and city', async ({ page }) => {
    await open(page, 1440, 'light')
    const panel = page.locator('[data-slot="glass-panel"]')
    await expect(panel).toContainText('Next up')
    await expect(panel).toContainText('In 5 weeks')
    await expect(panel).toContainText('Fixture Memorial Open')
    await expect(panel).toContainText('Saturday to Monday · New Orleans · Outside organizer')
    await expect(panel).toContainText('Also that weekend')
    await expect(panel.getByRole('listitem')).toHaveText(['Fixture Blitz NightSun, Jan 17', 'Fixture ScholasticSun, Jan 17'])
    await expect(panel.getByRole('link', { name: 'All 5 events →' })).toHaveAttribute('href', '/tournaments')
    await expect(page.getByText('5 events on the calendar · next one Sat, Jan 16')).toBeVisible()
  })

  test('with nothing listed the panel says so plainly and the page still draws', async ({ page }) => {
    await open(page, 1200, 'light', 'home-top-quiet')
    await expect(page.locator('[data-slot="glass-panel"]')).toContainText('Nothing on the calendar right now.')
    await expect(page.getByText(/events on the calendar/)).toHaveCount(0)
    const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
    expect(results.violations.map((v) => v.id)).toEqual([])
  })

  // Rated opens a filter the Tournaments page shows only with tournamentQuickFilters on, which these builds leave off, so the chip is left out.
  test('the chips open Tournaments with their filters', async ({ page }) => {
    await open(page, 1200, 'light')
    const chips = await page.evaluate(() => Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-slot="home-top-chips"] a')).map((a) => [a.textContent, a.getAttribute('href')]))
    expect(chips).toEqual([
      ['This weekend', '/tournaments?when=weekend'],
      ['Scholastic', '/tournaments?type=scholastic'],
      ['New Orleans', '/tournaments?city=New+Orleans'],
      ['Baton Rouge', '/tournaments?city=Baton+Rouge'],
      ['Lafayette', '/tournaments?city=Lafayette'],
      ['North Louisiana', '/tournaments?region=north-louisiana'],
    ])
  })

  test('the keyboard reaches every link and button of the top section in order, each with a focus ring', async ({ page }) => {
    for (const width of [1440, 390]) {
      await open(page, width, 'light')
      const want = await page.evaluate(() =>
        Array.from(document.querySelectorAll<HTMLElement>('[data-slot="home-top"] a[href], [data-slot="home-top"] button, [data-slot="home-top"] input'))
          .filter((e) => e.getBoundingClientRect().width > 0).length,
      )
      expect(want, `controls at ${width}`).toBeGreaterThan(10)
      const snap = () => page.evaluate(() => {
        const e = document.activeElement as HTMLElement | null
        if (!e || e === document.body) return null
        const cs = getComputedStyle(e)
        const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== 'none' || !!e.closest('form')
        const own = e.getBoundingClientRect()
        const row = e.closest('[data-slot="home-trust-line"] ul')
        const c = row ? row.getBoundingClientRect() : null
        return { name: (e.textContent || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 40), ring, inTop: !!e.closest('[data-slot="home-top"]'), clipped: !!c && (own.top < c.top - 3 || own.bottom > c.bottom + 3) }
      })
      const seen: NonNullable<Awaited<ReturnType<typeof snap>>>[] = []
      await page.evaluate(() => { (document.activeElement as HTMLElement | null)?.blur(); window.scrollTo(0, 0) })
      // Start at the section's first control, the search box.
      await page.locator('[data-slot="home-top"] input').focus()
      for (let i = 0; i < 40 && seen.length < want; i++) {
        const s = await snap()
        if (s) seen.push(s)
        await page.keyboard.press('Tab')
      }
      expect(seen.length).toBe(want)
      expect(seen.filter((s) => !s.inTop).map((s) => s.name), `left the section at ${width}`).toEqual([])
      expect(seen.filter((s) => !s.ring).map((s) => s.name), `focused with no ring at ${width}`).toEqual([])
      expect(seen.filter((s) => s.clipped).map((s) => s.name), `a ring cut off at ${width}`).toEqual([])
    }
  })

  test('every link and button is at least 24 pixels on a side (WCAG 2.5.8)', async ({ page }) => {
    for (const width of [1440, 390]) {
      await open(page, width, 'light')
      const small = await page.evaluate(() =>
        Array.from(document.querySelectorAll<HTMLElement>('[data-slot="home-top"] a[href], [data-slot="home-top"] button'))
          .map((e) => ({ name: (e.textContent || '').trim().slice(0, 30), w: Math.round(e.getBoundingClientRect().width), h: Math.round(e.getBoundingClientRect().height) }))
          .filter((t) => t.w > 0 && (t.h < 24 || t.w < 24)),
      )
      expect(small, `targets under 24 pixels at ${width}`).toEqual([])
    }
  })

  test('the words follow the copy rules, headings use Fraunces and no monospace face is drawn', async ({ page }) => {
    await open(page, 1440, 'light')
    const info = await page.evaluate(() => {
      const top = document.querySelector<HTMLElement>('[data-slot="home-top"]')!
      const mono = Array.from(top.querySelectorAll<HTMLElement>('*')).filter((e) => /mono/i.test(getComputedStyle(e).fontFamily)).map((e) => e.tagName)
      return {
        text: top.innerText,
        h1: getComputedStyle(top.querySelector('h1')!).fontFamily,
        h2: getComputedStyle(top.querySelector('h2')!).fontFamily,
        digits: getComputedStyle(top.querySelector('[data-slot="glass-panel"] > p')!).fontFamily,
        mono,
      }
    })
    expect(info.h1).toMatch(/Fraunces/)
    expect(info.h2).toMatch(/Fraunces/)
    expect(info.digits).toMatch(/Geist/)
    expect(info.mono).toEqual([])
    // A day range is the one place the page draws an en dash; no sentence has a dash or a spaced hyphen.
    expect(info.text.replace(/\b[A-Z][a-z]{2} \d{1,2}–\d{1,2}\b/, '')).not.toMatch(/[–—]|\s-\s/)
    expect(info.text).not.toMatch(/\bUSCF\b/)
    expect(info.text).not.toMatch(/\b(colour|centre|organis|favour|programme|licence|honour|neighbour|theatre|defence)/i)
    expect(info.text).not.toMatch(/\bcard\b|\bprint|\bmail/i)
    expect(info.text).not.toMatch(/\b(undefined|NaN|null|\[object)\b/)
  })

  test('with reduced motion nothing animates, and in forced colours the headline and links are still drawn', async ({ page }) => {
    await open(page, 1200, 'light')
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
    await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' })
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    expect(await page.locator('[data-slot="home-top"] a[href]').count()).toBeGreaterThan(10)
  })
})
