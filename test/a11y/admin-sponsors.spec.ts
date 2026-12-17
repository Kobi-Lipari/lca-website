// test/a11y/admin-sponsors.spec.ts
//
// The logo control of the Sponsors group of Admin's Site settings (sponsors), read in the browser on the fixture at
// /__fixtures/admin-sponsors, which draws the group on its own. The group's requests and the stored pictures are answered
// here, in the browser (page.route), so nothing reaches the server; the pictures are drawn by this file, and no real
// sponsor is named. The server's checks have their own tests (test/integration/contracts/sponsor-logo.test.ts).
//
// - axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules finds nothing in the group empty, with a picture, and with an error
//   showing, at 1280 and 390 pixels, in light and in dark
// - every button, link and field is at least 44 pixels high (the file input is the label around it)
// - a wide picture is shrunk to 600 pixels wide before it is sent, a smaller one is sent as it is, and the preview shows
//   the stored address
// - a picture under 200 pixels wide, an SVG and one over 2 MB are refused in words, before anything is sent
// - "Remove picture" asks for the stored picture to be deleted, and a replaced picture is deleted too
// - the pasted https address still works beside the picture
// - the keyboard reaches the control and Space opens the file chooser
// - "Show sponsors in random order": a 44 pixel target with its one line of help, a checkbox the keyboard sets with Space, the help
//   saying the order numbers do not rank while it is on, axe clean off and on, and the choice saved with the rest
// Set SPONSOR_LOGO_SHOTS to a folder to also write the review pictures there (the last test).
//
// Reads only.
import AxeBuilder from '@axe-core/playwright'
import type { Page, Route } from '@playwright/test'
import { crc32, deflateSync } from 'node:zlib'
import { expect, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const SIZES = [{ width: 1280, height: 900 }, { width: 390, height: 900 }] as const
const SCHEMES = ['light', 'dark'] as const
const GROUP = '[data-slot="sponsors-settings"]'

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const sum = Buffer.alloc(4)
  sum.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, sum])
}

/** A made-up logo as a PNG: a coloured rounded block and a white dot on a see-through ground, `wide` with a bar beside it. */
function makePng(width: number, height: number, color: [number, number, number], wide: boolean): Buffer {
  const rows: Buffer[] = []
  const block = wide ? height : Math.min(width, height)
  for (let y = 0; y < height; y++) {
    const row = Buffer.alloc(1 + width * 4)
    for (let x = 0; x < width; x++) {
      const cx = wide ? block / 2 : width / 2
      const cy = height / 2
      const inBlock = wide ? x < block * 0.95 && y > height * 0.05 && y < height * 0.95 : x > width * 0.1 && x < width * 0.9 && y > height * 0.1 && y < height * 0.9
      const inBar = wide && x > block * 1.15 && x < width * 0.92 && y > height * 0.38 && y < height * 0.62
      const dot = (x - cx) ** 2 + (y - cy) ** 2 < (block * 0.22) ** 2
      const o = 1 + x * 4
      if (inBlock && dot) row.set([255, 255, 255, 255], o)
      else if (inBlock || inBar) row.set([...color, 255], o)
    }
    rows.push(row)
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(width, 0)
  head.writeUInt32BE(height, 4)
  head.set([8, 6, 0, 0, 0], 8)
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))])
}

const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><rect width="400" height="200"/></svg>')
const widthOf = (png: Buffer) => png.readUInt32BE(16)

/** Answers the group's requests and the stored pictures in the browser, and keeps what was asked. */
async function standIn(page: Page) {
  const state = { saved: null as unknown, posted: [] as Buffer[], deleted: [] as string[], saves: [] as unknown[], files: new Map<string, Buffer>() }
  const json = (route: Route, body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
  await page.route('**/api/admin/site-settings/sponsors/logo', async (route) => {
    const request = route.request()
    if (request.method() === 'POST') {
      const bytes = request.postDataBuffer() ?? Buffer.alloc(0)
      state.posted.push(bytes)
      const name = `${String(state.posted.length).padStart(32, 'a')}.png`
      state.files.set(name, bytes)
      return json(route, { logo: `/api/sponsor-logos/${name}`, width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) })
    }
    state.deleted.push((JSON.parse(request.postData() ?? '{}') as { logo: string }).logo)
    return json(route, { deleted: true })
  })
  await page.route('**/api/admin/site-settings/sponsors', async (route) => {
    const request = route.request()
    if (request.method() === 'PUT') {
      const { value } = JSON.parse(request.postData() ?? '{}') as { value: unknown }
      state.saved = value
      state.saves.push(value)
    }
    return json(route, { value: state.saved, changedAt: null, changedBy: null, activeNow: 0 })
  })
  await page.route('**/api/sponsor-logos/*', (route) => {
    const file = state.files.get(new URL(route.request().url()).pathname.split('/').pop() ?? '')
    return file ? route.fulfill({ status: 200, contentType: 'image/png', body: file }) : route.fulfill({ status: 404, body: '' })
  })
  return state
}

async function open(page: Page, size: { width: number; height: number }, scheme: 'light' | 'dark', fixture = 'admin-sponsors') {
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
  await page.setViewportSize(size)
  const state = await standIn(page)
  await page.goto(`/__fixtures/${fixture}`)
  await expect(page.getByRole('heading', { level: fixture === 'admin-sponsors' ? 2 : 1, name: 'Sponsors' })).toBeVisible({ timeout: 15_000 })
  await expect(page.getByRole('button', { name: 'Add a sponsor' })).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  return state
}

async function axe(page: Page): Promise<unknown[]> {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  return results.violations.map((v) => ({ rule: v.id, nodes: v.nodes.map((n) => `${n.target.map(String).join(' ')} :: ${n.html.replace(/\s+/g, ' ').slice(0, 120)}`) }))
}

/** Controls in the group under 44 pixels high; the file input itself is hidden, and the label around it is the target. */
async function small(page: Page) {
  return page.evaluate((group) => Array.from(document.querySelector(group)!.querySelectorAll<HTMLElement>('button, a[href], select, input:not([type="file"]):not([type="checkbox"]), label:has(input[type="file"]), label:has(input[type="checkbox"])'))
    .map((el) => ({ text: (el.getAttribute('aria-label') ?? el.textContent ?? el.id).trim().slice(0, 40), height: Math.round(el.getBoundingClientRect().height) }))
    .filter((t) => t.height < 44), GROUP)
}

const file = (name: string, mimeType: string, buffer: Buffer) => ({ name, mimeType, buffer })

test.describe('the logo control in the Sponsors group', () => {
  for (const size of SIZES) for (const scheme of SCHEMES) {
    test(`${size.width} wide, ${scheme}: axe empty, with a picture and with an error, 44 pixel targets`, async ({ page }, testInfo) => {
      await open(page, size, scheme)
      await page.getByRole('button', { name: 'Add a sponsor' }).click()
      await expect(page.getByText('No picture yet')).toBeVisible()
      const empty = await axe(page)
      await testInfo.attach(`axe-empty-${size.width}-${scheme}.json`, { body: JSON.stringify(empty, null, 2), contentType: 'application/json' })
      expect(empty).toEqual([])
      expect(await small(page)).toEqual([])

      await page.getByLabel('Choose a picture').setInputFiles(file('wide.png', 'image/png', makePng(800, 200, [43, 91, 168], true)))
      await expect(page.getByRole('status').filter({ hasText: 'Picture added' })).toBeVisible()
      await expect(page.locator('[data-slot="logo-preview"] img')).toBeVisible()
      const withPicture = await axe(page)
      await testInfo.attach(`axe-picture-${size.width}-${scheme}.json`, { body: JSON.stringify(withPicture, null, 2), contentType: 'application/json' })
      expect(withPicture).toEqual([])
      expect(await small(page)).toEqual([])

      await page.getByLabel('Choose another picture').setInputFiles(file('tiny.png', 'image/png', makePng(100, 100, [176, 69, 47], false)))
      await expect(page.getByRole('alert').filter({ hasText: 'only 100 pixels wide' })).toBeVisible()
      const withError = await axe(page)
      await testInfo.attach(`axe-error-${size.width}-${scheme}.json`, { body: JSON.stringify(withError, null, 2), contentType: 'application/json' })
      expect(withError).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
    })
  }

  test('shrinks a wide picture to 600 pixels, sends a smaller one as it is, and shows the stored address in the preview', async ({ page }) => {
    const state = await open(page, SIZES[0], 'light')
    await page.getByRole('button', { name: 'Add a sponsor' }).click()
    await page.getByLabel('Choose a picture').setInputFiles(file('wide.png', 'image/png', makePng(800, 200, [43, 91, 168], true)))
    await expect(page.getByRole('status').filter({ hasText: 'Picture added (600 by 150 pixels)' })).toBeVisible()
    expect(state.posted).toHaveLength(1)
    expect(widthOf(state.posted[0])).toBe(600)
    expect(state.posted[0].readUInt32BE(20)).toBe(150)
    const logo = page.getByLabel('Or paste the address of a logo kept elsewhere (https only)')
    await expect(logo).toHaveValue(/^\/api\/sponsor-logos\/a{31}1\.png$/)
    await expect(page.locator('[data-slot="logo-preview"] img')).toHaveAttribute('src', /^\/api\/sponsor-logos\//)
    expect(await page.locator('[data-slot="logo-preview"] img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth === 600)).toBe(true)

    const sent = makePng(300, 300, [176, 69, 47], false)
    await page.getByLabel('Choose another picture').setInputFiles(file('square.png', 'image/png', sent))
    await expect(page.getByRole('status').filter({ hasText: 'Picture added (300 by 300 pixels)' })).toBeVisible()
    expect(state.posted).toHaveLength(2)
    expect(state.posted[1].equals(sent)).toBe(true) // within 200 to 600: sent byte for byte
    // The picture it replaced is asked to be deleted.
    await expect.poll(() => state.deleted).toEqual(['/api/sponsor-logos/' + 'a'.repeat(31) + '1.png'])
  })

  test('refuses a small picture, an SVG and one over 2 MB in words, before anything is sent', async ({ page }) => {
    const state = await open(page, SIZES[0], 'light')
    await page.getByRole('button', { name: 'Add a sponsor' }).click()
    const pick = (f: ReturnType<typeof file>) => page.getByLabel(/^Choose (a|another) picture$/).setInputFiles(f)
    await pick(file('tiny.png', 'image/png', makePng(100, 100, [1, 2, 3], false)))
    await expect(page.getByRole('alert')).toHaveText('That picture is only 100 pixels wide. Choose one at least 200 pixels wide.')
    await pick(file('logo.svg', 'image/svg+xml', SVG))
    await expect(page.getByRole('alert')).toHaveText('Choose a PNG, JPEG or WebP picture. Other kinds of file, including SVG, are not accepted.')
    await pick(file('renamed.png', 'image/png', SVG))
    await expect(page.getByRole('alert')).toHaveText('Choose a PNG, JPEG or WebP picture. Other kinds of file, including SVG, are not accepted.')
    await pick(file('huge.png', 'image/png', Buffer.concat([makePng(400, 100, [1, 2, 3], true), Buffer.alloc(2 * 1024 * 1024)])))
    await expect(page.getByRole('alert')).toHaveText('That picture is over 2 MB. Choose a smaller one.')
    expect(state.posted).toHaveLength(0)
    await expect(page.getByText('No picture yet')).toBeVisible()
  })

  test('Remove picture asks for the stored picture to be deleted and clears the field', async ({ page }) => {
    const state = await open(page, SIZES[0], 'light')
    await page.getByRole('button', { name: 'Add a sponsor' }).click()
    await page.getByLabel('Choose a picture').setInputFiles(file('a.png', 'image/png', makePng(400, 150, [43, 91, 168], true)))
    await expect(page.locator('[data-slot="logo-preview"] img')).toBeVisible()
    await page.getByRole('button', { name: 'Remove picture for sponsor 1' }).click()
    await expect(page.getByText('No picture yet')).toBeVisible()
    await expect(page.getByLabel('Or paste the address of a logo kept elsewhere (https only)')).toHaveValue('')
    await expect(page.getByRole('status').filter({ hasText: 'Picture removed' })).toBeVisible()
    await expect.poll(() => state.deleted).toHaveLength(1)
    await expect(page.getByRole('button', { name: /^Remove picture/ })).toHaveCount(0)
  })

  test('the pasted https address still works beside the picture, and is saved', async ({ page }) => {
    const state = await open(page, SIZES[0], 'light')
    await page.getByRole('button', { name: 'Add a sponsor' }).click()
    await page.getByLabel('Name', { exact: true }).fill('Sample Sponsor One')
    await page.getByLabel('Link (https only)').fill('https://example.org/one')
    await page.getByLabel('Or paste the address of a logo kept elsewhere (https only)').fill('https://example.org/one.png')
    await page.getByRole('button', { name: 'Save sponsors' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'The sponsors are saved.' })).toBeVisible()
    expect((state.saved as { sponsors: Array<{ logo: string }> }).sponsors[0].logo).toBe('https://example.org/one.png')
    // Removing a picture that is only an address kept elsewhere asks nothing of the server.
    await page.getByRole('button', { name: 'Remove picture for sponsor 1' }).click()
    expect(state.deleted).toEqual([])
  })

  for (const size of SIZES) for (const scheme of SCHEMES) {
    test(`${size.width} wide, ${scheme}: the Sponsors page at /admin/sponsors, its heading, Back to Admin, axe and 44 pixel targets`, async ({ page }, testInfo) => {
      await open(page, size, scheme, 'admin-sponsors-page')
      await expect(page.getByRole('heading', { level: 1, name: 'Sponsors' })).toBeVisible()
      await expect(page.getByRole('heading', { level: 2, name: 'Sponsors' })).toHaveCount(0) // the page's one heading, not the group's second
      await expect(page.getByRole('link', { name: 'Back to Admin' })).toHaveAttribute('href', '/admin')
      await expect(page.getByRole('region', { name: 'Sponsors' })).toBeVisible()
      await page.getByRole('button', { name: 'Add a sponsor' }).click()
      await expect(page.getByLabel('Level', { exact: true })).toBeVisible()
      await expect(page.getByRole('checkbox', { name: 'Show sponsors in random order' })).toBeVisible()
      await expect(page.getByLabel('Sponsorship package PDF address (optional, https only)')).toBeVisible()
      const found = await axe(page)
      await testInfo.attach(`axe-page-${size.width}-${scheme}.json`, { body: JSON.stringify(found, null, 2), contentType: 'application/json' })
      expect(found).toEqual([])
      expect(await small(page)).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
    })
  }

  test('each sponsor has a Level and a show until day, with the help in words, and they are saved and read back', async ({ page }) => {
    const state = await open(page, SIZES[0], 'light')
    await page.getByRole('button', { name: 'Add a sponsor' }).click()
    const level = page.getByLabel('Level', { exact: true })
    expect(await level.locator('option').allTextContents()).toEqual([
      'Not set', 'Grandmaster Partner, $10,000', 'Champion Partner, $5,000', 'Statewide Partner, $2,500', 'High School Chess Package, $1,500',
      'Regional Partner, $1,000', 'Event Partner, $500', 'Community Partner, $250', 'Other',
    ])
    await expect(level).toHaveValue('')
    await expect(page.getByLabel('Show in the home page panel until (optional)')).toHaveValue('')
    const help = page.locator('[data-slot="level-help"]')
    await expect(help).toContainText('The logo is promised on the website for 12 months for Champion Partner and above and for the High School Chess Package.')
    await expect(help).toContainText('those sponsors stay saved here but do not show in the home page panel')
    await expect(help).toContainText('Other, or no level, shows as before.')
    expect(await small(page)).toEqual([])
    expect(await axe(page)).toEqual([])
    await page.getByLabel('Name', { exact: true }).fill('Sample Sponsor One')
    await page.getByLabel('Link (https only)').fill('https://example.org/one')
    await page.getByLabel('Or paste the address of a logo kept elsewhere (https only)').fill('https://example.org/one.png')
    await level.selectOption('champion')
    await page.getByLabel('Show in the home page panel until (optional)').fill('2027-12-31')
    await page.getByLabel('Sponsorship package PDF address (optional, https only)').fill('https://example.org/package.pdf')
    await page.getByRole('button', { name: 'Save sponsors' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'The sponsors are saved.' })).toBeVisible()
    const saved = state.saved as { packageUrl: string; sponsors: Array<{ level: string; showUntil: string }> }
    expect(saved.sponsors[0]).toMatchObject({ level: 'champion', showUntil: '2027-12-31' })
    expect(saved.packageUrl).toBe('https://example.org/package.pdf')
    await page.reload()
    await page.getByRole('button', { name: 'Add a sponsor' }).waitFor()
    await expect(page.getByLabel('Level', { exact: true })).toHaveValue('champion')
    await expect(page.getByLabel('Show in the home page panel until (optional)')).toHaveValue('2027-12-31')
    await expect(page.getByLabel('Sponsorship package PDF address (optional, https only)')).toHaveValue('https://example.org/package.pdf')
  })

  test('the keyboard reaches the control, shows where it is, and Space opens the file chooser', async ({ page }) => {
    const state = await open(page, SIZES[0], 'light')
    await page.getByRole('button', { name: 'Add a sponsor' }).click()
    await page.getByLabel('Link (https only)').focus()
    await page.keyboard.press('Tab')
    const input = page.getByLabel('Choose a picture')
    await expect(input).toBeFocused()
    const ring = await page.locator('label:has(input[type="file"])').evaluate((el) => getComputedStyle(el).boxShadow)
    expect(ring).not.toBe('none')
    expect(await input.getAttribute('accept')).toBe('image/png,image/jpeg,image/webp')
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.keyboard.press('Space')])
    expect(chooser.isMultiple()).toBe(false)
    await chooser.setFiles(file('k.png', 'image/png', makePng(400, 150, [43, 91, 168], true)))
    await expect(page.getByRole('status').filter({ hasText: 'Picture added' })).toBeVisible()
    expect(state.posted).toHaveLength(1)
  })

  for (const size of SIZES) for (const scheme of SCHEMES) {
    test(`${size.width} wide, ${scheme}: the random order toggle, off and on: axe, 44 pixels, help`, async ({ page }, testInfo) => {
      await open(page, size, scheme)
      await page.getByRole('button', { name: 'Add a sponsor' }).click()
      const box = page.getByRole('checkbox', { name: 'Show sponsors in random order' })
      await expect(box).not.toBeChecked()
      const help = page.getByText('Off: sponsors show in the order numbers you set. On: each visitor sees them in a different order.')
      await expect(help).toBeVisible()
      await expect(page.getByText(/do not rank the sponsors/)).toHaveCount(0)
      const off = await axe(page)
      await testInfo.attach(`axe-random-off-${size.width}-${scheme}.json`, { body: JSON.stringify(off, null, 2), contentType: 'application/json' })
      expect(off).toEqual([])
      expect(await small(page)).toEqual([])
      await box.check()
      await expect(page.getByText('The order numbers below are kept, but they do not rank the sponsors while this is on.')).toBeVisible()
      const on = await axe(page)
      await testInfo.attach(`axe-random-on-${size.width}-${scheme}.json`, { body: JSON.stringify(on, null, 2), contentType: 'application/json' })
      expect(on).toEqual([])
      expect(await small(page)).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
    })
  }

  test('the random order toggle: the keyboard sets it, the help is tied to it, and it is saved with the rest and read back', async ({ page }) => {
    const state = await open(page, SIZES[0], 'light')
    const box = page.getByRole('checkbox', { name: 'Show sponsors in random order' })
    await box.focus()
    await expect(box).toBeFocused()
    expect(await page.locator('label:has(input[type="checkbox"])').evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe('none')
    expect(await box.getAttribute('aria-describedby')).toBeTruthy()
    await page.keyboard.press('Space')
    await expect(box).toBeChecked()
    await page.getByRole('button', { name: 'Add a sponsor' }).click()
    await page.getByLabel('Name', { exact: true }).fill('Sample Sponsor One')
    await page.getByLabel('Link (https only)').fill('https://example.org/one')
    await page.getByLabel('Or paste the address of a logo kept elsewhere (https only)').fill('https://example.org/one.png')
    await page.getByRole('button', { name: 'Save sponsors' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'The sponsors are saved.' })).toBeVisible()
    expect((state.saved as { randomOrder: boolean }).randomOrder).toBe(true)
    await page.reload()
    await expect(page.getByRole('checkbox', { name: 'Show sponsors in random order' })).toBeChecked()
  })

  test('pictures for review (only when SPONSOR_LOGO_SHOTS names a folder)', async ({ page }) => {
    const dir = process.env.SPONSOR_LOGO_SHOTS
    test.skip(!dir, 'set SPONSOR_LOGO_SHOTS to a folder to write the pictures')
    for (const size of SIZES) {
      const shot = (name: string) => page.locator(GROUP).screenshot({ path: `${dir}/admin-sponsors-${size.width}-light-${name}.png` })
      await open(page, size, 'light')
      await page.getByRole('button', { name: 'Add a sponsor' }).click()
      await page.getByLabel('Name', { exact: true }).fill('Sample Sponsor One')
      await page.getByLabel('Link (https only)').fill('https://example.org/one')
      await shot('1-empty')
      await page.getByLabel('Choose a picture').setInputFiles(file('wide.png', 'image/png', makePng(800, 200, [43, 91, 168], true)))
      await expect(page.getByRole('status').filter({ hasText: 'Picture added' })).toBeVisible()
      await shot('2-wide-logo')
      await page.getByLabel('Choose another picture').setInputFiles(file('square.png', 'image/png', makePng(300, 300, [176, 69, 47], false)))
      await expect(page.getByRole('status').filter({ hasText: '300 by 300' })).toBeVisible()
      await shot('3-square-logo')
      await page.getByLabel('Choose another picture').setInputFiles(file('tiny.png', 'image/png', makePng(100, 100, [1, 2, 3], false)))
      await expect(page.getByRole('alert')).toBeVisible()
      await shot('4-error')
    }
  })

  test('pictures of a sponsor entry with its level fields (only when SPONSOR_LEVEL_SHOTS names a folder)', async ({ page }) => {
    const dir = process.env.SPONSOR_LEVEL_SHOTS
    test.skip(!dir, 'set SPONSOR_LEVEL_SHOTS to a folder to write the pictures')
    for (const size of SIZES.map((s) => ({ width: s.width, height: 2600 }))) {
      await open(page, size, 'light')
      await page.getByRole('button', { name: 'Add a sponsor' }).click()
      await page.getByLabel('Name', { exact: true }).fill('Sample Sponsor One')
      await page.getByLabel('Link (https only)').fill('https://example.org/one')
      await page.getByLabel('Choose a picture').setInputFiles(file('wide.png', 'image/png', makePng(800, 200, [43, 91, 168], true)))
      await expect(page.getByRole('status').filter({ hasText: 'Picture added' })).toBeVisible()
      await page.getByLabel('Level', { exact: true }).selectOption('champion')
      await page.getByLabel('Show in the home page panel until (optional)').fill('2027-12-31')
      await page.getByLabel('Sponsorship package PDF address (optional, https only)').fill('https://example.org/package.pdf')
      await page.locator(GROUP).screenshot({ path: `${dir}/admin-sponsor-entry-${size.width}-light.png` })
    }
  })

  test('pictures of the Sponsors page (only when SPONSORS_PAGE_SHOTS names a folder)', async ({ page }) => {
    const dir = process.env.SPONSORS_PAGE_SHOTS
    test.skip(!dir, 'set SPONSORS_PAGE_SHOTS to a folder to write the pictures')
    for (const size of SIZES.map((s) => ({ width: s.width, height: 1500 }))) {
      await open(page, size, 'light', 'admin-sponsors-page')
      await page.getByRole('button', { name: 'Add a sponsor' }).click()
      await page.getByLabel('Name', { exact: true }).fill('Sample Sponsor One')
      await page.getByLabel('Level', { exact: true }).selectOption('champion')
      await page.screenshot({ path: `${dir}/admin-sponsors-page-${size.width}-light.png`, fullPage: true })
    }
  })

  test('pictures of the random order toggle (only when SPONSOR_RANDOM_SHOTS names a folder)', async ({ page }) => {
    const dir = process.env.SPONSOR_RANDOM_SHOTS
    test.skip(!dir, 'set SPONSOR_RANDOM_SHOTS to a folder to write the pictures')
    // A window as tall as the group, so the page's fixed header and bottom bar sit outside it and cover none of it.
    for (const size of SIZES.map((s) => ({ width: s.width, height: 2600 }))) {
      const shot = (name: string) => page.locator(GROUP).screenshot({ path: `${dir}/admin-sponsors-${size.width}-light-${name}.png` })
      await open(page, size, 'light')
      await page.getByRole('button', { name: 'Add a sponsor' }).click()
      await page.getByLabel('Name', { exact: true }).fill('Sample Sponsor One')
      await page.getByLabel('Link (https only)').fill('https://example.org/one')
      await page.getByLabel('Choose a picture').setInputFiles(file('wide.png', 'image/png', makePng(800, 200, [43, 91, 168], true)))
      await expect(page.getByRole('status').filter({ hasText: 'Picture added' })).toBeVisible()
      await shot('random-1-off')
      await page.getByRole('checkbox', { name: 'Show sponsors in random order' }).check()
      await shot('random-2-on')
    }
  })
})
