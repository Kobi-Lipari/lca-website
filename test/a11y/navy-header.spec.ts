// test/a11y/navy-header.spec.ts
//
// The navy header's row of sections, in a browser (W01). The a11y-navy build is the a11y-on
// build's switches with navyFamily, the header and footer family the app ships, since the other builds read
// today's header with navyFamily off. At 1024, 1280 and 1440, on four inner pages:
//
// - no two visible links or buttons of the header have boxes that overlap, so no control sits under another (About's
//   button was under Search's before);
// - About's arrow is drawn inside its button, and at least 12 pixels lie between the end of About and the start of
//   Search;
// - the champions link reads Champions in the bar and is still named State champions to a screen reader, and the
//   page's own headings, footer and menus keep State champions;
// - the row has no sideways scroll.
//
// Reads only.
import type { Locator } from '@playwright/test'
import { siteFooter } from './chrome'
import { expect, test } from './support'
import { A11Y_NAVY_VARIANT } from './global-setup'

/** Whether the navy build has headerNoChampions on (the build's own list of switches says so): the bar then has no Champions link (navy-header-no-champions.spec.ts). */
const NO_CHAMPIONS = A11Y_NAVY_VARIANT.flags.split(',').includes('headerNoChampions')

const WIDTHS = [1024, 1280, 1440] as const
const PAGES = ['/clubs', '/tournaments', '/scholastic', '/contact'] as const
const MIN_GAP = 12

interface Box {
  name: string
  left: number
  right: number
  top: number
  bottom: number
}

/** The boxes of the header's visible links and buttons. */
async function boxes(header: Locator): Promise<Box[]> {
  return header.locator('a, button').evaluateAll((els) =>
    els
      .map((el) => {
        const r = el.getBoundingClientRect()
        const style = getComputedStyle(el)
        const name = (el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim()
        return { name, left: r.left, right: r.right, top: r.top, bottom: r.bottom, visible: r.width > 0 && r.height > 0 && style.visibility !== 'hidden' && style.display !== 'none' }
      })
      .filter((box) => box.visible),
  )
}

/**
 * Waits until the header has stopped moving. The row's widths follow the fonts: the page first draws in a fallback face
 * and moves when the association's own face arrives (the name can even hide or come back), and a check that measured
 * or pressed in between would read a row that is no longer there. The header counts as still when its links' boxes are
 * the same in ten reads, 100 ms apart, taken after the fonts the page asked for have loaded.
 */
async function settled(page: import('@playwright/test').Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready)
  let last = ''
  let same = 0
  await expect
    .poll(
      async () => {
        const now = await page.evaluate(() =>
          [...document.querySelectorAll('[data-slot="family-header"] a, [data-slot="family-header"] button')]
            .map((el) => {
              const r = el.getBoundingClientRect()
              return `${Math.round(r.left * 10)}:${Math.round(r.right * 10)}`
            })
            .join(','),
        )
        same = now === last ? same + 1 : 0
        last = now
        return same
      },
      { message: 'the header stops moving', intervals: [100], timeout: 15_000 },
    )
    .toBeGreaterThanOrEqual(10)
}

for (const width of WIDTHS) {
  for (const path of PAGES) {
    test(`the header's controls overlap nowhere at ${width} on ${path}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 })
      await page.goto(path)
      const header = page.locator('[data-slot="family-header"]')
      await expect(header).toBeVisible()
      await expect(header.getByRole('button', { name: 'About' })).toBeVisible()
      await settled(page)
      const all = await boxes(header)
      expect(all.length).toBeGreaterThanOrEqual(8)
      for (let i = 0; i < all.length; i++) {
        for (let j = i + 1; j < all.length; j++) {
          const a = all[i]
          const b = all[j]
          const across = Math.min(a.right, b.right) - Math.max(a.left, b.left)
          const down = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
          expect(across > 0 && down > 0, `"${a.name}" (${Math.round(a.left)} to ${Math.round(a.right)}) and "${b.name}" (${Math.round(b.left)} to ${Math.round(b.right)}) overlap`).toBe(false)
        }
      }
      // The row does not scroll sideways, and the page does not either.
      const scrolls = await page.evaluate(() => {
        const row = document.querySelector('[data-slot="family-row"]') as HTMLElement
        return { row: row.scrollWidth - row.clientWidth, page: document.documentElement.scrollWidth - document.documentElement.clientWidth }
      })
      expect(scrolls.row).toBeLessThanOrEqual(0)
      expect(scrolls.page).toBeLessThanOrEqual(0)
    })
  }

  test(`About's arrow is drawn and Search is at least ${MIN_GAP} pixels after it at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/clubs')
    const header = page.locator('[data-slot="family-header"]')
    const about = header.getByRole('button', { name: 'About' })
    const search = header.locator('[data-slot="search-button"]')
    await expect(about).toBeVisible()
    await expect(search).toBeVisible()
    const arrow = about.locator('svg')
    await expect(arrow).toBeVisible()
    // The row has its final widths, and every box is read in one pass.
    await settled(page)
    const [a, arrowBox, s] = await page.evaluate(() => {
      const header = document.querySelector('[data-slot="family-header"]')!
      const read = (el: Element) => {
        const r = el.getBoundingClientRect()
        return { x: r.x, y: r.y, width: r.width, height: r.height }
      }
      const button = [...header.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'About')!
      return [read(button), read(button.querySelector('svg')!), read(header.querySelector('[data-slot="search-button"]')!)]
    })
    // The arrow is inside the button's box, and the button ends well before Search begins.
    expect(arrowBox.x).toBeGreaterThanOrEqual(a.x)
    expect(arrowBox.x + arrowBox.width).toBeLessThanOrEqual(a.x + a.width + 0.5)
    expect(s.x - (a.x + a.width)).toBeGreaterThanOrEqual(MIN_GAP)
    // And Search's tap area never reaches the arrow: a press on the arrow's middle opens About's menu, not Search.
    await arrow.click()
    await expect(page.locator('[data-slot="about-menu"]')).toBeVisible()
    await expect(page.getByRole('dialog', { name: 'Search' })).toHaveCount(0)
  })
}

test('the champions link reads Champions in the bar and is named State champions', async ({ page }) => {
  test.skip(NO_CHAMPIONS, 'the navy build has headerNoChampions on, so the bar has no champions link')
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/clubs')
  const header = page.locator('[data-slot="family-header"]')
  const link = header.getByRole('link', { name: 'State champions' })
  await expect(link).toHaveText('Champions')
  await expect(link).toHaveAttribute('href', /champions$/)
  // The footer keeps the page's name.
  await expect(siteFooter(page).getByRole('link', { name: 'State champions' })).toBeVisible()
  // The page keeps it too.
  await page.goto('/champions')
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/State champions/i)
  await expect(header.getByRole('link', { name: 'State champions' })).toHaveAttribute('aria-current', 'page')
})

test('the About menu keeps Governance first, opening the board page, and holds Become a sponsor under Donate', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/clubs')
  await page.locator('[data-slot="family-header"]').getByRole('button', { name: 'About' }).click()
  const menu = page.locator('[data-slot="about-menu"]')
  await expect(menu).toBeVisible()
  const rows = menu.locator('a, button')
  await expect(rows.first()).toHaveText('Governance')
  // This build has newAbout on, so the board page is the About page's tab.
  await expect(rows.first()).toHaveAttribute('href', '/about/board')
  const words = await rows.allTextContents()
  expect(words.indexOf('Become a sponsor')).toBe(words.indexOf('Donate') + 1)
  await menu.getByRole('link', { name: 'Become a sponsor' }).click()
  await expect(page).toHaveURL(/\/sponsor$/)
})

test('the footer\'s Play column holds Run a tournament', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/clubs')
  const play = page.locator('[data-slot="footer-column"]').first()
  await expect(play.getByRole('link', { name: 'Run a tournament' })).toHaveAttribute('href', '/run-a-tournament')
})
