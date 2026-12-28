// test/home-lighter/home-lighter.spec.ts
//
// The lighter homepage (homeLighter), read in the browser at the real address / on the lighter build, from the seeded
// database and the calendar of scripts/seed/home-lighter.sql. Run by the "lighter" project alone.
//
// - axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules finds nothing at 390, 820, 1200 and 1440 pixels, in light and in dark
// - one h1, no sideways scroll, and five bands in order: the top section, Start here, Coming up, the honour roll, membership
// - the next four events only, each with its Details link and no Add to calendar; "See all tournaments" goes to Tournaments
// - one row of three chips (This weekend, Scholastic, Near me), no status line and no count of the calendar
// - one side card, This weekend
// - the club finder: a ZIP code or a town goes to the Clubs page ordered from it, anything else to the Clubs page as it is,
//   and the page loads no map
// - the founding year, 1909, is shown once, linked to the notice, in the strip at every width
// - the strip: Since 1909, members, clubs and champions, each a link; from 601 pixels with the next LCA event or the latest champion
// - every control the page adds is 44 pixels high, and the page does not move while it loads
// - the button rule (docs/style/buttons.md): one gold button below the header, and links in sentences underlined
//
// Reads only.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from '../a11y/support'
import { goldButtons, plainLinksInText } from '../a11y/public-pages'
import { openHome } from './metrics'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const WIDTHS = [390, 820, 1200, 1440] as const

const heightFor = (width: number) => (width < 601 ? 844 : 900)

test.describe('the lighter homepage', () => {
  for (const width of WIDTHS) {
    for (const scheme of ['light', 'dark'] as const) {
      test(`has no accessibility violations at ${width}, ${scheme}`, async ({ page }) => {
        await openHome(page, width, heightFor(width), scheme)
        const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
        expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([])
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
      })
    }
  }

  test('has one h1 and five bands in order', async ({ page }) => {
    await openHome(page, 1440, 900)
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    const bands = await page.evaluate(() => {
      const root = document.querySelector('main')!.firstElementChild!
      return Array.from(root.children).map((c) => c.getAttribute('aria-label') ?? c.querySelector('h2')?.textContent ?? c.tagName)
    })
    expect(bands).toEqual(['Find your next game', 'Where do you want to start?', 'Coming up', 'State champions', 'Join the Louisiana Chess Association'])
  })

  test('lists the next four events with Details and no Add to calendar', async ({ page }) => {
    await openHome(page, 1440, 900)
    const list = page.locator('#events-heading').locator('xpath=ancestor::section[1]').locator('ul').first()
    const rows = list.locator('> li')
    expect(await rows.count()).toBe(4)
    await expect(page.getByText('Add to calendar')).toHaveCount(0)
    for (let i = 0; i < 4; i++) await expect(rows.nth(i).getByRole('link', { name: /^Details/ })).toBeVisible()
    const all = page.getByRole('link', { name: /See all tournaments/ })
    await expect(all).toHaveCount(1)
    await expect(all).toHaveAttribute('href', '/tournaments')
  })

  test('has one row of three chips, no status line and no count of the calendar', async ({ page }) => {
    await openHome(page, 1440, 900)
    const chips = page.locator('[data-slot="home-top-chips"] li')
    await expect(chips).toHaveText(['This weekend', 'Scholastic', 'Near me, clubs near you'])
    await expect(page.getByText(/events on the calendar/)).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'LCA events' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Partner events' })).toHaveCount(0)
    await expect(page.getByText(/All \d+ events/)).toHaveCount(0)
  })

  test('has one side card, This weekend', async ({ page }) => {
    await openHome(page, 1440, 900)
    await expect(page.locator('[data-side-card]')).toHaveCount(1)
    await expect(page.getByText('This weekend', { exact: true }).first()).toBeVisible()
  })

  test('shows 1909 once in its content at every width, in the strip, a link a finger can press', async ({ page }) => {
    for (const width of [1440, 820, 601, 600, 390, 320]) {
      await openHome(page, width, heightFor(width))
      const text = await page.locator('main').innerText()
      expect(text.match(/1909/g)?.length ?? 0, `at ${width}`).toBe(1)
      expect(text.match(/1915/g)?.length ?? 0, `at ${width}`).toBe(0)
      await expect(page.locator('[data-slot="affiliate-line"]')).toHaveText('US Chess state affiliate', { useInnerText: true, ignoreCase: true })
      const link = page.locator('main').getByRole('link', { name: /the 1909 newspaper notice/ })
      await expect(link).toHaveCount(1)
      await expect(link).toHaveAttribute('href', /archive\.org\/details\/per_chicago-daily-tribune_1910-01-02_69_1\/page\/n25/)
      await expect(link).toHaveAttribute('target', '_blank')
      await link.scrollIntoViewIfNeeded()
      const box = (await link.boundingBox())!
      expect(box.height, `height at ${width}`).toBeGreaterThanOrEqual(44)
      expect(box.width, `width at ${width}`).toBeGreaterThanOrEqual(44)
      // The whole box takes the press, the words around it included.
      expect(await link.evaluate((a) => {
        const r = a.getBoundingClientRect()
        return [r.top + 2, r.bottom - 2].every((y) => a.contains(document.elementFromPoint(r.left + r.width / 2, y)))
      }), `pressable at ${width}`).toBe(true)
    }
  })

  test('draws the wide strip from 601 pixels, on at most two rows, inside the window', async ({ page }) => {
    for (const width of [601, 820, 901, 1024, 1280, 1920]) {
      await openHome(page, width, heightFor(width))
      await expect(page.locator('[data-slot="home-trust-line"]'), `at ${width}`).toHaveCount(0)
      await expect(page.locator('[data-slot="home-phone-strip"]'), `at ${width}`).toBeHidden()
      const strip = page.locator('[data-slot="home-wide-strip"]')
      await expect(strip.locator('ul a'), `at ${width}`).toHaveCount(4)
      await expect(strip.locator('[data-slot="strip-next"], [data-slot="strip-champion"]'), `at ${width}`).toHaveCount(1)
      const tops = await strip.locator('ul a').evaluateAll((all) => all.map((a) => Math.round(a.getBoundingClientRect().top)))
      expect(new Set(tops).size, `figures on one row at ${width}`).toBe(1)
      const boxes = await strip.locator('a').evaluateAll((all) => all.map((a) => a.getBoundingClientRect()).filter((r) => r.width > 0).map((r) => ({ w: r.width, h: r.height, left: r.left, right: r.right })))
      for (const b of boxes) {
        expect(Math.min(b.w, b.h), `at ${width}`).toBeGreaterThanOrEqual(44)
        expect(b.left >= 0 && b.right <= width, `inside at ${width}`).toBe(true)
      }
      expect((await strip.boundingBox())!.height, `height at ${width}`).toBeLessThan(width < 901 ? 170 : 110)
    }
  })

  test('wraps the wide strip instead of overflowing at a 24 pixel root', async ({ page }) => {
    for (const width of [601, 901, 1024, 1280]) {
      await openHome(page, width, 900)
      await page.evaluate(() => { document.documentElement.style.fontSize = '24px' })
      const over = await page.locator('[data-slot="home-wide-strip"]').evaluate((s) => Array.from(s.querySelectorAll('a')).filter((a) => {
        const r = a.getBoundingClientRect()
        const box = a.parentElement!.getBoundingClientRect()
        return r.width > 0 && (r.right > box.right + 1 || r.right > window.innerWidth)
      }).map((a) => a.textContent))
      expect(over, `at ${width}`).toEqual([])
    }
  })

  test('on a phone draws four items on one row, each a link 44 pixels or more', async ({ page }) => {
    for (const width of [320, 390, 600]) {
      await openHome(page, width, heightFor(width))
      const links = page.locator('[data-slot="home-phone-strip"]').getByRole('link')
      await expect(links, `at ${width}`).toHaveCount(4)
      await expect(links).toContainText(['Since1909', 'members', 'clubs', 'champions'], { useInnerText: false })
      const boxes = await links.evaluateAll((all) => all.map((a) => { const r = a.getBoundingClientRect(); return { top: Math.round(r.top), w: r.width, h: r.height } }))
      expect(new Set(boxes.map((b) => b.top)).size, `one row at ${width}`).toBe(1)
      for (const b of boxes) expect(Math.min(b.w, b.h), `at ${width}`).toBeGreaterThanOrEqual(44)
    }
  })

  test('wraps the strip instead of overflowing at a 24 pixel root', async ({ page }) => {
    await openHome(page, 320, 844)
    await page.evaluate(() => { document.documentElement.style.fontSize = '24px' })
    const fits = await page.locator('[data-slot="home-phone-strip"] ul').evaluate((ul) => ul.scrollWidth <= ul.clientWidth + 1)
    expect(fits).toBe(true)
  })

  test('has one champions link and no decade links', async ({ page }) => {
    await openHome(page, 1440, 900)
    const band = page.locator('section[aria-labelledby="champions-heading"]')
    await expect(band.getByRole('link')).toHaveCount(1)
    await expect(band.getByRole('link')).toHaveAttribute('href', /champions/)
    await expect(page.getByRole('navigation', { name: 'State champions by decade' })).toHaveCount(0)
  })

  test('has a compact membership band with the prices and no benefits list', async ({ page }) => {
    await openHome(page, 1440, 900)
    const band = page.locator('section[aria-labelledby="membership-heading"]')
    await expect(band.getByRole('link', { name: 'Join LCA' })).toBeVisible()
    await expect(band.getByRole('link', { name: 'Renew' })).toBeVisible()
    await expect(band.getByRole('link', { name: /See everything membership includes/ })).toBeVisible()
    await expect(band.getByText('A vote in LCA board elections')).toHaveCount(0)
    await expect(band.locator('li')).toHaveCount(4)
  })

  test.describe('the club finder', () => {
    async function find(page: Page, text: string): Promise<string> {
      await openHome(page, 1440, 900)
      const form = page.getByRole('search', { name: 'Find a club' })
      await form.getByRole('searchbox', { name: 'Find a club near you' }).fill(text)
      await form.getByRole('button', { name: 'Find clubs' }).click()
      await page.waitForURL(/\/clubs/)
      const url = new URL(page.url())
      return `${url.pathname}${url.search}`
    }

    test('sends a ZIP code to the Clubs page ordered from it', async ({ page }) => {
      expect(await find(page, '70808')).toBe('/clubs?near=70808')
    })
    test('sends a town the same way', async ({ page }) => {
      expect(await find(page, 'Monroe')).toMatch(/^\/clubs\?near=\d{5}$/)
    })
    test('sends anything else to the Clubs page as it is', async ({ page }) => {
      expect(await find(page, 'zzzz')).toBe('/clubs')
      expect(await find(page, '')).toBe('/clubs')
    })
    test('has Near me, which asks for the place and goes to the Clubs page', async ({ page, context }) => {
      await context.grantPermissions(['geolocation'])
      await context.setGeolocation({ latitude: 30.4515, longitude: -91.1871 })
      await openHome(page, 1440, 900)
      await page.getByRole('search', { name: 'Find a club' }).getByRole('button', { name: 'Near me' }).click()
      await page.waitForURL(/\/clubs\?near=\d{5}$/)
    })
    test('loads no map and no outside script', async ({ page, external }) => {
      const requests: string[] = []
      page.on('request', (r) => requests.push(r.url()))
      await openHome(page, 1440, 900)
      expect(requests.filter((u) => /maps\.(googleapis|gstatic)\.com|google\.com\/maps/.test(u))).toEqual([])
      expect(external).toEqual([])
    })
  })

  for (const width of [390, 1280] as const) {
    test(`has one gold button below the header, and underlined links in text, at ${width}`, async ({ page }) => {
      await openHome(page, width, heightFor(width))
      expect(await goldButtons(page), 'gold buttons below the header').toHaveLength(1)
      expect(await plainLinksInText(page), 'links in text with no underline').toEqual([])
    })
  }

  test('draws every control the page adds at 44 pixels high', async ({ page }) => {
    for (const width of [1440, 390]) {
      await openHome(page, width, heightFor(width))
      const small = await page.evaluate(() => {
        const sels = ['[data-slot="club-finder"] a,[data-slot="club-finder"] button,[data-slot="club-finder"] input', '[data-slot="home-top-chips"] a,[data-slot="home-top-chips"] button', 'section[aria-labelledby="events-heading"] a,section[aria-labelledby="champions-heading"] a,section[aria-labelledby="membership-heading"] a,section[aria-labelledby="membership-heading"] button']
        return sels.flatMap((s) => Array.from(document.querySelectorAll(s))).filter((el) => {
          const r = el.getBoundingClientRect()
          return r.width > 1 && r.height > 1 && r.height < 44
        }).map((el) => `${el.tagName} ${(el.textContent ?? '').trim().slice(0, 30)} ${Math.round(el.getBoundingClientRect().height)}`)
      })
      expect(small, `at ${width}`).toEqual([])
    }
  })

  test('does not move while it loads', async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __cls: number }
      w.__cls = 0
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) w.__cls += e.value
      }).observe({ type: 'layout-shift', buffered: true })
    })
    for (const [width, height] of [[1350, 800], [390, 844]] as const) {
      await page.setViewportSize({ width, height })
      await page.goto('/')
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => undefined)
      await page.waitForTimeout(2500)
      const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls)
      expect(cls, `at ${width}`).toBeLessThan(0.1)
    }
  })
})
