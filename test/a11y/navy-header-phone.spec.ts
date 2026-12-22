// test/a11y/navy-header-phone.spec.ts
//
// The navy header on a phone, in a browser, on the a11y-navy build (the header family the app ships). At 320, 340, 360, 375, 390 and
// 412 pixels wide, light and dark, on the home page (the tall bar) and on an inner page (the condensed bar):
//
// - the lockup (the rook mark and the two-line name) lies wholly between Search at the left and Join at the right, with at least 4 pixels
//   to each, so nothing sits under another control (at 320 the lockup ran 20 pixels under Search and under Join, and Join covered the end
//   of "Chess Association");
// - each line of the name is shown whole: not wider than its own box, inside the lockup, and the point at the end of each line is the
//   name itself and no other control;
// - the name is drawn at 15 pixels or larger and the mark at 20 or larger;
// - no two controls of the bar overlap, and the page does not scroll sideways.
//
// Reads only.
import type { Page } from '@playwright/test'
import { expect, openDrawn, test } from './support'

const WIDTHS = [320, 340, 360, 375, 390, 412]
const PAGES = ['/', '/tournaments'] as const
const MIN_GAP = 4

async function settled(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready)
  let last = ''
  let same = 0
  await expect
    .poll(async () => {
      const now = await page.evaluate(() => JSON.stringify([...document.querySelectorAll('[data-slot="family-header"] a, [data-slot="family-header"] button')].map((el) => { const r = el.getBoundingClientRect(); return [Math.round(r.left * 10), Math.round(r.right * 10)] })))
      same = now === last ? same + 1 : 0
      last = now
      return same
    }, { timeout: 15_000, intervals: [100] })
    .toBeGreaterThanOrEqual(5)
}

for (const scheme of ['light', 'dark'] as const) {
  for (const route of PAGES) {
    test(`the phone bar on ${route}, ${scheme}: the lockup has its own room between Search and Join, the name is whole and nothing overlaps, at 320 to 412`, async ({ page }) => {
      test.setTimeout(120_000)
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 780 })
        await openDrawn(page, route, [page.locator('[data-slot="family-header"]')])
        await settled(page)
        const at = `${route} at ${width}, ${scheme}`
        const read = await page.evaluate(() => {
          const header = document.querySelector<HTMLElement>('[data-slot="family-header"]')!
          const box = (el: Element) => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom } }
          const visible = (el: Element) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' }
          const lockup = header.querySelector<HTMLElement>('[data-slot="family-brand"]')!
          const controls = [...header.querySelectorAll<HTMLElement>('a, button')].filter((el) => el !== lockup && visible(el)).map((el) => ({ name: (el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 30), ...box(el) }))
          const brand = header.querySelector<HTMLElement>('[data-slot="family-brand"]')!
          const name = header.querySelector<HTMLElement>('[data-slot="family-name"]')!
          const mark = brand.firstElementChild as HTMLElement
          const lines = [...name.children].map((line) => {
            const b = line.getBoundingClientRect()
            const e = document.elementFromPoint(b.right - 2, (b.top + b.bottom) / 2)
            return { text: (line.textContent ?? '').trim(), ...box(line), scroll: line.scrollWidth, client: line.clientWidth, hitIsName: !!e && name.contains(e) }
          })
          return {
            form: header.dataset.form,
            size: header.dataset.size,
            brand: box(brand),
            nameFont: parseFloat(getComputedStyle(name).fontSize),
            nameBox: box(name),
            markSize: mark.getBoundingClientRect().width,
            lines,
            controls,
            doc: [document.documentElement.scrollWidth, window.innerWidth],
          }
        })
        expect(read.form, at).toBe('phone')
        const others = read.controls
        const search = read.controls.find((c) => /search/i.test(c.name))
        const join = read.controls.find((c) => /^Join/.test(c.name))
        expect(search, `${at}: Search`).toBeTruthy()
        expect(join, `${at}: Join`).toBeTruthy()
        expect(read.brand.left - search!.right, `${at}: the lockup starts after Search`).toBeGreaterThanOrEqual(MIN_GAP)
        expect(join!.left - read.brand.right, `${at}: the lockup ends before Join`).toBeGreaterThanOrEqual(MIN_GAP)
        // Every control of the bar, the lockup included, clear of every other.
        const all = [...others, { name: 'lockup', ...read.brand }]
        for (let i = 0; i < all.length; i++) {
          for (let j = i + 1; j < all.length; j++) {
            const a = all[i]
            const b = all[j]
            const across = Math.min(a.right, b.right) - Math.max(a.left, b.left)
            const down = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
            expect(across > 0 && down > 0, `${at}: ${a.name} and ${b.name} overlap`).toBe(false)
          }
        }
        expect(read.lines.map((l) => l.text), at).toEqual(['The Louisiana', 'Chess Association'])
        for (const line of read.lines) {
          expect(line.scroll, `${at}: "${line.text}" is whole in its box`).toBeLessThanOrEqual(line.client + 0.5)
          expect(line.left, `${at}: "${line.text}" starts inside the lockup`).toBeGreaterThanOrEqual(read.brand.left - 0.5)
          expect(line.right, `${at}: "${line.text}" ends inside the lockup`).toBeLessThanOrEqual(read.brand.right + 0.5)
          expect(line.right, `${at}: "${line.text}" ends before Join`).toBeLessThanOrEqual(join!.left - MIN_GAP + 0.5)
          expect(line.left, `${at}: "${line.text}" starts after Search`).toBeGreaterThanOrEqual(search!.right + MIN_GAP - 0.5)
          expect(line.hitIsName, `${at}: the end of "${line.text}" is the name and no other control`).toBe(true)
        }
        expect(read.nameFont, `${at}: the name's size`).toBeGreaterThanOrEqual(15)
        expect(read.markSize, `${at}: the rook mark's size`).toBeGreaterThanOrEqual(20)
        expect(read.doc[0], `${at}: sideways scroll`).toBeLessThanOrEqual(read.doc[1])
      }
    })
  }
}
