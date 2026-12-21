// test/a11y/tournaments-map.spec.ts
//
// The Tournaments page's Map view (decision 116), on both builds, from the
// seeded local database (scripts/seed/fixtures.sql: three upcoming LCA
// events in Baton Rouge, Monroe and Lafayette, and a partner event in
// Gulfport, Mississippi):
// - the map is drawn from the site's own files: no request leaves the local
//   server, and the Calendar view, the default, never loads the map's code;
// - the map has a heading, each town with events is a button named for its
//   town and count, at least 44 by 44 pixels, and the same events are listed
//   by town below it;
// - a pin's popover opens from the keyboard, the map zoomed in on its town,
//   with the focus on its first event, Escape closes it and gives the focus back to the pin, and the pin
//   shows a ring when the keyboard reaches it;
// - axe finds nothing in the map's own parts (the map with its popover open,
//   and the list by town), in the light look and, on a11y-on, in dark mode.
//   The hero, the banner and the details are the page's, as they were
//   before the map: in today's look they hold three findings older than the
//   map (the banner's grey words on its gold tint, the details' green
//   "Registration open" and the hero's State champions link), which the new
//   look already fixes, so they are left to the page's own work;
// - the wheel zooms only with Ctrl held, so the page still scrolls past it.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, openDrawn, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const PINS = ['Baton Rouge, LA, 1 tournament', 'Lafayette, LA, 1 tournament', 'Monroe, LA, 1 tournament']

test.use({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' })

const map = (page: Page) => page.getByRole('group', { name: 'Tournament map' })
const pin = (page: Page, name: string) => map(page).getByRole('button', { name, exact: true })

/** Axe's findings in the map's own parts, each as "rule: target". */
async function findings(page: Page): Promise<string[]> {
  const results = await new AxeBuilder({ page }).include('[data-map-part]').withTags(AXE_TAGS).analyze()
  return results.violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.map(String).join(' ')}`))
}

test('the Calendar view loads no map code, and the Map view draws the map from the site alone', async ({ page, external }, testInfo) => {
  const scripts: string[] = []
  page.on('request', (r) => { if (r.resourceType() === 'script') scripts.push(new URL(r.url()).pathname) })
  // The page opens on the Calendar view; the new page (newTournaments, on in the a11y-on build) opens on its List, which loads no map code either.
  await openDrawn(page, '/tournaments', [testInfo.project.name === 'a11y-on' ? page.getByRole('main').getByText('Fixture Fall Open').first() : page.getByRole('heading', { name: 'Upcoming tournaments' })])
  expect(scripts.filter((s) => /TournamentMap/.test(s)), 'map code on the Calendar view').toEqual([])
  await page.getByRole('button', { name: 'Map', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Tournament map' })).toBeVisible()
  expect(page.url()).toMatch(/\/tournaments\?view=map$/)
  expect(scripts.filter((s) => /TournamentMap/.test(s)).length, 'map code once the Map view opens').toBeGreaterThan(0)
  expect(external).toEqual([])
})

test('the map names each town\'s pin with its count, every pin a 44 pixel target, and lists the same events by town', async ({ page }) => {
  await openDrawn(page, '/tournaments?view=map', [map(page).locator('[data-pin]')])
  const pins = map(page).locator('[data-pin]')
  await expect(pins).toHaveCount(3)
  expect(await pins.evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')))).toEqual(PINS)
  for (const box of await pins.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect))) {
    expect(box.width).toBeGreaterThanOrEqual(44)
    expect(box.height).toBeGreaterThanOrEqual(44)
  }
  for (const name of ['Zoom in', 'Zoom out', 'Fit to tournaments']) {
    const box = (await page.getByRole('button', { name, exact: true }).boundingBox())!
    expect(Math.min(box.width, box.height), name).toBeGreaterThanOrEqual(44)
  }
  // Every pin is inside the map's frame as it opens: the view frames Louisiana and its events.
  const frame = (await map(page).boundingBox())!
  for (const box of await pins.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect))) {
    expect(box.x).toBeGreaterThanOrEqual(frame.x)
    expect(box.x + box.width).toBeLessThanOrEqual(frame.x + frame.width)
    expect(box.y).toBeGreaterThanOrEqual(frame.y)
    expect(box.y + box.height).toBeLessThanOrEqual(frame.y + frame.height)
  }
  const byTown = page.getByRole('region', { name: 'By town' })
  await expect(byTown.getByRole('heading', { level: 3 })).toHaveText([/^Baton Rouge, LA/, /^Lafayette, LA/, /^Monroe, LA/])
  for (const name of ['Fixture Fall Open', 'Fixture Winter Swiss', 'Fixture Saturday Quads']) await expect(byTown).toContainText(name)
  await expect(page.getByText('Not shown on the map')).toHaveCount(0)
})

test('a pin\'s popover opens from the keyboard, picks an event for the details, and Escape closes it with the focus back on the pin', async ({ page }, testInfo) => {
  await openDrawn(page, '/tournaments?view=map', [map(page).locator('[data-pin]')])
  const monroe = pin(page, 'Monroe, LA, 1 tournament')
  await monroe.focus()
  // Reached by the keyboard, the pin shows a ring.
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  await expect(monroe).toBeFocused()
  const ring = await monroe.evaluate((el) => { const s = getComputedStyle(el); return { style: s.outlineStyle, width: parseFloat(s.outlineWidth) } })
  expect(ring.style).not.toBe('none')
  expect(ring.width).toBeGreaterThanOrEqual(2)
  const before = Number(await map(page).getAttribute('data-view-k'))
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Tournaments in Monroe, LA' })
  // Enter zooms in on the town, as a click does, before its list opens.
  expect(Number(await map(page).getAttribute('data-view-k'))).toBeGreaterThan(before)
  await expect(dialog).toBeVisible()
  await expect(monroe).toHaveAttribute('aria-expanded', 'true')
  const first = dialog.getByRole('button', { name: /Fixture Saturday Quads/ })
  await expect(first).toBeFocused()
  // The event's date says its weekday.
  await expect(first).toContainText(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), [A-Z][a-z]{2} \d{1,2}/)
  await page.keyboard.press('Enter')
  // The details: the page's "Selected tournament" panel, or, on the new page (newTournaments, on in the a11y-on build), its preview.
  const details = testInfo.project.name === 'a11y-on'
    ? page.getByRole('complementary', { name: /Fixture Saturday Quads, preview/ })
    : page.getByRole('heading', { name: 'Selected tournament' }).locator('..').locator('..')
  await expect(details).toContainText('Fixture Saturday Quads')
  await first.focus()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(monroe).toBeFocused()
  await expect(monroe).toHaveAttribute('aria-expanded', 'false')
})

test('axe finds nothing in the map and its list, with a popover open, in the light look', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await openDrawn(page, '/tournaments?view=map', [map(page).locator('[data-pin]')])
  expect(await findings(page)).toEqual([])
  await pin(page, 'Baton Rouge, LA, 1 tournament').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  expect(await findings(page)).toEqual([])
})

test('axe finds nothing in the map and its list, with a popover open, in dark mode', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'a11y-on', 'only the a11y-on build has dark mode')
  await page.emulateMedia({ colorScheme: 'dark' })
  await openDrawn(page, '/tournaments?view=map', [map(page).locator('[data-pin]')])
  expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(true)
  expect(await findings(page)).toEqual([])
  await pin(page, 'Lafayette, LA, 1 tournament').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  expect(await findings(page)).toEqual([])
})

test('the wheel zooms the map only with Ctrl held, and otherwise scrolls the page', async ({ page }) => {
  await openDrawn(page, '/tournaments?view=map', [map(page).locator('[data-pin]')])
  const frame = map(page)
  const zoom = () => frame.getAttribute('data-view-k')
  const before = await zoom()
  const centre = async () => {
    const box = (await frame.boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  }
  await centre()
  const top = await page.evaluate(() => window.scrollY)
  await page.mouse.wheel(0, 200)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(top)
  expect(await zoom()).toBe(before)
  await centre()
  await page.keyboard.down('Control')
  await page.mouse.wheel(0, -300)
  await page.keyboard.up('Control')
  await expect.poll(zoom).not.toBe(before)
})
