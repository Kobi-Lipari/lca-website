// A throwaway probe: the header at a 24 pixel default font, 1024 to 1100 wide, signed in and out, on both builds.
import { siteHeader } from './chrome'
import { test } from './support'
import { signInAs, waitForMemberAnswers } from './signedIn'
import { navPersona } from '../unit/fixtures/navPersonas'

const WIDTHS = [1024, 1040, 1060, 1080, 1098, 1100, 1113, 1140, 1160, 1200]

for (const who of ['signed-out', 'active-member', 'admin'] as const) {
  test(`probe: header at 24 pixels, ${who}`, async ({ page, baseURL }, testInfo) => {
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Page.setFontSizes', { fontSizes: { standard: 24 } })
    const visit = who === 'signed-out' ? null : await signInAs(page, navPersona(who), baseURL!)
    const rows: unknown[] = []
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/about')
      if (visit) await waitForMemberAnswers(visit)
      await siteHeader(page).waitFor()
      await page.waitForTimeout(400)
      rows.push(
        await page.evaluate((w) => {
          const root = document.documentElement
          const header = document.querySelector('header')!
          const parts = [...header.querySelectorAll('a, button')]
            .filter((el) => el.getClientRects().length > 0)
            .map((el) => ({ words: (el.textContent ?? '').trim().slice(0, 24) || el.getAttribute('aria-label'), right: Math.round(el.getBoundingClientRect().right) }))
          const widest = parts.reduce((a, b) => (b.right > a.right ? b : a), parts[0])
          return {
            window: w,
            rootFont: getComputedStyle(root).fontSize,
            scrollWidth: root.scrollWidth,
            clientWidth: root.clientWidth,
            headerScroll: header.scrollWidth,
            past: parts.filter((p) => p.right > root.clientWidth),
            widest,
          }
        }, width),
      )
    }
    await testInfo.attach('probe.json', { body: JSON.stringify(rows, null, 2), contentType: 'application/json' })
    console.log(`${testInfo.project.name} ${who}\n${rows.map((r) => JSON.stringify(r)).join('\n')}`)
  })
}
