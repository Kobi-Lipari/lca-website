// test/a11y/masthead-hit-areas.spec.ts
//
// The tucked masthead's controls are big enough to press, read in the browser on the a11y-masthead build.
//
// At 360, 390, 601, 820, 901, 1024, 1200 and 1440 pixels, every link and button in the masthead (the name, Search,
// Log in, Donate, each of the ruled line's sections and Join, and on the phone Search and Join) has a hit area of at
// least 44 by 44 pixels: a box 44 pixels each way, centred on the control (or the control's own box where that is
// larger), answers every one of nine points inside it (the corner ones 3 pixels in, clear of the rounded corners) with that control and nothing else. The hit area may be the
// control's own box or its ::after drawn out past the text, so this reads what a finger or a pointer reaches, not
// the box the text takes. The masthead keeps its height, and a focused control still shows a ring.
//
// Reads only.
import type { Locator, Page } from '@playwright/test'
import { expect, test } from './support'

const WIDTHS = [360, 390, 601, 820, 901, 1024, 1200, 1440] as const
const SIZE = 44
/** The spec's measured heights, and how far the browser's own rounding may move them. */
const HEIGHT = { phone: 82, tablet: 127, desktop: 132 } as const
const SLACK = 3

const form = (width: number) => (width >= 901 ? 'desktop' : width >= 601 ? 'tablet' : 'phone')

async function openHome(page: Page, width: number): Promise<Locator> {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
  await page.setViewportSize({ width, height: width < 600 ? 844 : 900 })
  await page.goto('/')
  const masthead = page.locator('[data-slot="masthead"]')
  await expect(masthead).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  return masthead
}

interface Reach {
  name: string
  width: number
  height: number
  missed: string[]
}

/** For each control, the 44 by 44 box (or its own, where larger) and the points in it the control does not answer. */
async function reach(masthead: Locator, size: number): Promise<Reach[]> {
  return masthead.evaluate((root, min) => {
    const out: { name: string; width: number; height: number; missed: string[] }[] = []
    for (const el of Array.from(root.querySelectorAll<HTMLElement>('a[href], button'))) {
      const r = el.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) continue
      const span = (start: number, length: number): [number, number] => (length >= min ? [start, start + length] : [start + length / 2 - min / 2, start + length / 2 + min / 2])
      const [x0, x1] = span(r.left, r.width)
      const [y0, y1] = span(r.top, r.height)
      const missed: string[] = []
      for (const x of [x0 + 3, (x0 + x1) / 2, x1 - 3]) {
        for (const y of [y0 + 3, (y0 + y1) / 2, y1 - 3]) {
          const hit = document.elementFromPoint(x, y)
          if (!hit || !(hit === el || el.contains(hit))) missed.push(`(${x.toFixed(1)}, ${y.toFixed(1)}) -> ${hit ? hit.tagName.toLowerCase() + ' ' + (hit.textContent ?? '').trim().slice(0, 20) : 'nothing'}`)
        }
      }
      out.push({ name: (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().replace(/\s+/g, ' ') || el.tagName, width: x1 - x0, height: y1 - y0, missed })
    }
    return out
  }, size)
}

for (const width of WIDTHS) {
  const layout = form(width)
  test(`${width} pixels: every control in the ${layout} masthead has a hit area of at least ${SIZE} by ${SIZE}`, async ({ page }) => {
    const masthead = await openHome(page, width)
    await expect(masthead).toHaveAttribute('data-form', layout)
    const box = await masthead.boundingBox()
    expect(Math.abs(box!.height - HEIGHT[layout]), `height ${box!.height}`).toBeLessThanOrEqual(SLACK)
    const found = await reach(masthead, SIZE)
    // The name, Search and Join on the phone; those, Log in and the ruled line's eight on the tablet; Donate too on the desktop.
    expect(found.length).toBeGreaterThanOrEqual(layout === 'phone' ? 3 : layout === 'tablet' ? 11 : 12)
    for (const control of found) {
      expect(control.width, `${control.name} width`).toBeGreaterThanOrEqual(SIZE)
      expect(control.height, `${control.name} height`).toBeGreaterThanOrEqual(SIZE)
      expect(control.missed, `${control.name} at ${width}: points in its ${SIZE} pixel box another element answers`).toEqual([])
    }
  })

  test(`${width} pixels: the controls' hit areas leave the layout's page free of sideways scroll, and a focused control shows a ring`, async ({ page }) => {
    const masthead = await openHome(page, width)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
    const controls = masthead.locator('a[href], button')
    const count = await controls.count()
    for (let i = 0; i < count; i++) {
      const control = controls.nth(i)
      await control.focus()
      const ring = await control.evaluate((node) => {
        const style = getComputedStyle(node)
        const outline = style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0
        const shadow = style.boxShadow !== 'none' && style.boxShadow !== ''
        return outline || shadow || style.textDecorationLine.includes('underline')
      })
      expect(ring, `a ring on control ${i}`).toBe(true)
    }
  })
}
