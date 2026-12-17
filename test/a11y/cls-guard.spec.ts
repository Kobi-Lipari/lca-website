// test/a11y/cls-guard.spec.ts
//
// Layout shift on five pages, read in the browser: the sum of the shifts that
// no click or key caused (the layout-shift entries with hadRecentInput false)
// over the load and three seconds after it must stay under 0.1, the budget of
// docs/redesign/REDESIGN_SPEC.md section 2.4, on a phone (390 pixels, the
// processor four times slower, Slow 4G: 1.6 Mbit/s down, 150 ms) and on a
// desktop (1350 pixels, no throttling). Each page is read on the build that
// draws it as visitors will see it: "/news" (today's page) and "/champions"
// on a11y-on, "/" on a11y-home (the build with the new home page's switches),
// "/clubs" and a club's own page on a11y-clubs and the new "/news" feed on a11y-news. The pages read the local
// database and the build's own files; the support page refuses every other
// host, so nothing leaves the machine. Set CLS_REPORT=1 to print each number.
//
// Reads only.
import type { Page } from '@playwright/test'
import { expect, test } from './support'

/** A club's own page on the clubs build, where the local database holds the fixture clubs of scripts/seed/fixtures.sql. */
const CLUB_PAGE = '/clubs/fixture-capital-chess-club'

const PAGES_FOR_PROJECT: Record<string, readonly string[]> = {
  'a11y-home': ['/'],
  'a11y-clubs': ['/clubs', CLUB_PAGE],
  'a11y-news': ['/news'],
  'a11y-on': ['/news', '/champions'],
}

const PROFILES = [
  { name: 'phone', width: 390, height: 844, throttle: true },
  { name: 'desktop', width: 1350, height: 800, throttle: false },
] as const

/** The most layout shift a page may show. */
export const CLS_LIMIT = 0.1

async function throttle(page: Page): Promise<void> {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 })
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
}

async function measure(page: Page, route: string): Promise<number> {
  await page.addInitScript(() => {
    const w = window as unknown as { __cls: number; __shifts: string[] }
    w.__cls = 0
    w.__shifts = []
    type Shift = { value: number; hadRecentInput: boolean; startTime: number; sources: { node?: Element }[] }
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as unknown as Shift[]) {
        if (e.hadRecentInput) continue
        w.__cls += e.value
        const names = e.sources.map((s) => (s.node instanceof Element ? `${s.node.tagName.toLowerCase()}${s.node.id ? `#${s.node.id}` : ''}.${String(s.node.getAttribute('class') ?? '').split(' ')[0]}` : '?'))
        w.__shifts.push(`${Math.round(e.startTime)} ms ${e.value.toFixed(4)} ${names.join(', ')}`)
      }
    }).observe({ type: 'layout-shift', buffered: true })
  })
  await page.goto(route)
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible({ timeout: 30_000 })
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => undefined)
  await page.waitForTimeout(3000)
  if (process.env.CLS_REPORT) console.log((await page.evaluate(() => (window as unknown as { __shifts: string[] }).__shifts)).join('\n'))
  return page.evaluate(() => (window as unknown as { __cls: number }).__cls)
}

test.describe('layout shift stays under the budget', () => {
  for (const route of ['/', '/clubs', CLUB_PAGE, '/news', '/champions']) for (const profile of PROFILES) {
    test(`${route} on a ${profile.name}: no more than ${CLS_LIMIT}`, async ({ page }, testInfo) => {
      test.skip(!(PAGES_FOR_PROJECT[testInfo.project.name] ?? []).includes(route), 'this build does not own this page')
      await page.setViewportSize({ width: profile.width, height: profile.height })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      if (profile.throttle) await throttle(page)
      const cls = await measure(page, route)
      if (process.env.CLS_REPORT) console.log(`CLS ${route} ${profile.name}: ${cls.toFixed(4)}`)
      expect(cls).toBeLessThan(CLS_LIMIT)
    })
  }
})
