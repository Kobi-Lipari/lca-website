// Only for this draft: first load with lazyAuth off and on, taken in turns on the draft's own preview. To be taken out.
import { expect, test } from '@playwright/test'
const BASE = 'https://eefe0bc6.lca-website.pages.dev'
const PAGES = ['/', '/tournaments', '/membership']
const RUNS = 5
const median = (n: number[]) => [...n].sort((a, b) => a - b)[Math.floor(n.length / 2)]
test('speed', async ({ browser }, info) => {
  test.skip(info.project.name !== 'a11y-follows')
  test.setTimeout(900_000)
  for (const path of PAGES) {
    const got: Record<'off' | 'on', Array<Record<string, number>>> = { off: [], on: [] }
    for (let run = 0; run < RUNS; run++) {
      for (const mode of run % 2 ? (['on', 'off'] as const) : (['off', 'on'] as const)) {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
        const page = await context.newPage()
        await page.addInitScript((on) => {
          localStorage.setItem('try-flags', JSON.stringify({ lazyAuth: on }))
          const w = window as unknown as { __m: Record<string, number> }
          w.__m = { lcp: 0, root: 0, join: 0 }
          new PerformanceObserver((l) => { for (const e of l.getEntries()) w.__m.lcp = e.startTime }).observe({ type: 'largest-contentful-paint', buffered: true })
          new MutationObserver(() => {
            if (!w.__m.root && document.querySelector('#root > *')) w.__m.root = performance.now()
            if (!w.__m.join && [...document.querySelectorAll('a[href="/membership"]')].some((a) => a.closest('header') && a.textContent?.trim() === 'Join LCA')) w.__m.join = performance.now()
          }).observe(document, { childList: true, subtree: true })
        }, mode === 'on')
        const cdp = await context.newCDPSession(page)
        await cdp.send('Network.enable')
        await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 })
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
        await page.goto(BASE + path, { waitUntil: 'load' })
        await page.waitForTimeout(2500)
        got[mode].push(await page.evaluate(() => {
          const m = (window as unknown as { __m: Record<string, number> }).__m
          const files = performance.getEntriesByType('resource') as PerformanceResourceTiming[]
          const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming
          const lib = files.find((f) => /\/supabase-[^/]+\.js/.test(f.name))
          const before = files.filter((f) => f.responseEnd <= m.lcp)
          return { fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0, lcp: m.lcp, root: m.root, joinButton: m.join, load: nav.loadEventEnd, libraryAsked: lib?.startTime ?? -1, libraryKB: (lib?.transferSize ?? 0) / 1000, kbBeforeLcp: before.reduce((a, f) => a + f.transferSize, 0) / 1000 }
        }))
        await context.close()
      }
    }
    for (const mode of ['off', 'on'] as const) {
      const keys = Object.keys(got[mode][0])
      console.log(`SPEED ${path} lazyAuth ${mode}: ` + keys.map((k) => `${k} ${Math.round(median(got[mode].map((r) => r[k])))} [${Math.round(Math.min(...got[mode].map((r) => r[k])))}-${Math.round(Math.max(...got[mode].map((r) => r[k])))}]`).join(', '))
    }
  }
  expect(true).toBe(true)
})
