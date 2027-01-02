// test/a11y/tournaments-new.spec.ts
//
// The new Tournaments page (WS04), run through the browser with newTournaments on: the four views, the preview and
// the filter line, at 1280 and 390 pixels, on a light and a dark device. Each state is read for axe (WCAG 2.0, 2.1
// and 2.2 A and AA; every finding fails), one h1, no sideways scroll of the page, a picked row that says so in words
// (aria-current) and not by colour alone, the filter line's remove button on each filter in force, the keyboard (J and
// K move through the rows, Esc closes the preview and gives the focus back to the row), and the Calendar's grid with
// one cell in the tab order that the arrow keys move.
//
// Only the a11y-tournaments build runs this file (playwright.config.ts). The pages' own axe readings in every look
// are in scopes.spec.ts, which names this build for them.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, openDrawn, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const WIDTHS = [1280, 390] as const
const SCHEMES = ['light', 'dark'] as const

const STATES = [
  { name: 'the list', route: '/tournaments' },
  { name: 'the list with a preview', route: '/tournaments?event=fx-t-open' },
  { name: 'the table', route: '/tournaments?view=table' },
  { name: 'the calendar', route: '/tournaments?view=calendar' },
  { name: 'the map', route: '/tournaments?view=map' },
  { name: 'the list with filters in force', route: '/tournaments?when=3-months&type=classical' },
  { name: 'the list for one town, as a homepage chip opens it', route: '/tournaments?city=Monroe', content: 'Fixture Saturday Quads' },
  { name: 'the list for every state', route: '/tournaments?state=all' },
  { name: 'the results tab', route: '/tournaments?when=past', content: 'Fixture Summer Championship' },
  { name: 'the list with nothing that matches', route: '/tournaments?city=Nowhere', content: 'No tournaments match these filters.' },
] as const

const FIXTURE_ROW = 'Fixture Fall Open'

const PARTNER = { name: 'the partner page', route: '/tournaments/p/fx-partner-1' } as const

async function open(page: Page, route: string, content: string = FIXTURE_ROW) {
  // On a phone the Calendar lists only the chosen day's events under the month, so it is drawn when that line is.
  const phoneCalendar = route.includes('view=calendar') && content === FIXTURE_ROW && (page.viewportSize()?.width ?? 1280) < 640
  await openDrawn(page, route, [page.getByRole('main').getByRole('heading', { level: 1, name: 'Tournaments' }), phoneCalendar ? page.getByRole('main').getByRole('heading', { level: 3, name: /\d+ tournaments?/ }) : page.getByRole('main').getByText(content).first()])
  await page.evaluate(() => document.fonts.ready)
}

test.use({ reducedMotion: 'reduce' })

for (const scheme of SCHEMES) {
  for (const width of WIDTHS) {
    for (const state of STATES) {
      test(`${state.name} reads clean on a ${scheme} device at ${width} pixels`, async ({ page, external }) => {
        const errors: string[] = []
        page.on('pageerror', (e) => errors.push(e.message))
        await page.emulateMedia({ colorScheme: scheme })
        await page.setViewportSize({ width, height: 900 })
        await open(page, state.route, 'content' in state ? state.content : FIXTURE_ROW)
        expect(await page.getByRole('main').getByRole('heading', { level: 1 }).count()).toBe(1)
        const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
        expect(results.violations.map((v) => `${v.id} at ${v.nodes.map((n) => n.target.map(String).join(' ')).join('; ')}`)).toEqual([])
        // The page itself never scrolls sideways; the table scrolls inside its own box.
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true)
        expect(errors, 'script errors on the page').toEqual([])
        expect(external, 'requests to hosts other than the local server').toEqual([])
      })
    }
  }
}

for (const scheme of SCHEMES) {
  for (const width of WIDTHS) {
    test(`${PARTNER.name} reads clean on a ${scheme} device at ${width} pixels, with the organizer's site opening in a new tab`, async ({ page, external }) => {
      await page.emulateMedia({ colorScheme: scheme })
      await page.setViewportSize({ width, height: 900 })
      await openDrawn(page, PARTNER.route, [page.getByRole('main').getByRole('heading', { level: 1, name: 'Fixture Gulf Coast Open' }), page.getByRole('region', { name: 'Facts' })])
      const site = page.getByRole('link', { name: /Register on organizer's site/ })
      await expect(site).toHaveAttribute('target', '_blank')
      await expect(site).toHaveAttribute('rel', /noopener/)
      const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
      expect(results.violations.map((v) => `${v.id} at ${v.nodes.map((n) => n.target.map(String).join(' ')).join('; ')}`)).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true)
      expect(external, 'requests to hosts other than the local server').toEqual([])
    })
  }
}

test('a picked row says so with aria-current, the address holds it, Esc closes the preview and the focus returns to the row', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, '/tournaments')
  const row = page.getByRole('main').getByRole('button', { name: new RegExp(FIXTURE_ROW) }).first()
  await row.click()
  await expect(page).toHaveURL(/event=fx-t-open/)
  await expect(row).toHaveAttribute('aria-current', 'true')
  const pane = page.getByRole('complementary', { name: new RegExp(`${FIXTURE_ROW}, preview`) })
  await expect(pane).toBeVisible()
  await expect(pane.getByRole('link', { name: /^Register/ })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page).not.toHaveURL(/event=/)
  await expect(pane).toHaveCount(0)
  await expect(row).toBeFocused()
})

test('below 1280 pixels the preview opens under the header, with Back and Close in sight and nothing over them, also once it is scrolled', async ({ page }) => {
  for (const view of ['list', 'table', 'calendar']) {
    for (const [width, height] of [[700, 900], [768, 1024], [844, 390], [1024, 768], [1100, 800], [1279, 800]] as const) {
      await page.setViewportSize({ width, height })
      await open(page, `/tournaments?view=${view}&event=fx-t-open`)
      const pane = page.getByRole('complementary', { name: new RegExp(`${FIXTURE_ROW}, preview`) })
      for (const scrolled of [false, true]) {
        if (scrolled) await page.locator('[data-slot="preview-drawer"]').evaluate((el) => { el.scrollTop = el.scrollHeight })
        for (const name of [`‹ Back to ${view}`, 'Close preview']) {
          const button = pane.getByRole('button', { name })
          await expect(button, `${name}, ${view} at ${width}`).toBeVisible()
          const onTop = await button.evaluate((el) => {
            const box = el.getBoundingClientRect()
            return [box.top + 4, box.bottom - 4].every((y) => el.contains(document.elementFromPoint(box.left + box.width / 2, y)))
          })
          expect(onTop, `${name}, ${view} at ${width}${scrolled ? ', scrolled' : ''}: nothing covers it`).toBe(true)
        }
      }
      await pane.getByRole('button', { name: 'Close preview' }).click()
      await expect(pane).toHaveCount(0)
    }
  }
})

test('J and K move through the rows and the address follows', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, '/tournaments')
  await page.locator('main').click({ position: { x: 5, y: 5 } })
  const eventOf = () => new URL(page.url()).searchParams.get('event')
  await page.keyboard.press('j')
  await expect.poll(eventOf).not.toBeNull()
  const first = eventOf()
  await page.keyboard.press('j')
  await expect.poll(eventOf).not.toBe(first)
  await page.keyboard.press('k')
  await expect.poll(eventOf).toBe(first)
})

test('a filter in force shows its own remove button, and taking it off updates the address and the list', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, '/tournaments?when=3-months&type=classical')
  await expect(page.getByRole('button', { name: 'Remove When filter: Next 3 months' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Clear all' })).toBeVisible()
  await page.getByRole('button', { name: 'Remove When filter: Next 3 months' }).click()
  await expect(page).toHaveURL(/\/tournaments\?type=classical$/)
  // The State of Louisiana counts as a filter in force, as it does on the live page, so Clear all stays with the type.
  await page.getByRole('button', { name: 'Remove filter: Type: Classical' }).click()
  await expect(page).toHaveURL(/\/tournaments$/)
  await page.getByRole('button', { name: 'Remove Where filter: Louisiana' }).click()
  await expect(page).toHaveURL(/\/tournaments\?state=all$/)
  await expect(page.getByRole('button', { name: 'Clear all' })).toHaveCount(0)
})

test('the calendar is a grid with one cell in the tab order that the arrow keys move', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await open(page, '/tournaments?view=calendar')
  const grid = page.getByRole('grid')
  await expect(grid.locator('button[tabindex="0"]')).toHaveCount(1)
  const cell = grid.locator('button[tabindex="0"]')
  await cell.focus()
  const from = await cell.getAttribute('data-day')
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute('data-day'))).not.toBe(from)
})

test('the table keeps Date and Event in view when it scrolls sideways, and has no bell column', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 })
  await open(page, '/tournaments?view=table')
  const table = page.getByRole('main').getByRole('table')
  await expect(table.getByRole('columnheader')).toHaveCount(4)
  await expect(table.getByRole('button', { name: /remind/i })).toHaveCount(0)
  const box = page.getByRole('region', { name: 'Tournaments' })
  await box.evaluate((el) => { el.scrollLeft = 200 })
  const header = table.getByRole('rowheader', { name: FIXTURE_ROW })
  const left = await header.evaluate((el) => el.getBoundingClientRect().left)
  expect(left).toBeLessThan(400)
  await expect(header).toBeInViewport()
})

// ── The live page's addresses, in the browser ────────────────────────────────

const shownNames = (page: Page) => page.getByRole('main').locator('[data-event-row]').evaluateAll((els) => els.map((el) => el.textContent ?? ''))

test('a town from a homepage chip narrows the list to that town, and the State of Louisiana is named', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await open(page, '/tournaments?city=Monroe', 'Fixture Saturday Quads')
  const rows = await shownNames(page)
  expect(rows).toHaveLength(1)
  expect(rows[0]).toContain('Fixture Saturday Quads')
  await expect(page.getByRole('button', { name: 'Remove filter: Town: Monroe' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Remove Where filter: Louisiana' })).toBeVisible()
})

test('a region narrows the list by town, and State: Mississippi and All reach the partner events outside Louisiana', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await open(page, '/tournaments?region=north-louisiana', 'Fixture Saturday Quads')
  expect(await shownNames(page)).toHaveLength(1)
  await page.goto('/tournaments?state=MS')
  await expect(page.getByRole('main').getByText('Fixture Gulf Coast Open').first()).toBeVisible()
  expect(await shownNames(page)).toHaveLength(1)
  await page.goto('/tournaments')
  await expect(page.getByRole('main').getByText(FIXTURE_ROW).first()).toBeVisible()
  expect((await shownNames(page)).join(' ')).not.toContain('Gulf Coast')
  await page.goto('/tournaments?state=all')
  await expect(page.getByRole('main').getByText('Fixture Gulf Coast Open').first()).toBeVisible()
})

test('on a phone the month calendar is behind the Calendar button, not between the list and the preview', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page, '/tournaments')
  await expect(page.getByRole('grid')).toHaveCount(0)
  await page.getByRole('button', { name: 'Calendar', exact: true }).click()
  await expect(page).toHaveURL(/view=calendar/)
  await expect(page.getByRole('grid')).toBeVisible()
  await page.getByRole('button', { name: 'List', exact: true }).click()
  await expect(page.getByRole('grid')).toHaveCount(0)
})

test('each event says who runs it in words, and a partner event\'s link leaves the site honestly', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, '/tournaments?state=all')
  const main = page.getByRole('main')
  await expect(main.getByText('LCA event').first()).toBeVisible()
  await expect(main.getByText('Outside organizer').first()).toBeVisible()
  await main.getByRole('button', { name: /Fixture Gulf Coast Open/ }).first().click()
  const link = page.getByRole('complementary').getByRole('link', { name: /Register on organizer's site/ })
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(link).toHaveAttribute('rel', /noopener/)
  await expect(link).toContainText('(opens in a new tab)')
})

test('every word of the page is 14 pixels or larger, and every button is 44 pixels square or more, on a phone and on a desktop', async ({ page }) => {
  for (const [width, height] of [[390, 844], [1280, 900]] as const) {
    await page.setViewportSize({ width, height })
    for (const route of ['/tournaments', '/tournaments?view=calendar', '/tournaments?view=table', '/tournaments?event=fx-t-open']) {
      await open(page, route)
      const small = await page.getByRole('main').evaluate((main) => {
        const out: string[] = []
        const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT)
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const text = (node.textContent ?? '').trim()
          const el = node.parentElement
          if (!text || !el || el.closest('[aria-hidden="true"], .sr-only, script, style')) continue
          const box = el.getBoundingClientRect()
          if (box.width === 0 || box.height === 0) continue
          const size = parseFloat(getComputedStyle(el).fontSize)
          if (size < 14) out.push(`${size}px "${text.slice(0, 40)}"`)
        }
        return out
      })
      expect(small, `${route} at ${width}`).toEqual([])
      const tight = await page.getByRole('main').evaluate((main) => {
        const out: string[] = []
        for (const el of main.querySelectorAll<HTMLElement>('button, [role="button"], a')) {
          // A link inside a run of words, and the site-wide page header's trail, which the header's own specs read.
          if (el.closest('p, li > p, [data-slot="hero-trail"]')) continue
          const box = el.getBoundingClientRect()
          if (box.width === 0 || box.height === 0) continue
          if (box.width < 43.5 || box.height < 43.5) out.push(`${Math.round(box.width)}x${Math.round(box.height)} ${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40)}`)
        }
        return out
      })
      expect(tight, `${route} at ${width}`).toEqual([])
    }
  }
})

test('the view buttons sit in the filter row, 44 pixels high, with no Upcoming, Results or Sort control and the page never scrolling sideways', async ({ page }) => {
  for (const [width, height] of [[390, 844], [1280, 900]] as const) {
    await page.setViewportSize({ width, height })
    await open(page, '/tournaments')
    const row = page.getByRole('group', { name: 'Search and filter' })
    const display = row.getByRole('group', { name: 'Display' })
    // The Table needs width: a phone's row is List, Calendar and Map, each with its word.
    await expect(display.getByRole('button')).toHaveText(width < 640 ? ['List', 'Calendar', 'Map'] : ['List', 'Calendar', 'Map', 'Table'])
    for (const button of await display.getByRole('button').all()) {
      const box = (await button.boundingBox())!
      expect(box.height, `${width}`).toBeGreaterThanOrEqual(43.5)
      expect(box.width, `${width}`).toBeGreaterThanOrEqual(43.5)
    }
    await expect(page.getByRole('main').getByRole('group', { name: 'Which tournaments' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Results' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Sort/ })).toHaveCount(0)
    // On a phone the views and the Filters button are the one row and the search box is in the panel it opens; on a desktop the views close the search line.
    const views = (await display.boundingBox())!
    if (width < 640) {
      const filters = (await row.getByRole('button', { name: /^Filters/ }).boundingBox())!
      expect(Math.abs(views.y + views.height / 2 - (filters.y + filters.height / 2))).toBeLessThan(8)
      await expect(row.getByRole('searchbox')).toBeHidden()
    } else {
      const search = (await row.getByRole('searchbox').boundingBox())!
      if (width >= 1280) expect(Math.abs(views.y + views.height / 2 - (search.y + search.height / 2))).toBeLessThan(search.height)
      else expect(views.y).toBeGreaterThanOrEqual(search.y + search.height - 1)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true)
  }
  // Upcoming is a choice in When, the days from today on.
  await page.setViewportSize({ width: 1280, height: 900 })
  await open(page, '/tournaments?when=3-months')
  await page.getByRole('button', { name: 'When: Next 3 months' }).click()
  await page.getByRole('button', { name: 'Upcoming' }).click()
  await expect(page).toHaveURL(/\/tournaments$/)
})

test('a list that fails to load says so in plain words, and Try again draws it', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  let failed = 0
  await page.route(/\/api\/events\?/, async (route) => {
    if (failed < 1) { failed += 1; await route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"x"}' }); return }
    await route.continue()
  })
  await page.goto('/tournaments')
  const alert = page.getByRole('alert')
  await expect(alert).toContainText('The tournaments could not be loaded.')
  await alert.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('main').getByText(FIXTURE_ROW).first()).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('the list arrives without the page jumping: the loading blocks hold its place', async ({ page }) => {
  for (const [width, height] of [[390, 844], [1280, 900]] as const) {
    await page.setViewportSize({ width, height })
    await page.addInitScript(() => {
      const w = window as unknown as { __cls: number }
      w.__cls = 0
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as unknown as Array<{ value: number; hadRecentInput: boolean }>) if (!entry.hadRecentInput) w.__cls += entry.value
      }).observe({ type: 'layout-shift', buffered: true })
    })
    await open(page, '/tournaments')
    await page.waitForTimeout(500)
    const shift = await page.evaluate(() => (window as unknown as { __cls: number }).__cls)
    expect(shift, `layout shift at ${width}`).toBeLessThan(0.1)
  }
})

test('on a desktop the search box and the filters share one row, search first; on a phone the row is the views and one Filters button, and the search box is in its panel', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await open(page, '/tournaments')
  const search = page.getByRole('searchbox', { name: /Search tournaments/ })
  const where = page.getByRole('button', { name: /^Where:/ })
  const sBox = (await search.boundingBox())!
  const wBox = (await where.boundingBox())!
  expect(Math.abs(sBox.y + sBox.height / 2 - (wBox.y + wBox.height / 2))).toBeLessThan(8)
  expect(sBox.x).toBeLessThan(wBox.x)
  await expect(page.getByRole('button', { name: /^Filters/ })).toBeHidden()
  await page.setViewportSize({ width: 390, height: 844 })
  const filters = page.getByRole('button', { name: /^Filters/ })
  await expect(filters).toBeVisible()
  await expect(search).toBeHidden()
  await expect(where).toBeHidden()
  const f = (await filters.boundingBox())!
  expect(f.height).toBeGreaterThanOrEqual(43.5)
  await filters.click()
  await expect(filters).toHaveAttribute('aria-expanded', 'true')
  await expect(search).toBeVisible()
  await expect(where).toBeVisible()
  expect((await where.boundingBox())!.height).toBeGreaterThanOrEqual(43.5)
  await page.getByRole('button', { name: /^Show \d+ tournaments?$/ }).click()
  await expect(search).toBeHidden()
})

// ── A phone's list is the page ───────────────────────────────────────────────

for (const width of [390, 320]) {
  test(`on a phone ${width} wide the header counts what is coming up, a row opens in place and closes with the same tap, and nothing scrolls sideways`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 })
    await open(page, '/tournaments')
    await expect(page.locator('[data-slot="tournaments-count"]')).toHaveText(/^\d+ coming up in Louisiana$/)
    await expect(page.getByRole('link', { name: /State champions/ })).toHaveCount(0)
    const row = page.getByRole('main').getByRole('button', { name: new RegExp(FIXTURE_ROW) }).first()
    await row.click()
    await expect(page).toHaveURL(/event=fx-t-open/)
    await expect(row).toHaveAttribute('aria-expanded', 'true')
    // No pane or drawer: the facts and the one button are under the row, in the page.
    await expect(page.getByRole('complementary')).toHaveCount(0)
    const details = page.locator('[data-slot="row-details"]')
    await expect(details).toHaveCount(1)
    await expect(details.getByRole('link')).toHaveCount(1)
    const rowBox = (await row.boundingBox())!
    const detailsBox = (await details.boundingBox())!
    expect(detailsBox.y).toBeGreaterThanOrEqual(rowBox.y + rowBox.height - 1)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true)
    await row.click()
    await expect(details).toHaveCount(0)
    await expect(page).not.toHaveURL(/event=/)
    await expect(row).toBeFocused()
  })
}

// ── The right-hand column and the calendar feed ─────────────────────────────

test('the List view\'s right column is drawn from 1280 pixels with the feed last; below that the feed is a block under the list', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await open(page, '/tournaments')
  // Two copies are in the page (the column's and the one under the list); only the one that fits the width shows.
  const feed = page.locator('section[aria-label="Calendar feed"]')
  await expect(feed).toHaveCount(2)
  const visible = feed.locator('visible=true')
  await expect(visible).toHaveCount(1)
  const cards = page.getByRole('region', { name: 'For organizers' })
  const cBox = (await cards.boundingBox())!
  const fBox = (await visible.boundingBox())!
  expect(fBox.y).toBeGreaterThan(cBox.y + cBox.height - 1)
  expect(Math.abs(fBox.x - cBox.x)).toBeLessThan(2)
  await expect(visible.getByRole('link', { name: 'Subscribe to this list' })).toHaveAttribute('href', /^webcal:\/\//)
  await expect(page.getByText(/Showing .* run by the LCA/)).toHaveCount(0)
  for (const width of [1024, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await expect(page.getByRole('region', { name: 'For organizers' })).toBeHidden()
    const below = feed.locator('visible=true')
    await expect(below).toHaveCount(1)
    const list = (await page.locator('[data-event-row]').last().boundingBox())!
    expect((await below.boundingBox())!.y).toBeGreaterThan(list.y)
  }
})

test('the Table has the right column from 1280 pixels and still fits: no sideways scroll, "LCA event" on one line, Status in view; the Calendar has no column', async ({ page }) => {
  for (const width of [1280, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await open(page, '/tournaments?view=table')
    await expect(page.getByRole('region', { name: 'New to tournaments?' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Calendar feed' }).locator('visible=true')).toHaveCount(1)
    const box = page.getByRole('main').getByRole('table').locator('xpath=ancestor::*[@role="region"][1]')
    expect(await box.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), `table scrolls sideways at ${width}`).toBe(true)
    const table = page.getByRole('main').getByRole('table')
    await expect(table.getByRole('columnheader')).toHaveCount(4)
    for (const tag of await table.getByText('LCA event').all()) {
      // One line of text: the words' own rectangles are one, whatever the row's height.
      expect(await tag.evaluate((el) => { const r = document.createRange(); r.selectNodeContents(el); return new Set([...r.getClientRects()].map((b) => Math.round(b.top))).size }), `LCA event wraps at ${width}`).toBe(1)
    }
    await expect(table.getByRole('columnheader', { name: /Status/ })).toBeInViewport()
    // The table sits beside the column, and the column keeps its 400 pixels.
    const t = (await box.boundingBox())!
    const c = (await page.getByRole('region', { name: 'New to tournaments?' }).boundingBox())!
    expect(t.x + t.width).toBeLessThanOrEqual(c.x)
    await open(page, '/tournaments?view=calendar')
    await expect(page.getByRole('region', { name: 'New to tournaments?' })).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'Calendar feed' })).toBeVisible()
  }
})

test('the feed is left out when a town, a search or more than one state is chosen', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await open(page, '/tournaments?city=Monroe', 'Fixture Saturday Quads')
  await expect(page.getByRole('region', { name: 'Calendar feed' })).toHaveCount(0)
  await open(page, '/tournaments?state=all')
  await expect(page.getByRole('region', { name: 'Calendar feed' })).toHaveCount(0)
})

// The filter menus open over the list, whose month headings stay in view as it scrolls: every choice on screen must be
// the thing on top where it is drawn, or a click lands on what covers it.
for (const view of ['list', 'table', 'calendar', 'map'] as const) {
  test(`nothing covers an open filter menu in the ${view} view at 1280 by 800`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await open(page, `/tournaments${view === 'list' ? '' : `?view=${view}`}`)
    for (const name of ['Where', 'When', 'Type']) {
      const button = page.getByRole('main').getByRole('button', { name: new RegExp(`^${name}:`) })
      await button.click()
      const covered = await button.evaluate((el) => {
        const menu = el.parentElement!.parentElement!.lastElementChild as HTMLElement
        const box = menu.getBoundingClientRect()
        return [...menu.querySelectorAll('button')].flatMap((choice) => {
          const at = choice.getBoundingClientRect()
          const x = at.left + at.width / 2
          const y = at.top + at.height / 2
          // Choices scrolled out of the menu's own box, or below the window, are not on screen to be covered.
          if (y < box.top || y > box.bottom || y > window.innerHeight) return []
          return choice.contains(document.elementFromPoint(x, y)) ? [] : [choice.textContent ?? '']
        })
      })
      expect(covered, `covered choices under ${name}`).toEqual([])
      await page.keyboard.press('Escape')
    }
  })
}
