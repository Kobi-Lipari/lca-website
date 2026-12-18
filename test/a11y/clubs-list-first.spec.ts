// test/a11y/clubs-list-first.spec.ts
//
// The Clubs directory with the clubsListFirst switch on, read on the clubs build (the a11y-clubs project). The site ships the
// switch off, so the clubs build names it only when someone turns it on in test/a11y/global-setup.ts; until then every test
// here skips. With it on, at 390 by 844 (and 320 by 568 for the sideways checks):
// - the page opens on the list: the field and Near me in one row, List, Map and one menu in the next, and the first club's card
//   in the first screen's lower half; no sheet, no "Show the list", no Order row on the page;
// - the hint "Press Near me, or type a place" shows only while Nearest is chosen (in the menu) and no place is set;
// - Map shows the map under the same controls, at least 320 pixels tall, and List shows the list again;
// - the menu holds the order and the filters, is named, and gives the focus back to its button;
// - every control is at least 44 pixels tall and wide, nothing scrolls sideways at 320 or 390, and axe finds nothing, in the
//   light and the dark look, on the list, on the map and with the menu open;
// - at 640 pixels the page is the old phone layout with its sheet.
// Every club here is made up.
import AxeBuilder from '@axe-core/playwright'
import type { Page, TestInfo } from '@playwright/test'
import { expect, openDrawn, test } from './support'
import { A11Y_CLUBS_VARIANT } from './global-setup'
import { LIST_FIRST } from './listFirst'

const MAP_KEY = 'Solid pin: meeting times listed · Hollow pin: not listed yet · Circle: clubs close together'
const HINT = 'Press Near me, or type a place'
const STAND_IN_FLAG = 'lcaMapStandIn'
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

test.use({ reducedMotion: 'reduce' })

function only(testInfo: TestInfo) {
  test.skip(testInfo.project.name !== A11Y_CLUBS_VARIANT.name, 'the directory is drawn on the clubs build alone')
  test.skip(!LIST_FIRST, 'the clubs build has clubsListFirst off, as the site ships it')
}

const row = (id: string, name: string, city: string, point: [number, number], region = 'North Louisiana') => ({
  id, name, city, meeting_schedule: 'Mondays at 6:00 PM.', color: '#1f4e79', image_url: null, region, latitude: null, longitude: null,
  slug: id, statement: 'Mondays at 6:00 PM.', description: null, point: { latitude: point[0], longitude: point[1] }, weekend_play: false, scholastic_friendly: false,
})
const CLUBS = [
  row('example-rooks-club', 'Example Rooks Club', 'Example Village', [32.5, -92.1]),
  row('example-bishops-club', 'Example Bishops Club', 'Example Port', [30.45, -91.18], 'Baton Rouge / East Central'),
  row('example-kings-club', 'Example Kings Club', 'Example Hamlet', [30.22, -92.02], 'Lafayette / South Central'),
  row('example-queens-club', 'Example Queens Club', 'Example Bayou', [29.95, -90.07], 'New Orleans Metro'),
]

async function open(page: Page, path = '/clubs') {
  await page.route('**/api/clubs', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ clubs: CLUBS }) }))
  await page.addInitScript((flag) => { (window as unknown as Record<string, unknown>)[flag] = true }, STAND_IN_FLAG)
  // On the map view the cards are not drawn; the map's own pin is what shows the clubs came.
  const clubs = path.endsWith('#map') ? page.getByRole('button', { name: 'Example Bishops Club, Example Port' }) : page.getByRole('link', { name: /^Example Bishops Club/ })
  await openDrawn(page, path, [page.getByRole('heading', { level: 1, name: 'Clubs', exact: true }), clubs])
}

const map = (page: Page) => page.getByRole('group', { name: 'Map of the clubs' })
const cards = (page: Page) => page.getByRole('list', { name: 'Clubs, A to Z' }).getByRole('listitem')
const directory = (page: Page) => page.locator('[data-slot="club-directory"]')
const menuButton = (page: Page) => page.getByRole('button', { name: /^(A to Z|Nearest) · Filters/ })

test('opens on the list with two rows of controls and no sheet', async ({ page }, testInfo) => {
  only(testInfo)
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page)
  await expect(directory(page)).toHaveAttribute('data-layout', 'list-first')
  await expect(directory(page)).toHaveAttribute('data-view', 'list')
  const field = page.getByRole('textbox', { name: 'City, ZIP or club name' })
  const near = page.getByRole('button', { name: 'Near me' })
  const list = page.getByRole('button', { name: 'List', exact: true })
  const mapChip = page.getByRole('button', { name: 'Map', exact: true })
  await expect(list).toHaveAttribute('aria-pressed', 'true')
  await expect(mapChip).toHaveAttribute('aria-pressed', 'false')
  const [f, n, l, m, menu] = await Promise.all([field, near, list, mapChip, menuButton(page)].map((el) => el.boundingBox()))
  // Row one: the field and Near me side by side. Row two: List, Map and the menu, the menu at the right.
  expect(Math.abs(f!.y - n!.y)).toBeLessThanOrEqual(2)
  expect(Math.abs(l!.y - m!.y)).toBeLessThanOrEqual(2)
  expect(Math.abs(l!.y - menu!.y)).toBeLessThanOrEqual(2)
  expect(l!.y).toBeGreaterThan(f!.y + f!.height)
  expect(menu!.x).toBeGreaterThan(m!.x + m!.width)
  expect(menu!.x + menu!.width).toBeGreaterThan(390 - 24)
  for (const box of [f, n, l, m, menu]) {
    expect(box!.height).toBeGreaterThanOrEqual(44)
    expect(box!.width).toBeGreaterThanOrEqual(44)
  }
  // Nothing of the old phone page: no sheet, no Show the list, no Order row, no hint.
  await expect(page.getByRole('region', { name: 'List of clubs' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Show the list' })).toHaveCount(0)
  await expect(page.getByRole('group', { name: 'Order' })).toHaveCount(0)
  await expect(page.getByText(HINT, { exact: true })).toHaveCount(0)
  await expect(map(page)).toHaveCount(0)
  expect(await cards(page).count()).toBe(4)
  // The first club starts in the lower half of the first screen at the latest, so cards show with the controls.
  const first = await cards(page).first().boundingBox()
  expect(first!.y).toBeLessThan(620)
})

test('the hint shows only while Nearest is chosen and no place is set', async ({ page }, testInfo) => {
  only(testInfo)
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page)
  await menuButton(page).click()
  const menu = page.getByRole('dialog', { name: 'Order and filters' })
  await expect(menu.getByRole('button', { name: 'A to Z' })).toHaveAttribute('aria-pressed', 'true')
  await menu.getByRole('button', { name: 'Nearest' }).click()
  await expect(menu).toHaveCount(0)
  await expect(menuButton(page)).toBeFocused()
  await expect(menuButton(page)).toHaveText('Nearest · Filters')
  await expect(page.getByText(HINT, { exact: true })).toBeVisible()
  // A place known: the list is nearest first and the hint is gone.
  await page.getByRole('textbox', { name: 'City, ZIP or club name' }).fill('70808')
  await page.getByRole('textbox', { name: 'City, ZIP or club name' }).press('Enter')
  await expect(page.getByText('Near you: Baton Rouge 70808', { exact: true })).toBeVisible()
  await expect(page.getByText(HINT, { exact: true })).toHaveCount(0)
  await expect(menuButton(page)).toHaveText('Nearest · Filters')
  await expect(page.getByRole('list', { name: 'Clubs, nearest first' })).toBeVisible()
  // Back to A to Z by the menu, then no hint either.
  await menuButton(page).click()
  await page.getByRole('dialog', { name: 'Order and filters' }).getByRole('button', { name: 'A to Z' }).click()
  await expect(page.getByRole('list', { name: 'Clubs, A to Z' })).toBeVisible()
  await expect(page.getByText(HINT, { exact: true })).toHaveCount(0)
})

test('Map shows the map under the same controls at full height, and List the list again', async ({ page }, testInfo) => {
  only(testInfo)
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page)
  await page.getByRole('button', { name: 'Map', exact: true }).click()
  await expect(directory(page)).toHaveAttribute('data-view', 'map')
  await expect(map(page)).toBeVisible()
  await expect(page.getByText(MAP_KEY, { exact: true })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Clubs, A to Z' })).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: 'City, ZIP or club name' })).toBeVisible()
  await expect(menuButton(page)).toBeVisible()
  const drawn = await map(page).boundingBox()
  expect(drawn!.width).toBeGreaterThan(300)
  expect(drawn!.height).toBeGreaterThanOrEqual(320)
  // It fits between the controls and the phone's tab bar once the controls are at the top.
  const dock = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bottom-chrome-h')) || 0)
  expect(drawn!.y + drawn!.height).toBeLessThanOrEqual(844 - dock + 1)
  await page.getByRole('button', { name: 'List', exact: true }).click()
  await expect(map(page)).toHaveCount(0)
  await expect(page.getByRole('list', { name: 'Clubs, A to Z' })).toBeVisible()
})

test('a pin\'s press on the map goes back to the list at its club\'s card, which has the focus', async ({ page }, testInfo) => {
  only(testInfo)
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page)
  await page.getByRole('button', { name: 'Map', exact: true }).click()
  await map(page).getByRole('button', { name: 'Example Kings Club, Example Hamlet' }).click()
  await expect(directory(page)).toHaveAttribute('data-view', 'list')
  const card = cards(page).filter({ hasText: 'Example Kings Club' }).getByRole('link')
  await expect(card).toHaveAttribute('data-selected', 'true')
  await expect(card).toBeFocused()
})

test('the menu holds the order and the filters, is named, and gives the focus back', async ({ page }, testInfo) => {
  only(testInfo)
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page)
  for (const shut of ['Escape', 'Done'] as const) {
    await menuButton(page).click()
    const menu = page.getByRole('dialog', { name: 'Order and filters' })
    await expect(menu).toBeVisible()
    await expect(menu.getByRole('button', { name: 'A to Z' })).toBeVisible()
    await expect(menu.getByRole('button', { name: 'Nearest' })).toBeVisible()
    await expect(menu.getByText('Region', { exact: true })).toBeVisible()
    for (const control of await menu.getByRole('button').all()) {
      const box = await control.boundingBox()
      expect(box!.height, await control.innerText()).toBeGreaterThanOrEqual(44)
    }
    if (shut === 'Escape') await page.keyboard.press('Escape')
    else await menu.getByRole('button', { name: 'Done' }).click()
    await expect(menu).toHaveCount(0)
    await expect(menuButton(page)).toBeFocused()
  }
  // A filter is counted on the button, and narrows the list.
  await menuButton(page).click()
  await page.getByRole('dialog', { name: 'Order and filters' }).getByRole('button', { name: /^Lafayette/ }).click()
  await page.getByRole('dialog', { name: 'Order and filters' }).getByRole('button', { name: 'Done' }).click()
  await expect(menuButton(page)).toHaveText('A to Z · Filters · 1 on')
  await expect(cards(page)).toHaveCount(1)
})

for (const size of [{ width: 320, height: 568 }, { width: 390, height: 844 }] as const) {
  test(`at ${size.width} by ${size.height} nothing scrolls sideways on the list, the map, the open menu or with a place known`, async ({ page, external }, testInfo) => {
    only(testInfo)
    await page.setViewportSize(size)
    await open(page, '/clubs?near=70808')
    await expect(page.getByText('Near you: Baton Rouge 70808', { exact: true })).toBeVisible()
    const wholly = async (state: string) => {
      const m = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, room: document.documentElement.clientWidth }))
      expect(m.scroll, `${state}: scroll width ${m.scroll} in a window ${m.room} wide`).toBeLessThanOrEqual(m.room)
      const wide = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-slot="club-directory"] *')].filter((el) => el.getBoundingClientRect().right > document.documentElement.clientWidth + 0.5 && getComputedStyle(el).position !== 'fixed' && !el.closest('[role="dialog"]')).map((el) => el.tagName + '.' + el.className).slice(0, 5))
      expect(wide, `${state}: wider than the window`).toEqual([])
    }
    await wholly('the list')
    await menuButton(page).click()
    await wholly('the menu open')
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Map', exact: true }).click()
    await expect(map(page)).toBeVisible()
    await wholly('the map')
    expect(external).toEqual([])
  })
}

for (const scheme of ['light', 'dark'] as const) {
  test(`axe finds nothing at 390 in the ${scheme} look, on the list, the map and the open menu`, async ({ page }, testInfo) => {
    only(testInfo)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.emulateMedia({ colorScheme: scheme })
    await open(page)
    expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(scheme === 'dark')
    const read = async (state: string) => {
      const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
      expect(results.violations.flatMap((v) => v.nodes.map((n) => `${state}: ${v.id} (${v.impact}) at ${n.target.join(' ')}`))).toEqual([])
    }
    await read('the list')
    await menuButton(page).click()
    await expect(page.getByRole('dialog', { name: 'Order and filters' })).toBeVisible()
    await read('the menu')
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Map', exact: true }).click()
    await expect(map(page)).toBeVisible()
    await read('the map')
  })
}

test('Not here? stays under the list', async ({ page }, testInfo) => {
  only(testInfo)
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page)
  const tiles = page.getByRole('region', { name: 'Not here?' })
  await expect(tiles).toBeVisible()
  expect(await tiles.getByRole('link').count()).toBe(2)
})

test('the footer\'s Club map link opens the map view', async ({ page }, testInfo) => {
  only(testInfo)
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page, '/clubs#map')
  await expect(directory(page)).toHaveAttribute('data-view', 'map')
  await expect(map(page)).toBeVisible()
})

test('from 640 pixels up the page is the phone layout with its sheet, as before', async ({ page }, testInfo) => {
  only(testInfo)
  await page.setViewportSize({ width: 700, height: 900 })
  await open(page)
  await expect(directory(page).locator('[data-layout="phone"]')).toHaveCount(1)
  await expect(page.getByRole('region', { name: 'List of clubs' })).toBeVisible()
})
