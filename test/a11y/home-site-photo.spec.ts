// test/a11y/home-site-photo.spec.ts
//
// The home page's top with a photo an admin chose (sitePhotos), read in the browser on the fixture at /__fixtures/home-top with the
// look and the photo treatment on (?look=1&photo=1), as the app ships it. The page's note naming the photo and the photo's files
// are answered here, in the browser, with a made-up picture that is pure white, pure black or a fine black-and-white check, each with the
// cover the site measures for it (domain/settings/sitePhotos.ts). Nothing reaches the server.
//
// - on each picture, at 390, 900 and 1280 pixels wide, in light and in dark, every line of words in the top (the headline, the line
//   under it, the search words, the chips, the panel's label, title and lines, and the trust strip) keeps at least 4.5 to 1 against what is
//   drawn behind it, measured from a screenshot taken with the words hidden, on the lightest 5% of the pixels behind each line
//   (the words' own shadow halo is not counted)
// - the same measurement fails a white photo given the weakest cover, so it can tell
// - the chosen photo is drawn in place of the hall photo, hidden from a screen reader
// Reads only.
import type { Page } from '@playwright/test'
import { crc32, deflateSync } from 'node:zlib'
import { SCRIM_MIN, coverFor } from '../../domain/settings/sitePhotos'
import { expect, test } from './support'

const ID = 'f'.repeat(32)
const SIZES = [{ width: 390, height: 844 }, { width: 900, height: 900 }, { width: 1280, height: 900 }] as const

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const sum = Buffer.alloc(4)
  sum.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, sum])
}

/** A made-up photo, 1600 by 1200, as a PNG: all white, all black, or a check of 40 pixel squares. */
function makePng(kind: 'white' | 'black' | 'check'): Buffer {
  const width = 1600
  const height = 1200
  const rows: Buffer[] = []
  for (let y = 0; y < height; y++) {
    const row = Buffer.alloc(1 + width * 3)
    for (let x = 0; x < width; x++) {
      const v = kind === 'white' ? 255 : kind === 'black' ? 0 : (Math.floor(x / 40) + Math.floor(y / 40)) % 2 === 0 ? 255 : 0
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

const KINDS = { white: coverFor(1), black: SCRIM_MIN, check: coverFor(1) } as const

async function open(page: Page, kind: keyof typeof KINDS, size: { width: number; height: number }, scheme: 'light' | 'dark', cover: number = KINDS[kind]) {
  const png = makePng(kind)
  const photo = { id: ID, type: 'webp', widths: [640, 1024, 1600], width: 1600, height: 1200, alt: 'A made-up photo', focusX: 50, focusY: 50, scrim: cover }
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
  await page.setViewportSize(size)
  await page.route('**/api/site-photos/*', (route) => route.fulfill({ status: 200, contentType: 'image/png', body: png }))
  await page.route('**/__fixtures/home-top?*', async (route) => {
    const response = await route.fetch()
    const html = (await response.text()).replace('</head>', `<script type="application/json" id="site-photos-note">${JSON.stringify({ homeTop: photo })}</script></head>`)
    await route.fulfill({ response, body: html })
  })
  await page.goto('/__fixtures/home-top?look=1&photo=1')
  await expect(page.locator('[data-slot="home-top"]')).toBeVisible({ timeout: 15_000 })
  await page.waitForFunction(() => { const i = document.querySelector<HTMLImageElement>('[data-slot="site-photo"]'); return !!i && i.complete && i.naturalWidth > 0 })
  await page.evaluate(() => document.fonts.ready)
}

/** The least contrast of any line of words in the top, from a screenshot taken with the words hidden. */
async function worstContrast(page: Page): Promise<Array<{ text: string; ratio: number }>> {
  // A tall window, so the phone's fixed tab bar sits far under the top and never over the trust strip in the screenshot.
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 2000 })
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  const lines = await page.evaluate(() => {
    const SELECTORS = ['h1', '[data-slot="home-top"] h1 + p', '[data-slot="home-hero-search"] input', '[data-slot="home-top-chips"] a span', '[data-slot="glass-panel"] p', '[data-slot="glass-panel"] h2', '[data-slot="home-trust-line"] li span', '[data-slot="home-trust-line"] li b']
    const out: Array<{ text: string; color: string; rects: Array<[number, number, number, number]> }> = []
    for (const selector of SELECTORS) {
      for (const el of Array.from(document.querySelectorAll<HTMLElement>(selector))) {
        const style = getComputedStyle(el)
        if (style.display === 'none' || style.visibility === 'hidden') continue
        const range = document.createRange()
        range.selectNodeContents(el)
        // Only what shows: a line the strip clips (the trust line drops what does not fit) is cut to its clipping box.
        const clips: DOMRect[] = []
        for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) if (getComputedStyle(up).overflowX !== 'visible') clips.push(up.getBoundingClientRect())
        const rects = Array.from(range.getClientRects()).flatMap((r) => {
          let left = r.left, top = r.top, right = r.right, bottom = r.bottom
          for (const c of clips) { left = Math.max(left, c.left); top = Math.max(top, c.top); right = Math.min(right, c.right); bottom = Math.min(bottom, c.bottom) }
          right = Math.min(right, innerWidth)
          return right - left > 2 && bottom - top > 2 ? [[left + scrollX, top + scrollY, right - left, bottom - top] as [number, number, number, number]] : []
        })
        const text = (el instanceof HTMLInputElement ? el.placeholder : el.textContent ?? '').trim().slice(0, 40)
        if (rects.length === 0 || !text) continue
        // A line of words on its own solid ground (a button) is not on the photo.
        const own = getComputedStyle(el).backgroundColor
        if (own !== 'rgba(0, 0, 0, 0)' && own !== 'transparent') continue
        out.push({ text, color: el instanceof HTMLInputElement ? 'rgb(255, 255, 255)' : style.color, rects })
      }
    }
    return out
  })
  // Words, their borders and shadows hidden: what is left is the photo under its covers.
  await page.addStyleTag({ content: '[data-slot="home-top"] * { color: transparent !important; text-shadow: none !important; } [data-slot="home-top"] input::placeholder { color: transparent !important; }' })
  // The page's own fixed bars (the phone's tab bar) sit over the strip in a screenshot; they are not what is behind the words.
  await page.evaluate(() => { for (const el of Array.from(document.querySelectorAll<HTMLElement>('body *'))) if (getComputedStyle(el).position === 'fixed' && !el.closest('[data-slot="home-top"]')) el.style.visibility = 'hidden' })
  const shot = (await page.screenshot({ fullPage: true })).toString('base64')
  const ratios = await page.evaluate(async ({ shot, lines }) => {
    const img = new Image()
    img.src = `data:image/png;base64,${shot}`
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = img.naturalWidth
    canvas.height = img.naturalHeight
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(img, 0, 0)
    const lin = (c: number) => { const s = c / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 }
    const lum = (r: number, g: number, b: number) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
    return lines.map((line) => {
      const [tr, tg, tb] = (line.color.match(/\d+/g) ?? ['255', '255', '255']).map(Number)
      const text = lum(tr, tg, tb)
      const lums: number[] = []
      for (const [x, y, w, h] of line.rects) {
        const data = ctx.getImageData(Math.max(0, Math.floor(x)), Math.max(0, Math.floor(y)), Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h))).data
        for (let i = 0; i < data.length; i += 4) lums.push(lum(data[i], data[i + 1], data[i + 2]))
      }
      lums.sort((a, b) => a - b)
      const light = lums[Math.min(lums.length - 1, Math.floor(lums.length * 0.95))]
      return { text: line.text, ratio: (Math.max(text, light) + 0.05) / (Math.min(text, light) + 0.05) }
    })
  }, { shot, lines })
  return ratios
}

test.describe('the home top with a chosen photo', () => {
  test('the measurement can fail: a white photo under the weakest cover is caught', async ({ page }) => {
    await open(page, 'white', SIZES[2], 'light', SCRIM_MIN)
    const ratios = await worstContrast(page)
    expect(Math.min(...ratios.map((r) => r.ratio))).toBeLessThan(4.5)
  })

  for (const kind of Object.keys(KINDS) as Array<keyof typeof KINDS>) {
    for (const size of SIZES) {
      for (const scheme of ['light', 'dark'] as const) {
        test(`${kind} photo, ${size.width} wide, ${scheme}: every line of words keeps 4.5 to 1`, async ({ page }) => {
          await open(page, kind, size, scheme)
          const img = page.locator('[data-slot="site-photo"]')
          await expect(img).toHaveAttribute('alt', '')
          await expect(img).toHaveAttribute('aria-hidden', 'true')
          await expect(page.locator('[data-slot="home-top"] picture')).toHaveCount(0)
          const ratios = await worstContrast(page)
          expect(ratios.length).toBeGreaterThan(8)
          const worst = ratios.reduce((a, b) => (b.ratio < a.ratio ? b : a))
          expect(worst.ratio, `${worst.text}: ${worst.ratio.toFixed(2)}`).toBeGreaterThanOrEqual(4.5)
        })
      }
    }
  }
})
