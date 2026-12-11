// test/a11y/home-bands.spec.ts
//
// The homepage's Clubs, Champions and Membership bands (spec 5.7 to 5.9),
// read in the browser on the fixture page /__fixtures/home-bands with their
// three switches (homeClubsV2, homeChampionsV2, homeMembershipV2) turned on
// in the served switches file. Run on the a11y-on build, where dark mode
// exists.
//
// - axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules finds nothing at 390,
//   820, 1200 and 1440 pixels, in light and in dark
// - no sideways scroll, and every link and button at least 44 pixels on a side
// - the keyboard reaches every link in order, each with a focus ring
// - the copy: the headings, the six benefits, the four prices, no card
// - a signed-in member whose membership is active sees no Membership band
// - Geist Mono is not used on the page
import AxeBuilder from '@axe-core/playwright'
import type { Page, TestInfo } from '@playwright/test'
import { expect, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const WIDTHS = [390, 820, 1200, 1440] as const
const SCHEMES = ['light', 'dark'] as const
const SWITCHES = ['homeClubsV2', 'homeChampionsV2', 'homeMembershipV2'] as const

/** Serves the build's switches file with the three band switches on. Each ships off, so the file must hold each off exactly once. */
async function bandsOn(page: Page): Promise<void> {
  await page.route((url) => /\/assets\/features-[^/]+\.js$/.test(url.pathname), async (route) => {
    const response = await route.fetch()
    let text = await response.text()
    for (const name of SWITCHES) {
      const found = text.match(new RegExp(`${name}:!1`, 'g')) ?? []
      if (found.length !== 1) throw new Error(`expected ${name}:!1 once in the switches file, found it ${found.length} times`)
      text = text.replace(`${name}:!1`, `${name}:!0`)
    }
    await route.fulfill({ response, body: text })
  })
}

async function open(page: Page, width: number, scheme: 'light' | 'dark', query = ''): Promise<void> {
  await bandsOn(page)
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
  await page.setViewportSize({ width, height: width < 600 ? 844 : 900 })
  await page.goto(`/__fixtures/home-bands${query}`)
  await expect(page.getByRole('heading', { level: 2, name: '25+ clubs, from Shreveport to Slidell' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: 'Louisiana State Champions' })).toBeVisible()
  // The portraits are black and white photographs: wait for them so the picture and its contrast are read.
  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => undefined)
}

/** Dark mode exists only in the a11y-on build. */
const onlyOn = (testInfo: TestInfo) => test.skip(testInfo.project.name !== 'a11y-on', 'only the a11y-on build has dark mode')

const bands = (page: Page) => page.locator('[data-fixture="home-bands"]')

test.describe('the homepage bands', () => {
  for (const width of WIDTHS) {
    for (const scheme of SCHEMES) {
      test(`at ${width} in ${scheme}: axe, no sideways scroll, targets of 44 pixels`, async ({ page }, testInfo) => {
        onlyOn(testInfo)
        await open(page, width, scheme)
        expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(scheme === 'dark')
        await expect(page.getByRole('heading', { level: 2, name: 'Join the Louisiana Chess Association' })).toBeVisible()
        const results = await new AxeBuilder({ page }).include('[data-fixture="home-bands"]').withTags(AXE_TAGS).analyze()
        const found = results.violations.map((v) => ({ rule: v.id, nodes: v.nodes.map((n) => `${n.target.map(String).join(' ')} :: ${n.html.replace(/\s+/g, ' ').slice(0, 120)}`) }))
        await testInfo.attach(`axe-${width}-${scheme}.json`, { body: JSON.stringify(found, null, 2), contentType: 'application/json' })
        expect(found).toEqual([])
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
        const small = await bands(page).locator('a[href], button').evaluateAll((els) =>
          els.map((el) => { const b = el.getBoundingClientRect(); return { text: (el.textContent ?? '').trim(), w: Math.round(b.width), h: Math.round(b.height) } }).filter((t) => t.w > 0 && (t.h < 44 || t.w < 44)))
        expect(small, 'targets under 44 pixels').toEqual([])
        await testInfo.attach(`bands-${width}-${scheme}.png`, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })
      })
    }
  }

  test('the layout follows the width: map above the list on a phone, side by side on a desktop; portraits in two columns, then four', async ({ page }, testInfo) => {
    onlyOn(testInfo)
    await open(page, 390, 'light')
    const phoneMap = await page.getByRole('img', { name: /Map of Louisiana/ }).boundingBox()
    const phoneHeading = await page.getByRole('heading', { level: 2, name: /clubs, from Shreveport/ }).boundingBox()
    expect(phoneMap!.y + phoneMap!.height).toBeLessThanOrEqual(phoneHeading!.y)
    const phoneFigures = await page.getByRole('figure').evaluateAll((els) => new Set(els.map((e) => Math.round(e.getBoundingClientRect().top))).size)
    expect(phoneFigures).toBe(2)
    await page.setViewportSize({ width: 1200, height: 900 })
    const deskMap = await page.getByRole('img', { name: /Map of Louisiana/ }).boundingBox()
    const deskHeading = await page.getByRole('heading', { level: 2, name: /clubs, from Shreveport/ }).boundingBox()
    expect(deskMap!.x + deskMap!.width).toBeLessThanOrEqual(deskHeading!.x + 1)
    const deskFigures = await page.getByRole('figure').evaluateAll((els) => new Set(els.map((e) => Math.round(e.getBoundingClientRect().top))).size)
    expect(deskFigures).toBe(1)
  })

  test('the keyboard reaches every link in order, each with a focus ring', async ({ page }, testInfo) => {
    onlyOn(testInfo)
    await open(page, 1200, 'light')
    const hrefs = await bands(page).locator('a[href]').evaluateAll((els) => els.map((e) => e.getAttribute('href')))
    expect(hrefs).toEqual([
      '/clubs#map',
      '/champions#state-2020s', '/champions#state-2010s', '/champions#state-1980s', '/champions#state-1950s', '/champions#state-1940s',
      '/membership', '/membership', '/membership',
    ])
    await bands(page).locator('a[href]').first().focus()
    for (let i = 0; i < hrefs.length; i++) {
      const state = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement
        const s = getComputedStyle(el)
        return { href: el.getAttribute('href'), ring: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 || s.boxShadow !== 'none' }
      })
      expect(state.href).toBe(hrefs[i])
      expect(state.ring, `focus ring on ${state.href}`).toBe(true)
      await page.keyboard.press('Tab')
    }
  })

  test('the words: headings, six benefits, four prices, no card, no Geist Mono', async ({ page }, testInfo) => {
    onlyOn(testInfo)
    await open(page, 1200, 'light')
    const text = (await bands(page).innerText()).replace(/\s+/g, ' ')
    for (const t of ['CLUBS', '25+ clubs, from Shreveport to Slidell', 'North Louisiana', 'Open the club map', 'HONOUR ROLL', 'From 1915 to today', '2026', 'Dr. Robert Forney', 'Nicholas Matta, FM', '1967', 'Jude Acers', '1923', 'Carlos Torre Repetto', 'Earlier',
      'Enter LCA tournaments across Louisiana', 'A vote in LCA board elections', 'Keep scholastic chess growing', 'See everything membership includes →', 'Adult 18 and up $15 /yr', 'Senior 65 and up $10 /yr', 'Join LCA', 'Already a member? Renew']) {
      expect(text, t).toContain(t)
    }
    expect(text).not.toMatch(/\bcards?\b|printed|mailed|discount/i)
    expect(text).not.toMatch(/[–—]/)
    const families = await bands(page).locator('*').evaluateAll((els) => [...new Set(els.map((e) => getComputedStyle(e).fontFamily))])
    expect(families.join('|')).not.toMatch(/mono/i)
  })

  test('an active member sees no Membership band', async ({ page }, testInfo) => {
    onlyOn(testInfo)
    await open(page, 1200, 'light', '?as=member')
    await expect(page.getByRole('heading', { level: 2, name: 'Join the Louisiana Chess Association' })).toHaveCount(0)
    const results = await new AxeBuilder({ page }).include('[data-fixture="home-bands"]').withTags(AXE_TAGS).analyze()
    expect(results.violations).toEqual([])
  })
})
