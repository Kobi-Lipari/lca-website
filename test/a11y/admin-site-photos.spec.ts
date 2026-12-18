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
// - nothing is sent until Save, and then only the three softened sizes: never the file that was chosen (no body is the chosen PNG,
//   and none is bigger than 1600 pixels wide)
// - Privacy softening: None for a photo with no people; Light the moment "shows people" is ticked (None can no longer be chosen), and back
//   to None when it is unticked unless a level was chosen by hand; the stored sizes of Light and Medium really are softer than None's,
//   by the canvas filter and by the draw-small-and-back fallback of a browser with no canvas filter; the preview shows the held sizes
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

/** A picture of fine black and white squares: its sharpness is what a blur takes away, so the files made from it can be told apart. */
function makeChecker(width: number, height: number, cell: number): Buffer {
  const rows: Buffer[] = []
  for (let y = 0; y < height; y++) {
    const row = Buffer.alloc(1 + width * 3)
    for (let x = 0; x < width; x++) {
      const v = (Math.floor(x / cell) + Math.floor(y / cell)) % 2 === 0 ? 235 : 30
      row.set([v, v, v], 1 + x * 3)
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
  peopleShown: true, peopleAgreed: true, rightsOk: true, softening: 'light', permissionNote: '', scrim: 0.72, ...over,
})
const slotOf = (value: unknown) => ({
  id: 'homeTop', name: 'Home page top', where: 'Behind the headline and the search box at the top of the home page.', decorative: true, maxPhotos: 5, minWidth: 1600,
  recommended: 'Wide (landscape), at least 1600 pixels across, JPEG, PNG or WebP, up to 12 MB.', wide: { width: 1280, height: 560 }, phone: { width: 390, height: 330 },
  value, changedAt: value ? '2026-12-14 20:10:00' : null, changedBy: value ? 'An admin' : null,
})

/** Answers the page's requests and the stored pictures in the browser, and keeps what was asked. */
async function standIn(page: Page, saved: unknown) {
  const state = { saved, saves: [] as unknown[], uploads: [] as string[], deleted: [] as string[], bodies: [] as Array<{ width: number; type: string; bytes: Buffer }>, filters: [] as string[] }
  let made = 0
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
      state.bodies.push({ width, type: request.headers()['content-type'] ?? '', bytes: request.postDataBuffer() ?? Buffer.alloc(0) })
      const given = new URL(request.url()).searchParams.get('id')
      if (!given) made += 1
      const id = given ?? `${'d'.repeat(31)}${made.toString(16)}`
      return json(route, { id, width, type: request.headers()['content-type'] === 'image/jpeg' ? 'jpg' : 'webp', path: `/api/site-photos/${id}-${width}.webp` })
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

/** Fills what Save waits for on the chosen photo: a description and the right to use it (and the people's agreement when asked). */
async function describeAndAgree(page: Page, people: boolean) {
  await page.getByLabel('Describe the photo in plain words (required)').fill('Rows of fine squares, a test picture')
  await page.getByLabel(/We have the right to use this photo/).check()
  if (people) {
    await page.getByLabel('This photo shows people').check()
    await page.getByLabel(/The people in this photo have agreed/).check()
  }
}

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

  test('a new photo is held until Save, then its three sizes are sent and the place saved; going back to the built-in picture asks first', async ({ page }) => {
    const state = await open(page, SIZES[0], 'light', { randomOrder: false, photos: [photo()] })
    await page.getByLabel('Add a photo to Home page top').setInputFiles(file('hall.png', 'image/png', makePng(1700, 700)))
    await expect(page.getByRole('status').filter({ hasText: 'The photo is ready' })).toBeVisible({ timeout: 30_000 })
    expect(state.uploads).toEqual([])
    await expect(page.getByLabel('Show in random order.', { exact: false })).toBeVisible()
    await page.getByRole('button', { name: 'Discard changes' }).click()
    expect(state.uploads).toEqual([])
    expect(state.deleted).toEqual([])
    await expect(page.getByRole('button', { name: /^Photo 2/ })).toHaveCount(0)

    await page.getByLabel('Add a photo to Home page top').setInputFiles(file('hall.png', 'image/png', makePng(1700, 700)))
    await expect(page.getByRole('status').filter({ hasText: 'The photo is ready' })).toBeVisible({ timeout: 30_000 })
    await describeAndAgree(page, false)
    await page.getByRole('button', { name: 'Save this place' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toBeVisible()
    expect(state.uploads).toEqual(['640', '1024', '1600'])
    expect(state.saves).toHaveLength(1)
    expect(state.saves[0]).toMatchObject({ photos: [{ id: ID }, { id: 'd'.repeat(31) + '1', softening: 'none', peopleShown: false, rightsOk: true }] })

    await page.getByRole('button', { name: 'Go back to the built-in picture' }).click()
    await expect(page.getByText('Take every photo here down?')).toBeVisible()
    await page.getByRole('button', { name: 'Keep the photos' }).click()
    expect(state.saves).toHaveLength(1)
    await page.getByRole('button', { name: 'Go back to the built-in picture' }).click()
    await page.getByRole('button', { name: 'Yes, go back' }).click()
    await expect.poll(() => state.saves.length).toBe(2)
    expect(state.saves[1]).toBeNull()
  })

  test('Privacy softening: none for no people, Light as soon as people are shown with none no longer allowed, and back to none unless chosen by hand', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    await page.getByLabel('Add a photo to Home page top').setInputFiles(file('hall.png', 'image/png', makePng(1700, 700)))
    await expect(page.getByRole('status').filter({ hasText: 'The photo is ready' })).toBeVisible({ timeout: 30_000 })
    const soft = page.getByLabel('Privacy softening')
    await expect(soft).toHaveValue('none')
    await expect(soft.locator('option')).toHaveText(['None', 'Light', 'Medium'])
    await page.getByLabel('This photo shows people').check()
    await expect(soft).toHaveValue('light')
    await expect(soft.locator('option[value="none"]')).toBeDisabled()
    await expect(page.getByText('so it is always softened at least a little (Light)')).toBeVisible()
    await expect(page.getByText('nobody can turn that off')).toBeVisible()
    await page.getByLabel('This photo shows people').uncheck()
    await expect(soft).toHaveValue('none')
    await expect(soft.locator('option[value="none"]')).toBeEnabled()
    // A level chosen by hand is kept when the box is ticked and unticked.
    await soft.selectOption('medium')
    await expect(soft).toHaveValue('medium')
    await page.getByLabel('This photo shows people').check()
    await expect(soft).toHaveValue('medium')
    await page.getByLabel('This photo shows people').uncheck()
    await expect(soft).toHaveValue('medium')
  })

  test('the sizes sent are the softened ones: never the chosen file, softer for Light and softer again for Medium, and the preview is the held picture', async ({ page }) => {
    const chosen = makeChecker(1700, 700, 12)
    const state = await open(page, SIZES[0], 'light')
    const bodies: Record<string, Array<{ width: number; type: string; bytes: Buffer }>> = {}
    for (const level of ['none', 'light', 'medium'] as const) {
      const from = state.bodies.length
      await page.reload()
      await expect(page.getByRole('heading', { level: 2, name: 'Home page top' })).toBeVisible()
      await page.getByLabel('Add a photo to Home page top').setInputFiles(file('check.png', 'image/png', chosen))
      await expect(page.getByRole('status').filter({ hasText: 'The photo is ready' })).toBeVisible({ timeout: 30_000 })
      if (level !== 'none') await page.getByLabel('Privacy softening').selectOption(level)
      await expect(page.getByLabel('Privacy softening')).toHaveValue(level)
      // The preview and the picture to click on are the held sizes, made here: nothing has come from the server.
      await expect(page.locator('[data-slot="preview-wide"] img')).toHaveAttribute('src', /^blob:/)
      await expect(page.locator('[data-slot="preview-phone"] img')).toHaveAttribute('src', /^blob:/)
      expect(state.bodies.length).toBe(from)
      await describeAndAgree(page, false)
      await page.getByRole('button', { name: 'Save this place' }).click()
      await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toBeVisible()
      bodies[level] = state.bodies.slice(from)
      expect(bodies[level].map((b) => b.width)).toEqual([640, 1024, 1600])
    }
    // Only the three softened sizes were ever sent: no body is the chosen file, none is a PNG, none is wider than 1600.
    for (const sent of state.bodies) {
      expect(sent.bytes.equals(chosen)).toBe(false)
      expect(sent.type).toMatch(/^image\/(webp|jpeg)$/)
      expect(sent.bytes.subarray(0, 4).toString('latin1')).not.toBe('\x89PNG')
    }
    const roughness = async (b: Buffer) => page.evaluate(async (base64) => {
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
      const bitmap = await createImageBitmap(new Blob([bytes]))
      const canvas = document.createElement('canvas')
      canvas.width = bitmap.width
      canvas.height = bitmap.height
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!
      ctx.drawImage(bitmap, 0, 0)
      const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data
      // The steepest steps between neighbouring pixels (the 99th percentile): a blur spreads an edge over more pixels, so the steepest step falls.
      const steps: number[] = []
      for (let y = 0; y < canvas.height; y += 3) for (let x = 0; x < canvas.width - 1; x++) steps.push(Math.abs(d[(y * canvas.width + x) * 4] - d[(y * canvas.width + x + 1) * 4]))
      steps.sort((a, b) => a - b)
      return steps[Math.floor(steps.length * 0.99)]
    }, b.toString('base64'))
    for (const i of [0, 1, 2]) {
      const none = await roughness(bodies.none[i].bytes)
      const light = await roughness(bodies.light[i].bytes)
      const medium = await roughness(bodies.medium[i].bytes)
      expect(none, `size ${bodies.none[i].width}`).toBeGreaterThan(8)
      expect(light, `size ${bodies.none[i].width}: Light is softer than none`).toBeLessThan(none * 0.8)
      expect(medium, `size ${bodies.none[i].width}: Medium is softer than Light`).toBeLessThan(light * 0.8)
    }
    // The stored file differs from the original: the same bytes were not sent for none and Light.
    expect(bodies.light[0].bytes.equals(bodies.none[0].bytes)).toBe(false)
  })

  test('a browser with no canvas filter still softens, by drawing small and back up', async ({ page }) => {
    await page.addInitScript(() => { delete (CanvasRenderingContext2D.prototype as unknown as Record<string, unknown>).filter })
    const state = await open(page, SIZES[0], 'light')
    expect(await page.evaluate(() => 'filter' in document.createElement('canvas').getContext('2d')!)).toBe(false)
    const chosen = makeChecker(1700, 700, 6)
    for (const level of ['none', 'light']) {
      const from = state.bodies.length
      await page.reload()
      await expect(page.getByRole('heading', { level: 2, name: 'Home page top' })).toBeVisible()
      await page.getByLabel('Add a photo to Home page top').setInputFiles(file('check.png', 'image/png', chosen))
      await expect(page.getByRole('status').filter({ hasText: 'The photo is ready' })).toBeVisible({ timeout: 30_000 })
      if (level === 'light') await page.getByLabel('Privacy softening').selectOption('light')
      await describeAndAgree(page, false)
      await page.getByRole('button', { name: 'Save this place' }).click()
      await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toBeVisible()
      state.filters.push(...state.bodies.slice(from, from + 1).map((b) => `${level}:${b.bytes.length}`))
    }
    const [none, light] = state.filters.map((f) => Number(f.split(':')[1]))
    // Softer pictures are smaller files: the fine squares are gone.
    expect(light).toBeLessThan(none * 0.7)
  })

  test('a photo already on the site cannot be marked as showing people without softening, and says to replace it', async ({ page }) => {
    await open(page, SIZES[0], 'light', { randomOrder: false, photos: [photo({ peopleShown: false, peopleAgreed: false, softening: 'none' })] })
    const soft = page.getByLabel('Privacy softening')
    await expect(soft).toBeDisabled()
    await expect(page.getByText('already on the site with its softening')).toBeVisible()
    await page.getByLabel('This photo shows people').check()
    await expect(page.getByText(/This photo was added without softening\. Use Replace photo/)).toBeVisible()
    await page.getByLabel(/The people in this photo have agreed/).check()
    await expect(page.getByRole('button', { name: 'Save this place' })).toBeDisabled()
    await page.getByLabel('This photo shows people').uncheck()
    await expect(page.getByRole('button', { name: 'Save this place' })).toBeDisabled() // nothing changed from what is saved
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
