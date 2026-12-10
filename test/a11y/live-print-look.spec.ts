// test/a11y/live-print-look.spec.ts
//
// WS07 criterion 7 on the a11y-live build: a printed live page takes the base
// light look whatever the screen wears (Night on, or a dark device), and the
// controls (the Aa menu, Refresh, the find box, the Night toggle, Download)
// do not print. The pairings and standings pages are read on a dark device
// with Night on, on the screen and then as paper.
import type { Page } from '@playwright/test'
import { expect, openDrawn, test } from './support'

const LIVE = 'a11y-live'
const ROUTES = ['/tournaments/fx-t-done/pairings', '/tournaments/fx-t-done/standings'] as const

test.use({ colorScheme: 'dark', reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } })

const heading = (page: Page) => page.locator('main').getByRole('heading', { level: 1 }).first()

for (const route of ROUTES) {
  test(`${route}: paper is the light look and prints none of its controls`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== LIVE, 'the live pages are on the a11y-live build only')
    await page.addInitScript(() => { try { window.localStorage.setItem('lca.live.night', 'on') } catch { /* blocked */ } })
    await openDrawn(page, route, [heading(page)])
    const screen = await page.getByTestId('live-frame').evaluate((el) => ({ theme: el.getAttribute('data-theme'), ground: getComputedStyle(el).backgroundColor }))
    expect(screen.theme).toBe('live')
    expect(screen.ground).not.toBe('rgb(255, 255, 255)')

    await page.emulateMedia({ media: 'print' })
    const paper = await page.getByTestId('live-frame').evaluate((el) => {
      const hidden = (selector: string) => [...document.querySelectorAll(selector)].every((n) => getComputedStyle(n).display === 'none')
      return {
        ground: getComputedStyle(el).backgroundColor,
        text: getComputedStyle(el).color,
        menu: hidden('[data-testid="text-size-menu"]'),
        status: hidden('[data-testid="live-status"]'),
      }
    })
    // The live look's colours apply on screens only: the page's own ground falls back to the light look's.
    expect([paper.ground === 'rgb(255, 255, 255)' || paper.ground === 'rgba(0, 0, 0, 0)']).toEqual([true])
    expect(paper.text).not.toBe('rgb(228, 232, 241)')
    expect(paper.menu).toBe(true)
    expect(paper.status).toBe(true)
  })
}
