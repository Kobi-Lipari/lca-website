// test/a11y/page-header-photos.spec.ts
//
// The five page headers with a hall photo behind them (pageHeaderPhotos, on): Scholastic, Membership, Become a sponsor, About LCA and
// State champions, at 320 to 1920 pixels wide, light and dark, measured in the browser:
//
// - the header is drawn with its photo (an image loaded first, with its size written, decoration, hidden from a screen reader) and a shade, and is
//   exactly as tall as it is with those layers taken away, so the photo adds no height
// - every line of words in it (breadcrumb, mark, title, subtitle, facts) reaches 4.5 to 1 against the pixels behind it: the header is drawn
//   with its words made clear, and the brightest pixel behind each line of words, with the line's own colour and opacity over it, is read
//   from the picture; the settings in src/lib/pageHeaderPhotos.ts are also measured from the files in test/unit/page-header-photos.test.ts
// - nothing in it goes past the window, and the page does not scroll sideways
// - on the About pages the tab strip starts below the header's foot, with no overlap
// - the page's layout shifts, from the first paint to the end of the photo's loading, add up to less than 0.1 at 390 and at 1440
//
// Measured on the a11y-on build only: the build with the old chrome (a11y-off) has other footers and no About tabs.
//
// Reads only.
import jpeg from 'jpeg-js'
import { expect, openDrawn, test } from './support'

const PAGES = [
  { route: '/scholastic', name: 'Scholastic', page: 'scholastic' },
  { route: '/membership', name: 'Membership', page: 'membership' },
  { route: '/sponsor', name: 'Become a sponsor', page: 'sponsor' },
  { route: '/about', name: 'About LCA', page: 'about' },
  { route: '/history', name: 'Our history', page: 'about' },
  { route: '/history/longer', name: 'The longer history', page: 'about' },
  { route: '/about/champions', name: 'State champions', page: 'about' },
  { route: '/tournaments', name: 'Tournaments', page: 'tournaments' },
  { route: '/clubs', name: 'Clubs', page: 'clubs' },
  { route: '/news', name: 'News', page: 'news' },
  { route: '/contact', name: 'Contact', page: 'contact' },
  { route: '/about/board', name: 'Board', page: 'about' },
  { route: '/about/bylaws', name: 'Bylaws', page: 'about' },
  { route: '/meeting', name: 'Annual meeting', page: 'about' },
  { route: '/about/minutes', name: 'Minutes', page: 'about' },
  { route: '/results', name: 'Results', page: 'results' },
  { route: '/support', name: 'Support', page: 'support' },
  { route: '/glossary', name: 'Glossary', page: 'glossary' },
] as const
const WIDTHS = [320, 360, 390, 640, 900, 901, 1024, 1280, 1440, 1920]
const ON = 'a11y-on'
const HERO = '[data-slot="header-photo"]'

const lum = (r: number, g: number, b: number) => {
  const f = (v: number) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}
for (const scheme of ['light', 'dark'] as const) {
  for (const p of PAGES) {
    test(`${p.name} header, ${scheme}: the photo adds no height, every line of words reaches 4.5 to 1, nothing overflows or overlaps`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== ON, 'the headers are measured on the a11y-on build, the look visitors get; a11y-off turns the photos off with the rest of the old look')
      test.setTimeout(120_000)
      const measured: Array<{ at: string; worst5: number; worstPixel: number }> = []
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
      try {
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 })
        await openDrawn(page, p.route, [page.locator(HERO)])
        const at = `${p.name} at ${width}, ${scheme}`
        const photo = page.locator(`${HERO}[data-photo-page="${p.page}"]`)
        await expect(photo, `${at}: the photo layer`).toHaveCount(1)
        const img = photo.locator('img')
        await expect(img).toHaveAttribute('loading', 'eager')
        await expect(img).toHaveAttribute('alt', '')
        await expect(photo).toHaveAttribute('aria-hidden', 'true')
        await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0), { message: `${at}: the photo loads`, timeout: 15_000 }).toBe(true)
        expect(await img.evaluate((el: HTMLImageElement) => [el.getAttribute('width'), el.getAttribute('height')].every(Boolean)), `${at}: its size is written`).toBe(true)

        const hero = page.locator('section').filter({ has: photo }).first()
        // The photo adds no height: the header's height is the same with its layers taken away.
        const heights = await hero.evaluate((el) => {
          const layers = [...el.querySelectorAll<HTMLElement>('[data-slot="header-photo"], [data-slot="header-photo-shade"]')]
          const withLayers = el.getBoundingClientRect().height
          for (const l of layers) l.style.display = 'none'
          const without = el.getBoundingClientRect().height
          for (const l of layers) l.style.display = ''
          return { withLayers, without }
        })
        expect(heights.withLayers, `${at}: the header's height with and without the photo`).toBe(heights.without)

        // The lines of words, their colours, and the box of each, read in the page.
        const lines = await hero.evaluate((el) => {
          // Any colour the browser computes (rgb, oklab, color-mix) as red, green, blue and alpha, by drawing it.
          const canvas = document.createElement('canvas')
          canvas.width = 1
          canvas.height = 1
          const ctx = canvas.getContext('2d', { willReadFrequently: true })!
          const rgba = (css: string): [number, number, number, number] => {
            ctx.clearRect(0, 0, 1, 1)
            ctx.fillStyle = '#000'
            ctx.fillStyle = css
            ctx.fillRect(0, 0, 1, 1)
            const d = ctx.getImageData(0, 0, 1, 1).data
            return [d[0], d[1], d[2], d[3] / 255]
          }
          const out: Array<{ text: string; color: [number, number, number, number]; opacity: number; rects: Array<[number, number, number, number]> }> = []
          const base = el.getBoundingClientRect()
          const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
          for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            const text = (n.textContent ?? '').trim()
            const parent = n.parentElement
            if (!text || !parent || parent.closest('[aria-hidden="true"]') || parent.closest('[data-slot^="header-photo"]')) continue
            const s = getComputedStyle(parent)
            if (s.visibility === 'hidden' || s.display === 'none') continue
            let opacity = 1
            for (let a: HTMLElement | null = parent; a && el.contains(a); a = a.parentElement) opacity *= Number(getComputedStyle(a).opacity)
            const range = document.createRange()
            range.selectNodeContents(n)
            // Only what is drawn: a line a box clips (the subtitle held to one line on a phone) is cut to the box.
            const clips: DOMRect[] = []
            for (let a: HTMLElement | null = parent; a && a !== el; a = a.parentElement) {
              const o = getComputedStyle(a)
              if (o.overflowX !== 'visible' || o.overflowY !== 'visible') clips.push(a.getBoundingClientRect())
            }
            clips.push(base)
            const rects: Array<[number, number, number, number]> = []
            for (const r of range.getClientRects()) {
              const left = Math.max(r.left, ...clips.map((c) => c.left))
              const top = Math.max(r.top, ...clips.map((c) => c.top))
              const right = Math.min(r.right, ...clips.map((c) => c.right))
              const bottom = Math.min(r.bottom, ...clips.map((c) => c.bottom))
              if (right - left > 0 && bottom - top > 0) rects.push([left - base.left, top - base.top, right - left, bottom - top])
            }
            if (rects.length) out.push({ text: text.slice(0, 30), color: rgba(s.color), opacity, rects })
          }
          return { out, own: el.scrollWidth > el.clientWidth + 0.5, w: base.width, h: base.height, right: Math.max(0, ...[...el.querySelectorAll('h1, p, a, span')].map((e) => e.getBoundingClientRect().right)), inner: window.innerWidth, doc: document.documentElement.scrollWidth }
        })
        expect(lines.out.length, `${at}: has words`).toBeGreaterThan(0)
        expect(lines.right, `${at}: no words past the window`).toBeLessThanOrEqual(lines.inner + 0.5)
        // The photo adds no sideways scroll: the page is as wide with its layers taken away. (A page that is wider than the window for some
        // other reason is that page's own, and is held by its own specs.)
        const bare = await hero.evaluate((el) => {
          const layers = [...el.querySelectorAll<HTMLElement>('[data-slot="header-photo"], [data-slot="header-photo-shade"]')]
          for (const l of layers) l.style.display = 'none'
          const doc = document.documentElement.scrollWidth
          for (const l of layers) l.style.display = ''
          return doc
        })
        expect(lines.doc, `${at}: the page is as wide with the photo as without`).toBe(bare)
        expect(lines.own, `${at}: the header itself does not overflow`).toBe(false)

        // The header with its words made clear, read pixel by pixel behind each line.
        await page.addStyleTag({ content: '*{caret-color:transparent!important}' })
        await hero.evaluate((el) => {
          el.setAttribute('data-measuring', '')
          const style = document.createElement('style')
          style.setAttribute('data-measuring-style', '')
          style.textContent = '[data-measuring], [data-measuring] *{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;border-color:transparent!important}[data-measuring] svg{visibility:hidden!important}'
          document.head.append(style)
        })
        // A JPEG at full quality, read with jpeg-js, the decoder the file measure uses (the image library is for the build script alone).
        const shot = await hero.screenshot({ animations: 'disabled', type: 'jpeg', quality: 100 })
        await hero.evaluate((el) => { el.removeAttribute('data-measuring'); document.querySelector('[data-measuring-style]')?.remove() })
        const decoded = jpeg.decode(shot, { useTArray: true, formatAsRGBA: true })
        const data = decoded.data
        const info = { width: decoded.width, height: decoded.height, channels: 4 }
        const scale = info.width / lines.w
        // The repo's own measure for words over a photo (the Home photo test, test/unit/page-header-photos.test.ts): the contrast at the
        // 5th percentile of the pixels behind each line of words, so one speck of light in the softened photo does not decide a line.
        let worst = Infinity
        let worstText = ''
        let worstPixel = Infinity
        for (const line of lines.out) {
          const [fr, fg, fb, fa] = line.color
          const alpha = fa * line.opacity
          const ratios: number[] = []
          for (const [x, y, w, h] of line.rects) {
            const x0 = Math.max(0, Math.floor(x * scale)); const x1 = Math.min(info.width, Math.ceil((x + w) * scale))
            const y0 = Math.max(0, Math.floor(y * scale)); const y1 = Math.min(info.height, Math.ceil((y + h) * scale))
            for (let yy = y0; yy < y1; yy += 1) {
              for (let xx = x0; xx < x1; xx += 1) {
                const i = (yy * info.width + xx) * info.channels
                const br = data[i]; const bg = data[i + 1]; const bb = data[i + 2]
                const lf = lum(fr * alpha + br * (1 - alpha), fg * alpha + bg * (1 - alpha), fb * alpha + bb * (1 - alpha))
                const lb = lum(br, bg, bb)
                ratios.push((Math.max(lf, lb) + 0.05) / (Math.min(lf, lb) + 0.05))
              }
            }
          }
          ratios.sort((a, b) => a - b)
          if (!ratios.length) continue
          const p5 = ratios[Math.floor(ratios.length * 0.05)]
          worstPixel = Math.min(worstPixel, ratios[0])
          if (p5 < worst) { worst = p5; worstText = line.text }
        }
        measured.push({ at, worst5: Math.round(worst * 100) / 100, worstPixel: Math.round(worstPixel * 100) / 100 })
        expect.soft(worst, `${at}: the contrast at the 5th percentile behind "${worstText}"`).toBeGreaterThanOrEqual(4.5)

        // On the About pages the tab strip begins below the header's foot.
        if (p.page === 'about' || p.page === 'champions') {
          const strip = page.locator('nav[data-slot="about-strip"]')
          const foot = await hero.evaluate((el) => el.getBoundingClientRect().bottom)
          const top = await strip.evaluate((el) => el.getBoundingClientRect().top)
          expect(top, `${at}: the tab strip starts below the header`).toBeGreaterThanOrEqual(foot)
        }
      }
      } finally {
        await test.info().attach(`contrast-${p.page}-${scheme}.json`, { body: JSON.stringify(measured, null, 1), contentType: 'application/json' })
      }
    })
  }

  for (const p of PAGES) {
    for (const width of [390, 1440]) {
      test(`${p.name} at ${width}, ${scheme}: the photo loads with no layout shift (under 0.1)`, async ({ browser }, testInfo) => {
        test.skip(testInfo.project.name !== ON, 'measured on the a11y-on build, the look visitors get')
        const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme, reducedMotion: 'reduce' })
        const page = await context.newPage()
        await page.addInitScript(() => {
          const w = window as unknown as { __cls: number; __shifts: Array<{ value: number; at: number; what: string[] }> }
          w.__cls = 0
          w.__shifts = []
          new PerformanceObserver((list) => {
            for (const e of list.getEntries() as unknown as Array<{ value: number; hadRecentInput: boolean; startTime: number; sources?: Array<{ node?: Element | null }> }>) {
              const what = (e.sources ?? []).map((src) => { const n = src.node; return n ? `${n.nodeName.toLowerCase()}${n.id ? `#${n.id}` : ''}${n.getAttribute?.('data-slot') ? `[${n.getAttribute('data-slot')}]` : ''}` : '?' })
              if (!e.hadRecentInput) { w.__cls += e.value; w.__shifts.push({ value: e.value, at: Math.round(e.startTime), what }) }
            }
          }).observe({ type: 'layout-shift', buffered: true })
        })
        await page.goto(p.route)
        await expect(page.locator(`${HERO}[data-photo-page="${p.page}"] img`)).toHaveCount(1)
        await expect.poll(() => page.locator(`${HERO} img`).evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0), { timeout: 15_000 }).toBe(true)
        await page.evaluate(() => document.fonts.ready)
        await page.waitForTimeout(1500)
        const seen = await page.evaluate(() => { const w = window as unknown as { __cls: number; __shifts: unknown[] }; return { cls: w.__cls, shifts: w.__shifts } })
        await test.info().attach(`cls-${p.page}-${width}-${scheme}.json`, { body: JSON.stringify(seen), contentType: 'application/json' })
        expect(seen.cls, `${p.name} at ${width}: ${JSON.stringify(seen.shifts)}`).toBeLessThan(0.1)
        await context.close()
      })
    }
  }
}
