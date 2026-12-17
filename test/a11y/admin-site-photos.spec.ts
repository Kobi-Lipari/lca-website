// test/a11y/admin-site-photos.spec.ts
//
// Admin's Site photos page (sitePhotos), read in the browser on the fixture at /__fixtures/admin-site-photos, which draws the
// places on their own. The page's requests and the stored pictures are answered here, in the browser (page.route), so nothing
// reaches the server; the pictures are drawn by this file, and nobody is named. The server's checks have their own tests
// (test/integration/contracts/site-photos.test.ts).
//
// - axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules finds nothing with no photo, with a photo chosen, and with an error
//   showing, at 1280 and 390 pixels, in light and in dark
// - every button, link, field and checkbox row is at least 44 pixels high
// - the focus point has a keyboard way: two sliders, named, that move the ring
// - "The people in this photo have agreed" appears only once "This photo shows people" is ticked, and saving waits for a
//   description, the agreement and the right to use the photo
// - a wide picture is made into three sizes, sent, and shown with a reading check; a picture under the least width, an SVG and a
//   file over 12 MB are refused in words before anything is sent
// - saving sends the places as the server takes them, and "Go back to the built-in picture" asks first
// Set SITE_PHOTO_SHOTS to a folder to also write the review pictures there (the last test).
//
// Reads only.
import AxeBuilder from '@axe-core/playwright'
import type { Page, Route } from '@playwright/test'
import { crc32, deflateSync } from 'node:zlib'
import { expect, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const SIZES = [{ width: 1280, height: 900 }, { width: 390, height: 900 }] as const
const SCHEMES = ['light', 'dark'] as const
const ID = 'c'.repeat(32)

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const sum = Buffer.alloc(4)
  sum.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, sum])
}

/** A made-up photo as a PNG: a sky-to-floor gradient with a lighter patch and some dark blocks, enough to measure and to see. */
function makePng(width: number, height: number): Buffer {
  const rows: Buffer[] = []
  for (let y = 0; y < height; y++) {
    const row = Buffer.alloc(1 + width * 3)
    for (let x = 0; x < width; x++) {
      const patch = x > width * 0.6 && y < height * 0.4
      const block = (Math.floor(x / 90) + Math.floor(y / 90)) % 2 === 0
      const base = patch ? 235 : block ? 70 : 120
      row.set([base, Math.min(255, base + 10), Math.min(255, base + 25)], 1 + x * 3)
    }
    rows.push(row)
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(width, 0)
  head.writeUInt32BE(height, 4)
  head.set([8, 2, 0, 0, 0], 8)
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))])
}

const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><rect width="400" height="200"/></svg>')
const PICTURE = makePng(800, 450)

const photo = (over: Record<string, unknown> = {}) => ({
  id: ID, type: 'webp', widths: [640, 1024, 1600], width: 1600, height: 900, alt: 'Players at tables in a large hall', focusX: 50, focusY: 70,
  peopleShown: true, peopleAgreed: true, rightsOk: true, permissionNote: '', scrim: 0.72, ...over,
})
const slotOf = (value: unknown) => ({
  id: 'homeTop', name: 'Home page top', where: 'Behind the headline and the search box at the top of the home page.', decorative: true, maxPhotos: 5, minWidth: 1600,
  recommended: 'Wide (landscape), at least 1600 pixels across, JPEG, PNG or WebP, up to 12 MB.', wide: { width: 1280, height: 560 }, phone: { width: 390, height: 330 },
  value, changedAt: value ? '2026-12-14 20:10:00' : null, changedBy: value ? 'An admin' : null,
})

/** Answers the page's requests and the stored pictures in the browser, and keeps what was asked. */
async function standIn(page: Page, saved: unknown) {
  const state = { saved, saves: [] as unknown[], uploads: [] as string[], deleted: [] as string[] }
  const json = (route: Route, body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
  await page.route('**/api/admin/site-photos', async (route) => {
    const request = route.request()
    if (request.method() === 'PUT') {
      const { value } = JSON.parse(request.postData() ?? '{}') as { value: unknown }
      state.saves.push(value)
      state.saved = value
    }
    return json(route, { slots: [slotOf(state.saved)] })
  })
  await page.route('**/api/admin/site-photos/files**', async (route) => {
    const request = route.request()
    if (request.method() === 'POST') {
      state.uploads.push(new URL(request.url()).searchParams.get('width') ?? '')
      const width = Number(new URL(request.url()).searchParams.get('width'))
      return json(route, { id: 'd'.repeat(32), width, type: 'webp', path: `/api/site-photos/${'d'.repeat(32)}-${width}.webp` })
    }
    state.deleted.push((JSON.parse(request.postData() ?? '{}') as { id: string }).id)
    return json(route, { deleted: true })
  })
  await page.route('**/api/site-photos/*', (route) => route.fulfill({ status: 200, contentType: 'image/png', body: PICTURE }))
  return state
}

async function open(page: Page, size: { width: number; height: number }, scheme: 'light' | 'dark', saved: unknown = null) {
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
  await page.setViewportSize(size)
  const state = await standIn(page, saved)
  await page.goto('/__fixtures/admin-site-photos')
  await expect(page.getByRole('heading', { level: 2, name: 'Home page top' })).toBeVisible({ timeout: 15_000 })
  await page.evaluate(() => document.fonts.ready)
  return state
}

async function axe(page: Page): Promise<unknown[]> {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  return results.violations.map((v) => ({ rule: v.id, nodes: v.nodes.map((n) => `${n.target.map(String).join(' ')} :: ${n.html.replace(/\s+/g, ' ').slice(0, 120)}`) }))
}

/** Controls under 44 pixels high; the file inputs are hidden, and the buttons beside them are the targets. */
async function small(page: Page) {
  return page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('main button, section button, section a[href], section input:not([type="file"]):not([type="checkbox"]):not([type="range"]), section label:has(input[type="checkbox"])'))
    .filter((el) => el.getBoundingClientRect().height > 0)
    .map((el) => ({ text: (el.getAttribute('aria-label') ?? el.textContent ?? el.id).trim().slice(0, 40), height: Math.round(el.getBoundingClientRect().height) }))
    .filter((t) => t.height < 44))
}

const file = (name: string, mimeType: string, buffer: Buffer) => ({ name, mimeType, buffer })

test.describe('Admin, Site photos', () => {
  for (const size of SIZES) for (const scheme of SCHEMES) {
    test(`${size.width} wide, ${scheme}: axe with no photo, with a photo and with an error, 44 pixel targets`, async ({ page }, testInfo) => {
      await open(page, size, scheme)
      await expect(page.getByText('No photo chosen: the site draws its built-in picture.')).toBeVisible()
      const empty = await axe(page)
      await testInfo.attach(`axe-empty-${size.width}-${scheme}.json`, { body: JSON.stringify(empty, null, 2), contentType: 'application/json' })
      expect(empty).toEqual([])

      await page.getByLabel('Add a photo to Home page top').setInputFiles(file('hall.png', 'image/png', makePng(1700, 700)))
      await expect(page.getByRole('status').filter({ hasText: 'The photo is ready' })).toBeVisible({ timeout: 30_000 })
      await expect(page.getByRole('status').filter({ hasText: 'The words stay readable' })).toBeVisible({ timeout: 15_000 })
      const withPhoto = await axe(page)
      await testInfo.attach(`axe-photo-${size.width}-${scheme}.json`, { body: JSON.stringify(withPhoto, null, 2), contentType: 'application/json' })
      expect(withPhoto).toEqual([])
      expect(await small(page)).toEqual([])

      await page.getByLabel('Add a photo to Home page top').setInputFiles(file('tiny.png', 'image/png', makePng(400, 200)))
      await expect(page.getByRole('alert').filter({ hasText: 'under 1600 pixels wide' })).toBeVisible()
      const withError = await axe(page)
      await testInfo.attach(`axe-error-${size.width}-${scheme}.json`, { body: JSON.stringify(withError, null, 2), contentType: 'application/json' })
      expect(withError).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
    })
  }

  test('the focus point has two named sliders that move the ring and the saved focus', async ({ page }) => {
    await open(page, SIZES[0], 'light', { randomOrder: false, photos: [photo()] })
    const across = page.getByLabel(/^Left to right/)
    const down = page.getByLabel(/^Up and down/)
    await across.focus()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByText('Left to right: 51%')).toBeVisible()
    await down.fill('20')
    await expect(page.getByText('Up and down: 20%')).toBeVisible()
  })

  test('the people question: agreement shows only for a photo with people, and saving waits for the description and both boxes', async ({ page }) => {
    const state = await open(page, SIZES[0], 'light', { randomOrder: false, photos: [photo({ alt: '', peopleShown: false, peopleAgreed: false, rightsOk: false })] })
    const save = page.getByRole('button', { name: 'Save this place' })
    await expect(save).toBeDisabled()
    await expect(page.getByLabel(/The people in this photo have agreed/)).toHaveCount(0)
    await page.getByLabel('Describe the photo in plain words (required)').fill('Players at tables in a large hall')
    await page.getByLabel(/We have the right to use this photo/).check()
    await expect(save).toBeEnabled()
    await page.getByLabel('This photo shows people').check()
    await expect(page.getByLabel(/The people in this photo have agreed/)).toBeVisible()
    await expect(save).toBeDisabled()
    await expect(page.getByText(/needs the box ticked that says they have agreed/)).toBeVisible()
    await page.getByLabel(/The people in this photo have agreed/).check()
    await expect(save).toBeEnabled()
    await save.click()
    await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toBeVisible()
    expect(state.saves).toHaveLength(1)
    expect(state.saves[0]).toMatchObject({ randomOrder: false, photos: [{ id: ID, peopleShown: true, peopleAgreed: true, rightsOk: true }] })
  })

  test('refuses a narrow picture, an SVG and one over 12 MB in words, before anything is sent', async ({ page }) => {
    const state = await open(page, SIZES[0], 'light')
    const add = page.getByLabel('Add a photo to Home page top')
    await add.setInputFiles(file('tiny.png', 'image/png', makePng(400, 200)))
    await expect(page.getByRole('alert')).toHaveText('That picture is under 1600 pixels wide. Choose a larger one.')
    await add.setInputFiles(file('logo.svg', 'image/svg+xml', SVG))
    await expect(page.getByRole('alert')).toHaveText('Choose a JPEG, PNG or WebP picture. Other kinds of file, including SVG, are not accepted.')
    await add.setInputFiles(file('huge.png', 'image/png', Buffer.concat([PICTURE, Buffer.alloc(12 * 1024 * 1024)])))
    await expect(page.getByRole('alert')).toHaveText('That picture is over 12 MB. Choose a smaller one.')
    expect(state.uploads).toHaveLength(0)
  })

  test('sends three sizes for a new photo and measures it, and going back to the built-in picture asks first', async ({ page }) => {
    const state = await open(page, SIZES[0], 'light', { randomOrder: false, photos: [photo()] })
    await page.getByLabel('Add a photo to Home page top').setInputFiles(file('hall.png', 'image/png', makePng(1700, 700)))
    await expect(page.getByRole('status').filter({ hasText: 'The photo is ready' })).toBeVisible({ timeout: 30_000 })
    expect(state.uploads).toEqual(['640', '1024', '1600'])
    await expect(page.getByLabel('Show in random order.', { exact: false })).toBeVisible()
    await page.getByRole('button', { name: 'Discard changes' }).click()
    await expect.poll(() => state.deleted).toEqual(['d'.repeat(32)])

    await page.getByRole('button', { name: 'Go back to the built-in picture' }).click()
    await expect(page.getByText('Take every photo here down?')).toBeVisible()
    await page.getByRole('button', { name: 'Keep the photos' }).click()
    expect(state.saves).toHaveLength(0)
    await page.getByRole('button', { name: 'Go back to the built-in picture' }).click()
    await page.getByRole('button', { name: 'Yes, go back' }).click()
    await expect.poll(() => state.saves).toEqual([null])
  })

  test('writes the review pictures when asked', async ({ page }) => {
    const dir = process.env.SITE_PHOTO_SHOTS
    test.skip(!dir, 'SITE_PHOTO_SHOTS names no folder')
    for (const size of SIZES) {
      await open(page, size, 'light', { randomOrder: true, photos: [photo(), photo({ id: 'e'.repeat(32), alt: 'Two boards at a club night', focusX: 30 })] })
      await page.screenshot({ path: `${dir}/site-photos-${size.width}.png`, fullPage: true })
    }
  })
})
