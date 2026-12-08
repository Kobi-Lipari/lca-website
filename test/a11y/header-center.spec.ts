// test/a11y/header-center.spec.ts
//
// The new desktop header's row puts the sections at the bar's center (decision 121): the logo at the left, the
// account at the right, and the center of the sections the center of the bar at 1024, 1280 and 1440 pixels, for
// someone signed out and someone signed in, in one row with nothing past it. On a11y-on only, as the new header
// comes with the chrome.
import type { Page, TestInfo } from '@playwright/test'
import { SITE, myLcaControl, onlyNew, siteHeader } from './chrome'
import { expect, test } from './support'
import { signInAs, waitForMemberAnswers } from './signedIn'
import { navPersona } from '../unit/fixtures/navPersonas'

const DESKTOP = [1024, 1280, 1440] as const
const ON = 'a11y-on'

function only(testInfo: TestInfo, project: string, why: string) {
  test.skip(testInfo.project.name !== project, why)
}

const frames = (page: Page) =>
  page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))

for (const width of DESKTOP) {
  test(`a11y-on at ${width} by 800, signed out and signed in: the sections sit at the bar's center, the logo at the left and the account at the right, nothing wrapping (decision 121)`, async ({ page, external, baseURL }, testInfo) => {
    only(testInfo, ON, 'the new header comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'header', [width], 'the new header\'s centered sections')
    await page.setViewportSize({ width, height: 800 })
    for (const person of [navPersona('signed-out'), navPersona('active-member')]) {
      const visit = person.user ? await signInAs(page, person, baseURL!) : null
      await page.goto('/')
      await expect(siteHeader(page)).toBeVisible()
      if (visit) {
        await expect(myLcaControl(page), visit.notRead).toBeVisible()
        await waitForMemberAnswers(visit)
      }
      await page.evaluate(() => document.fonts.ready)
      await frames(page)
      const drawn = await page.evaluate((site) => {
        const header = document.querySelector(site.header)!
        const row = header.querySelector('[data-slot="site-header-row"]') as HTMLElement
        const rect = (el: Element) => el.getBoundingClientRect()
        const style = getComputedStyle(row)
        const inner = { left: rect(row).left + parseFloat(style.paddingLeft), right: rect(row).right - parseFloat(style.paddingRight) }
        const nav = rect(header.querySelector('[data-slot="site-header-sections"]')!)
        const brand = rect(header.querySelector('[data-slot="site-header-brand"]')!)
        const account = rect(row.lastElementChild!)
        return {
          navCenter: (nav.left + nav.right) / 2, barCenter: (inner.left + inner.right) / 2,
          brandLeft: brand.left - inner.left, accountRight: inner.right - account.right,
          ordered: brand.right <= nav.left && nav.right <= account.left,
          height: rect(header).height, scrollOver: header.scrollWidth - header.clientWidth,
        }
      }, SITE)
      const who = `${width} ${person.title}`
      expect(Math.abs(drawn.navCenter - drawn.barCenter), `${who}: the sections' center is the bar's`).toBeLessThanOrEqual(1)
      expect(drawn.brandLeft, `${who}: the logo at the left`).toBeLessThanOrEqual(1)
      expect(drawn.accountRight, `${who}: the account at the right`).toBeLessThanOrEqual(1)
      expect(drawn.ordered, `${who}: logo, sections and account in that order, none over another`).toBe(true)
      expect([drawn.height, drawn.scrollOver], `${who}: one row, nothing past it`).toEqual([64, 0])
    }
    expect(external).toEqual([])
  })
}

