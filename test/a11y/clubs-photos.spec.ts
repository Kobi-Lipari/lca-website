// test/a11y/clubs-photos.spec.ts
//
// A club page with photos (WS09 step 36) in a real browser, on the clubs
// build alone (the a11y-clubs project, whose server answers as with
// CLUB_PAGES_ON set; see test/a11y/global-setup.ts). The fixture club's own
// answer is read from that server and given two photos on its way to the
// page, and each photo's address answers with a picture made in the browser
// for the test, a flat colour, sent a little late so it arrives after the
// page has drawn. At 1,280 by 800 and at 390 by 844:
//
// - the cover is photo 1, with its caption as its alt text, and Photos is
//   drawn with both, every image on the page carrying its width and height;
// - the photos add less than 0.1 of cumulative layout shift, the Core Web
//   Vitals line for a good page: the page is read twice with a buffered
//   layout-shift observer, from the first paint until it has settled, first
//   as the server answers it with no photo and then with the two photos,
//   their pictures arriving late, and the second total may exceed the first
//   by less than 0.1; and no shift moves a photo or the Photos section.
//
// The page shifts on its own as it loads, photos or none: the footer, and on
// a phone the dock and the tab bar, move down once the app's page takes the
// place of the shorter page the server wrote (about 0.53 at 1,280 and 0.78
// at 390 on this build, with no photo). That shift is the club page's own,
// from before this step, and is measured here as the base the photos are
// held against rather than charged to them.
//
// Reads only: nothing here writes to the project's local database.
import type { Page, TestInfo } from '@playwright/test'
import { expect, openDrawn, test } from './support'
import { A11Y_CLUBS_VARIANT } from './global-setup'

const CLUBS = A11Y_CLUBS_VARIANT.name
const SIZES = [{ width: 1280, height: 800 }, { width: 390, height: 844 }] as const
const SLUG = 'fixture-capital-chess-club'
const NAME = 'Fixture Capital Chess Club'

/** Two made up photos: each upload's random id and its caption. */
const PHOTOS = [
  { id: 901, keyId: '3f6c1b2a-4d5e-4f60-8a71-b2c3d4e5f601', caption: 'A made up photo: two players at a board' },
  { id: 902, keyId: '3f6c1b2a-4d5e-4f60-8a71-b2c3d4e5f602', caption: 'A made up photo: the club room before a game' },
] as const

/** How long each picture waits before it is sent, so it arrives after the page has drawn. */
const PICTURE_LATE_MS = 400

function onlyClubs(testInfo: TestInfo) {
  test.skip(testInfo.project.name !== CLUBS, 'the new club pages are drawn on the clubs build alone')
}

/** A flat JPEG of the size given, made in the browser for the test. */
async function madePicture(page: Page, width: number, height: number): Promise<Buffer> {
  const data = await page.evaluate(({ width, height }) => {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return ''
    ctx.fillStyle = '#2e6b4f'
    ctx.fillRect(0, 0, width, height)
    return canvas.toDataURL('image/jpeg', 0.8).split(',')[1] ?? ''
  }, { width, height })
  return Buffer.from(data, 'base64')
}

/** Counts every layout shift from the first paint, as the browser reports them. */
/** One layout shift: how much, when, and what moved. */
interface Shift {
  value: number
  at: number
  moved: string[]
}

function watchShifts() {
  const w = window as unknown as { __shift: number; __shifts: Shift[] }
  w.__shift = 0
  w.__shifts = []
  const name = (node: Node | null) => {
    const el = node instanceof Element ? node : node?.parentElement ?? null
    if (!el) return 'gone'
    const photo = el.closest('#photos') || (el.tagName === 'IMG' && el.closest('main')) ? ' (a photo)' : ''
    return `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${el.getAttribute('data-slot') ? `[${el.getAttribute('data-slot')}]` : ''}${photo}`
  }
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      const shift = entry as unknown as { value: number; hadRecentInput: boolean; startTime: number; sources?: Array<{ node: Node | null }> }
      if (!shift.hadRecentInput) w.__shift += shift.value
      w.__shifts.push({ value: shift.value, at: Math.round(shift.startTime), moved: (shift.sources ?? []).map((s) => name(s.node)) })
    }
  }).observe({ type: 'layout-shift', buffered: true })
}

test.describe('a club page with photos (WS09 step 36)', () => {
  test.use({ reducedMotion: 'reduce' })

  for (const size of SIZES) {
    test(`at ${size.width} by ${size.height}: photo 1 is the cover, Photos draws both with their sizes, and the photos add under 0.1 of layout shift`, async ({ page }, testInfo) => {
      onlyClubs(testInfo)
      await page.setViewportSize(size)
      await page.goto('about:blank')
      const picture = await madePicture(page, 1600, 1200)
      expect(picture.byteLength).toBeGreaterThan(0)
      await page.addInitScript(watchShifts)
      const read = () => page.evaluate(() => {
        const w = window as unknown as { __shift: number; __shifts: Shift[] }
        return { total: w.__shift, shifts: w.__shifts }
      })
      const settle = () => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 1000)))))

      // The page as the server answers it, with no photo: the base.
      await openDrawn(page, `/clubs/${SLUG}`, [page.getByRole('heading', { level: 1, name: NAME })])
      await settle()
      const base = await read()

      await page.route('**/api/clubs/*/page', async (route) => {
        const response = await route.fetch()
        const answer = await response.json() as { club: { id: string }; sections: string[]; photos?: unknown[] }
        const url = (keyId: string) => `/api/clubs/${encodeURIComponent(answer.club.id)}/photos/${keyId}`
        answer.photos = PHOTOS.map((p) => ({ id: p.id, url: url(p.keyId), caption: p.caption }))
        if (!answer.sections.includes('photos')) answer.sections.splice(Math.max(0, answer.sections.indexOf('contact')), 0, 'photos')
        await route.fulfill({ response, json: answer })
      })
      await page.route('**/api/clubs/*/photos/*', async (route) => {
        await new Promise((done) => setTimeout(done, PICTURE_LATE_MS))
        await route.fulfill({ status: 200, contentType: 'image/jpeg', body: picture })
      })

      await openDrawn(page, `/clubs/${SLUG}`, [page.getByRole('heading', { level: 1, name: NAME }), page.getByRole('heading', { level: 2, name: 'Photos' })])

      const cover = page.locator('main img[fetchpriority="high"]')
      await expect(cover).toHaveAttribute('alt', PHOTOS[0].caption)
      await expect(cover).toHaveAttribute('width', '1440')
      await expect(cover).toHaveAttribute('height', '340')
      const gallery = page.locator('#photos img')
      await expect(gallery).toHaveCount(2)
      expect(await gallery.evaluateAll((imgs) => imgs.map((img) => img.getAttribute('alt')))).toEqual(PHOTOS.map((p) => p.caption))

      // The gallery's pictures load lazily: at 390 they sit below the fold, so bring them into view first.
      await gallery.last().scrollIntoViewIfNeeded()
      // Every picture has arrived and been drawn, and the page has had time to settle.
      await page.waitForFunction(() => [...document.querySelectorAll('main img')].every((img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0))
      await settle()

      const unsized = await page.locator('main img').evaluateAll((imgs) => imgs.filter((img) => !img.getAttribute('width') || !img.getAttribute('height')).map((img) => img.getAttribute('src')))
      expect(unsized, 'every image carries its width and height').toEqual([])
      const withPhotos = await read()
      await testInfo.attach(`club-photos-layout-shift-${size.width}.json`, { body: JSON.stringify({ size, base, withPhotos }, null, 2), contentType: 'application/json' })
      expect(withPhotos.shifts.filter((s) => s.moved.some((m) => m.endsWith('(a photo)'))), 'no shift moves a photo').toEqual([])
      expect(withPhotos.total - base.total, `the layout shift the photos add at ${size.width}`).toBeLessThan(0.1)
    })
  }
})
