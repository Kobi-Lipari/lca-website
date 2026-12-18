// test/a11y/clubs-sticky-map.spec.ts
//
// The Clubs directory with the clubsStickyMap switch on, read on the clubs build (the a11y-clubs project). The site ships the
// switch off, so the clubs build names it only when someone turns it on in test/a11y/global-setup.ts; until then every test
// here skips. With it on, at 1280 by 800:
// - the page is held to the width Tournaments has, 1152 pixels, centered;
// - the list column is 380 to 420 pixels wide;
// - the map column is sticky under the header, with its top one rem under it, and the map is at least 420 pixels tall, even in
//   a window 500 pixels high, with the legend line under it;
// - a pin's press selects its club and moves the focus to that club's card.
// Every club here is made up.
import type { Page, TestInfo } from '@playwright/test'
import { expect, openDrawn, test } from './support'
import { A11Y_CLUBS_VARIANT } from './global-setup'

const STICKY_MAP = A11Y_CLUBS_VARIANT.flags.split(',').includes('clubsStickyMap')
const MAP_KEY = 'Solid pin: meeting times listed · Hollow pin: not listed yet · Circle: clubs close together'
const STAND_IN_FLAG = 'lcaMapStandIn'

test.use({ reducedMotion: 'reduce' })

function only(testInfo: TestInfo) {
  test.skip(testInfo.project.name !== A11Y_CLUBS_VARIANT.name, 'the directory is drawn on the clubs build alone')
  test.skip(!STICKY_MAP, 'the clubs build has clubsStickyMap off, as the site ships it')
}

const row = (id: string, name: string, city: string, point: [number, number]) => ({
  id, name, city, meeting_schedule: 'Mondays at 6:00 PM.', color: '#1f4e79', image_url: null, region: 'North Louisiana', latitude: null, longitude: null,
  slug: id, statement: 'Mondays at 6:00 PM.', description: null, point: { latitude: point[0], longitude: point[1] }, weekend_play: false, scholastic_friendly: false,
})
const CLUBS = [
  row('example-rooks-club', 'Example Rooks Club', 'Example Village', [32.5, -92.1]),
  row('example-bishops-club', 'Example Bishops Club', 'Example Port', [30.45, -91.18]),
  row('example-kings-club', 'Example Kings Club', 'Example Hamlet', [30.22, -92.02]),
]

async function open(page: Page) {
  await page.route('**/api/clubs', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ clubs: CLUBS }) }))
  await page.addInitScript((flag) => { (window as unknown as Record<string, unknown>)[flag] = true }, STAND_IN_FLAG)
  await openDrawn(page, '/clubs', [page.getByRole('heading', { level: 1, name: 'Clubs', exact: true }), page.getByRole('link', { name: /^Example Bishops Club/ })])
}

const map = (page: Page) => page.getByRole('group', { name: 'Map of the clubs' })
const cards = (page: Page) => page.getByRole('list', { name: 'Clubs, A to Z' }).getByRole('listitem')

test('the page is as wide as Tournaments, centered, with a list column of 380 to 420 pixels', async ({ page }, testInfo) => {
  only(testInfo)
  await page.setViewportSize({ width: 1280, height: 800 })
  await open(page)
  const body = await page.locator('[data-slot="club-directory"] > div:last-of-type').boundingBox()
  expect(Math.round(body!.width)).toBe(1152)
  expect(Math.round(body!.x)).toBe(64)
  const list = await page.getByRole('list', { name: 'Clubs, A to Z' }).boundingBox()
  expect(Math.round(list!.width)).toBeGreaterThanOrEqual(380)
  expect(Math.round(list!.width)).toBeLessThanOrEqual(420)
})

test('the map column sticks under the header, the map is 420 pixels tall at least, and the legend stays under it', async ({ page }, testInfo) => {
  only(testInfo)
  await page.setViewportSize({ width: 1280, height: 800 })
  await open(page)
  const column = map(page).locator('xpath=../..')
  expect(await column.evaluate((el) => getComputedStyle(el).position)).toBe('sticky')
  const header = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-h')) || 0)
  expect(Math.round(parseFloat(await column.evaluate((el) => getComputedStyle(el).top)))).toBe(Math.round(header + 16))
  const tall = await map(page).boundingBox()
  expect(tall!.height).toBeGreaterThanOrEqual(420)
  expect(tall!.height).toBeLessThanOrEqual(800)
  const legend = await page.getByText(MAP_KEY, { exact: true }).boundingBox()
  expect(legend!.y).toBeGreaterThanOrEqual(tall!.y + tall!.height)
  await page.setViewportSize({ width: 1280, height: 500 })
  expect((await map(page).boundingBox())!.height).toBeGreaterThanOrEqual(420)
})

test('a pin\'s press selects its club and moves the focus to that club\'s card', async ({ page }, testInfo) => {
  only(testInfo)
  await page.setViewportSize({ width: 1280, height: 800 })
  await open(page)
  await map(page).getByRole('button', { name: 'Example Rooks Club, Example Village' }).click()
  const card = cards(page).nth(2).getByRole('link')
  await expect(card).toHaveAttribute('data-selected', 'true')
  await expect(card).toBeFocused()
})
